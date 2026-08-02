import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// 场景初始化
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
document.body.appendChild(renderer.domElement);

// 光源设置
scene.add(new THREE.AmbientLight(0x333333, 0.3));

// 创建太阳光源
const sunLight = new THREE.DirectionalLight(0xffffff, 1);
sunLight.castShadow = true;
scene.add(sunLight);

// 纹理加载器
const textureLoader = new THREE.TextureLoader();

// 加载纹理
const earthTexture = textureLoader.load('assets/earth_texture.jpg');
const earthTextureNight = textureLoader.load('assets/earth_texture_night.jpg');
const earthBump = textureLoader.load('assets/earth_bump.jpg');
const cloudTexture = textureLoader.load('assets/cloud_texture.jpg');

// 设置纹理过滤方式
[earthTexture, earthTextureNight, earthBump, cloudTexture].forEach(texture => {
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
});

// 地球和太阳相关常量
const EARTH_AXIAL_TILT = 23.44 * Math.PI / 180;
const SUN_DISTANCE = 100;
const EARTH_RADIUS = 2;

// 地球模型
const earthGeometry = new THREE.SphereGeometry(EARTH_RADIUS, 64, 64);

// 改进的地球材质
const earthMaterial = new THREE.ShaderMaterial({
    uniforms: {
        dayTexture: { value: earthTexture },
        nightTexture: { value: earthTextureNight },
        bumpMap: { value: earthBump },
        sunDirection: { value: new THREE.Vector3() },
        dayIntensity: { value: 1.2 },
        nightIntensity: { value: 0.9 },
        transitionWidth: { value: 0.15 },
        atmosphereIntensity: { value: 0.4 },
        uCameraPosition: { value: new THREE.Vector3() },
        time: { value: 0.0 }
    },
    vertexShader: `
        varying vec3 vPosition;
        varying vec3 vNormal;
        varying vec2 vUv;
        
        void main() {
            vPosition = (modelMatrix * vec4(position, 1.0)).xyz;
            vNormal = normalize(mat3(modelMatrix) * normal);
            vUv = uv;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D dayTexture;
        uniform sampler2D nightTexture;
        uniform sampler2D bumpMap;
        uniform vec3 sunDirection;
        uniform float dayIntensity;
        uniform float nightIntensity;
        uniform float transitionWidth;
        uniform float atmosphereIntensity;
        uniform vec3 uCameraPosition;
        uniform float time;
        
        varying vec3 vPosition;
        varying vec3 vNormal;
        varying vec2 vUv;
        
        void main() {
            vec3 normal = normalize(vNormal);
            vec3 sunDir = normalize(sunDirection);
            float sunLight = dot(normal, sunDir);
            
            float dayFactor = smoothstep(
                -transitionWidth,
                transitionWidth,
                sunLight
            );
            
            vec4 dayColor = texture2D(dayTexture, vUv) * dayIntensity;
            vec4 nightColor = texture2D(nightTexture, vUv) * nightIntensity;
            
            vec4 finalColor = mix(nightColor, dayColor, dayFactor);
            
            float bump = texture2D(bumpMap, vUv).r;
            finalColor.rgb *= (0.8 + 0.4 * bump);
            
            vec3 viewDir = normalize(uCameraPosition - vPosition);
            float viewSunDot = dot(viewDir, sunDir);
            
            float miePhase = pow(1.0 - viewSunDot, 2.0);
            float rayleighPhase = 0.75 * (1.0 + viewSunDot * viewSunDot);
            
            float atmosphereThickness = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.0);
            
            vec3 atmosphereColor = vec3(0.5, 0.6, 0.8);
            
            if (sunLight > 0.0) {
                finalColor.rgb += atmosphereColor * (rayleighPhase * 0.1 + miePhase * 0.05) * atmosphereIntensity * atmosphereThickness;
            }
            
            if (abs(sunLight) < 0.1) {
                float twilightFactor = 1.0 - abs(sunLight) / 0.1;
                finalColor.rgb += vec3(1.0, 0.7, 0.4) * twilightFactor * 0.3 * atmosphereThickness;
            }
            
            gl_FragColor = finalColor;
        }
    `,
    side: THREE.FrontSide,
    transparent: false,
    lights: false,
    fog: false
});

const earth = new THREE.Mesh(earthGeometry, earthMaterial);

// 创建太阳光源目标点
const sunTarget = new THREE.Object3D();
scene.add(sunTarget);
sunLight.target = sunTarget;

// 创建云层
const cloudGeometry = new THREE.SphereGeometry(EARTH_RADIUS + 0.05, 64, 64);
const cloudMaterial = new THREE.MeshBasicMaterial({
    map: cloudTexture,
    transparent: true,
    opacity: 0.15,
    roughness: 0.8,
    metalness: 0.0
});
const cloud = new THREE.Mesh(cloudGeometry, cloudMaterial);

// 控制器设置
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.enabled = false;

// 设置相机初始位置
camera.position.set(0, 2, 3.5);
camera.lookAt(0, 0, 0);

// 相机自动绕地状态
let cameraAutoOrbit = true;
let cameraOrbitSpeed = 0.001;
let cameraOrbitAngle = 0;

// 保存相机初始位置，作为绕地半径
let cameraOrbitRadius = camera.position.length();
let cameraOrbitHeight = camera.position.y;

function updateSunPosition() {
    const now = new Date();
    
    const radius = SUN_DISTANCE;
    const sunPosition = new THREE.Vector3(radius, 0, 0);
    
    const tiltMatrix = new THREE.Matrix4().makeRotationZ(EARTH_AXIAL_TILT);
    sunPosition.applyMatrix4(tiltMatrix);
    
    sunLight.position.copy(sunPosition);
    sunLight.lookAt(0, 0, 0);
    
    earthMaterial.uniforms.sunDirection.value.copy(sunPosition).normalize().negate();
}

const earthPivot = new THREE.Object3D();
scene.add(earthPivot);
earthPivot.rotation.z = EARTH_AXIAL_TILT;
earthPivot.add(earth);
earthPivot.add(cloud);

function updateEarthRotation() {
    const now = new Date();
    const hours = now.getUTCHours();
    const minutes = now.getUTCMinutes();
    const seconds = now.getUTCSeconds();
    const dayProgress = (hours + minutes / 60 + seconds / 3600) / 24;
    const rotationAngle = dayProgress * Math.PI * 2;

    earth.rotation.set(0, rotationAngle, 0);
}

function animate() {
    requestAnimationFrame(animate);
    
    updateSunPosition();
    updateEarthRotation();
    
    if (cameraAutoOrbit) {
        cameraOrbitAngle += cameraOrbitSpeed;
        const x = cameraOrbitRadius * Math.cos(cameraOrbitAngle);
        const z = cameraOrbitRadius * Math.sin(cameraOrbitAngle);
        camera.position.set(x, cameraOrbitHeight, z);
        camera.lookAt(0, 0, 0);
    }
    
    cloud.rotation.y = earth.rotation.y;
    
    controls.update();
    earthMaterial.uniforms.uCameraPosition.value.copy(camera.position);
    earthMaterial.uniforms.time.value = Date.now() / 1000;
    renderer.render(scene, camera);
}
animate();

// 窗口大小调整
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});