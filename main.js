import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ============================================================
// 场景初始化
// ============================================================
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

// ============================================================
// DOM 元素
// ============================================================
const loadingElement = document.getElementById('loading');
const timeInfoElement = document.getElementById('time-info');
const sunriseSunsetElement = document.getElementById('sunrise-sunset');
const toggleCloudsButton = document.getElementById('toggle-clouds');
const toggleCameraOrbitButton = document.getElementById('toggle-camera-orbit');
const timeSlider = document.getElementById('time-slider');
const resetTimeButton = document.getElementById('reset-time');
const timeOffsetLabel = document.getElementById('time-offset-label');
const trustBadge = document.getElementById('trust-badge');
const trustPanel = document.getElementById('trust-panel');
const ahaToast = document.getElementById('aha-toast');
const warnToast = document.getElementById('warn-toast');

// ============================================================
// 模拟时间（P0 时间滑块）
// 时间滑块控制一个相对“现在”的小时偏移。算法本身完全支持任意时刻，
// 这里只是把“只能看现在”变成“可拖拽探索”。
// ============================================================
let timeOffsetHours = 0;
function getSimDate() {
    return new Date(Date.now() + timeOffsetHours * 3600 * 1000);
}

// ============================================================
// 纹理加载（P1 修复卡死 bug）
// 原实现仅在 4 张纹理全部 isTexture 为真时隐藏 loading；
// 一旦某张纹理加载失败，loading 会永久卡住。改为基于回调计数，
// 无论成功/失败都计入，并在超时后强制隐藏。
// ============================================================
const textureLoader = new THREE.TextureLoader();
const REQUIRED_TEXTURES = 4;
let texturesResolved = 0;
let textureError = false;

function onTextureResolved() {
    texturesResolved++;
    if (texturesResolved >= REQUIRED_TEXTURES) hideLoading();
}
function onTextureError(url) {
    console.error('纹理加载失败:', url);
    textureError = true;
    onTextureResolved();
}
function hideLoading() {
    loadingElement.style.display = 'none';
    if (textureError) {
        warnToast.style.display = 'block';
        setTimeout(() => { warnToast.style.display = 'none'; }, 6000);
    }
}

const earthTexture = textureLoader.load('assets/earth_texture.jpg', onTextureResolved, undefined, () => onTextureError('earth_texture.jpg'));
const earthTextureNight = textureLoader.load('assets/earth_texture_night.jpg', onTextureResolved, undefined, () => onTextureError('earth_texture_night.jpg'));
const earthBump = textureLoader.load('assets/earth_bump.jpg', onTextureResolved, undefined, () => onTextureError('earth_bump.jpg'));
const cloudTexture = textureLoader.load('assets/cloud_texture.jpg', onTextureResolved, undefined, () => onTextureError('cloud_texture.jpg'));

// 超时兜底：8 秒后无论如何隐藏加载层
setTimeout(() => { if (loadingElement.style.display !== 'none') hideLoading(); }, 8000);

// 设置纹理过滤方式
[earthTexture, earthTextureNight, earthBump, cloudTexture].forEach(texture => {
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
});

// ============================================================
// 地球和太阳相关常量
// ============================================================
const EARTH_AXIAL_TILT = 23.44 * Math.PI / 180;
const SUN_DISTANCE = 100;
const EARTH_RADIUS = 2;

// 天文常量
const SOLAR_DISK_SEMIDIAMETER = 0.2666;
const ATMOSPHERIC_REFRACTION = 0.5667;
const SUNRISE_SUNSET_ANGLE = -(SOLAR_DISK_SEMIDIAMETER + ATMOSPHERIC_REFRACTION);

// ============================================================
// 天文算法（自主实现，与 误差调试.py 一致）
// ============================================================
function julianDay(date) {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate() + (date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600) / 24;

    let y = year;
    let m = month;
    if (m <= 2) { y -= 1; m += 12; }

    const a = Math.floor(y / 100);
    const b = 2 - a + Math.floor(a / 4);
    return (365.25 * (y + 4716)) + (30.6001 * (m + 1)) + day + b - 1524.5;
}

function solarDeclination(julianDay) {
    const n = julianDay - 2451545.0;
    let solarLongitude = 280.460 + 0.9856474 * n;
    solarLongitude = solarLongitude % 360;
    let meanAnomaly = 357.528 + 0.9856003 * n;
    meanAnomaly = meanAnomaly % 360;
    const solarTrueLongitude = solarLongitude + 1.915 * Math.sin(meanAnomaly * Math.PI / 180) + 0.020 * Math.sin(2 * meanAnomaly * Math.PI / 180);
    const obliquity = 23.439 - 0.0000004 * n;
    return Math.asin(Math.sin(solarTrueLongitude * Math.PI / 180) * Math.sin(obliquity * Math.PI / 180));
}

function equationOfTime(julianDay) {
    const n = julianDay - 2451545.0;
    let solarLongitude = 280.460 + 0.9856474 * n;
    solarLongitude = (solarLongitude % 360) * Math.PI / 180;
    let meanAnomaly = 357.528 + 0.9856003 * n;
    meanAnomaly = (meanAnomaly % 360) * Math.PI / 180;
    const obliquity = (23.439 - 0.0000004 * n) * Math.PI / 180;
    return 229.18 * (0.000075 + 0.001868 * Math.cos(solarLongitude) -
        0.032077 * Math.sin(solarLongitude) -
        0.014615 * Math.cos(2 * solarLongitude) -
        0.040849 * Math.sin(2 * solarLongitude));
}

// ============================================================
// 地球材质（自定义 GLSL 着色器：昼夜过渡 + 大气散射）
// ============================================================
const earthGeometry = new THREE.SphereGeometry(EARTH_RADIUS, 64, 64);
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
            float dayFactor = smoothstep(-transitionWidth, transitionWidth, sunLight);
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
scene.add(earth);

// 太阳光源目标点
const sunTarget = new THREE.Object3D();
scene.add(sunTarget);
sunLight.target = sunTarget;

// 云层
const cloudGeometry = new THREE.SphereGeometry(EARTH_RADIUS + 0.05, 64, 64);
const cloudMaterial = new THREE.MeshBasicMaterial({
    map: cloudTexture, transparent: true, opacity: 0.15, roughness: 0.8, metalness: 0.0
});
const cloud = new THREE.Mesh(cloudGeometry, cloudMaterial);
scene.add(cloud);

// 控制器
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.enabled = false;

// 相机初始位置
camera.position.set(0, 2, 3.5);
camera.lookAt(0, 0, 0);

// 云层 / 相机绕地状态
let cloudsVisible = true;
let cameraAutoOrbit = false;
let cameraOrbitSpeed = 0.001;
let cameraOrbitAngle = 0;
let cameraOrbitRadius = camera.position.length();
let cameraOrbitHeight = camera.position.y;

// 用户位置信息
// utcOffset 默认按北京(UTC+8)占位，IP 定位成功后被替换为 IP 属地的真实偏移
let userLocation = {
    latitude: 39.9042,
    longitude: 116.4074,
    city: "北京",
    country: "中国",
    utcOffset: 8
};

// ============================================================
// 太阳本体（P1）：光源之外，渲染一个可见的发光太阳 + 光晕
// ============================================================
const sunTexture = textureLoader.load('assets/sun_texture.jpg'); // 不阻塞主加载
const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(4, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0xffddaa })
);
sunMesh.material.map = sunTexture;
scene.add(sunMesh);

function createGlowTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,235,160,0.9)');
    grad.addColorStop(0.25, 'rgba(255,200,90,0.6)');
    grad.addColorStop(0.6, 'rgba(255,150,40,0.2)');
    grad.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(canvas);
}
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: createGlowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
}));
sunGlow.scale.set(40, 40, 1);
scene.add(sunGlow);

// ============================================================
// 位置标记（P0）：在地球表面标出用户所在城市
// 经纬度 → 球面局部坐标；标记作为 earth 的子节点，随地球自转。
// 注：标准等距柱状投影纹理（经度 0 在纹理中心）映射下格林尼治位于 +X 轴。
// 若实际纹理经度对齐有偏移，调整 LONGITUDE_OFFSET（度）即可。
// ============================================================
const MARKER_RADIUS = EARTH_RADIUS * 1.02;
const LONGITUDE_OFFSET = 0;
function latLngToLocal(lat, lng, radius) {
    const phi = (90 - lat) * Math.PI / 180;
    const theta = (lng + 180 + LONGITUDE_OFFSET) * Math.PI / 180;
    const x = -radius * Math.cos(theta) * Math.sin(phi);
    const y = radius * Math.cos(phi);
    const z = radius * Math.sin(theta) * Math.sin(phi);
    return new THREE.Vector3(x, y, z);
}

let locationMarker = null;
function updateLocationMarker() {
    const pos = latLngToLocal(userLocation.latitude, userLocation.longitude, MARKER_RADIUS);
    if (!locationMarker) {
        const group = new THREE.Group();
        const dot = new THREE.Mesh(
            new THREE.SphereGeometry(0.045, 16, 16),
            new THREE.MeshBasicMaterial({ color: 0xff3b6b })
        );
        const halo = new THREE.Mesh(
            new THREE.SphereGeometry(0.09, 16, 16),
            new THREE.MeshBasicMaterial({ color: 0xff3b6b, transparent: true, opacity: 0.35 })
        );
        group.add(dot, halo);
        locationMarker = group;
        earth.add(locationMarker);
    }
    locationMarker.position.copy(pos);
}

// ============================================================
// 太阳位置 / 时间显示
// ============================================================
function updateSunPosition() {
    const now = getSimDate();

    const radius = SUN_DISTANCE;
    const sunPosition = new THREE.Vector3(radius, 0, 0);
    const tiltMatrix = new THREE.Matrix4().makeRotationZ(EARTH_AXIAL_TILT);
    sunPosition.applyMatrix4(tiltMatrix);

    sunLight.position.copy(sunPosition);
    sunLight.lookAt(0, 0, 0);
    earthMaterial.uniforms.sunDirection.value.copy(sunPosition).normalize().negate();

    // 同步可见太阳本体位置
    sunMesh.position.copy(sunPosition);
    sunGlow.position.copy(sunPosition);

    const off = getLocationOffset(now);
    const timeStr = `实时日期时间 (${formatUtcOffset(off)}): ${formatInOffset(now, off)}${timeOffsetHours !== 0 ? ' <span style="color:#5DCAA5">· 模拟</span>' : ''}`;
    if (timeStr !== lastTimeHtml) {
        timeInfoElement.innerHTML = timeStr;
        lastTimeHtml = timeStr;
    }

    updateSunriseSunset();
}

const earthPivot = new THREE.Object3D();
scene.add(earthPivot);
earthPivot.rotation.z = EARTH_AXIAL_TILT;
earthPivot.add(earth);
earthPivot.add(cloud);

// 用默认位置初始化标记（IP 定位回来后会被更新）
updateLocationMarker();

// ============================================================
// 地球自转（基于 UTC 时间；支持模拟偏移）
// ============================================================
function updateEarthRotation() {
    const now = getSimDate();
    const hours = now.getUTCHours();
    const minutes = now.getUTCMinutes();
    const seconds = now.getUTCSeconds();
    const dayProgress = (hours + minutes / 60 + seconds / 3600) / 24;
    earth.rotation.set(0, dayProgress * Math.PI * 2, 0);
}

// ============================================================
// 日出日落计算
// ============================================================
function calculateSunriseSunset(latitude, longitude, date) {
    const noonDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
    const noonJulianDay = julianDay(noonDate);
    const declination = solarDeclination(noonJulianDay);
    const latRad = latitude * Math.PI / 180;
    const lonRad = longitude * Math.PI / 180;

    const cosHourAngle = (Math.sin(SUNRISE_SUNSET_ANGLE * Math.PI / 180) -
        Math.sin(latRad) * Math.sin(declination)) /
        (Math.cos(latRad) * Math.cos(declination));

    if (cosHourAngle < -1) {
        return { sunrise: 0, sunset: 24 };
    } else if (cosHourAngle > 1) {
        return { sunrise: -1, sunset: -1 };
    }

    const hourAngle = Math.acos(cosHourAngle);
    const eot = equationOfTime(noonJulianDay);
    const solarNoon = 12.0 - (longitude / 15.0) + (eot / 60.0);
    const sunrise = solarNoon - (hourAngle * 180 / (Math.PI * 15));
    const sunset = solarNoon + (hourAngle * 180 / (Math.PI * 15));
    // 关键改动：使用 IP 属地的 UTC 偏移（经纬度 + 时区），而不是浏览器机器的时区
    // （之前用 new Date().getTimezoneOffset() 会一直显示“北京时间”，与 IP 属地脱节）
    const timezoneOffset = getLocationOffset(date);
    return {
        sunrise: (sunrise + timezoneOffset) % 24,
        sunset: (sunset + timezoneOffset) % 24
    };
}

// 时区辅助：把 IP 属地的 UTC 偏移字符串（如 "+08:00" / "+0800" / "-05:30"）解析为小时数
function parseUtcOffset(str) {
    if (!str || typeof str !== 'string') return null;
    const s = str.replace(':', ''); // 兼容 "+0800"（ipapi.co 实际返回）与 "+08:00"
    const m = s.match(/^([+-])(\d{1,2})(\d{2})$/);
    if (!m) return null;
    const sign = m[1] === '-' ? -1 : 1;
    return sign * (parseInt(m[2], 10) + parseInt(m[3], 10) / 60);
}

// 用 IANA 时区名（如 "Europe/London"）计算指定时刻的真实 UTC 偏移（自动处理夏令时）
function offsetForTimezone(date, ianaTz) {
    try {
        const dtf = new Intl.DateTimeFormat('en-US', {
            timeZone: ianaTz, hourCycle: 'h23',
            year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
        const map = {};
        for (const p of dtf.formatToParts(date)) if (p.type !== 'literal') map[p.type] = p.value;
        const asUTC = Date.UTC(+map.year, +map.month - 1, +map.day, +map.hour, +map.minute, +map.second);
        return (asUTC - date.getTime()) / 3600000;
    } catch (e) {
        return null;
    }
}

// 取得 IP 属地的 UTC 偏移（小时）。优先 IANA 时区（含夏令时）→ 静态偏移 → 浏览器时区
function getLocationOffset(date) {
    if (userLocation.ianaTimezone) {
        const off = offsetForTimezone(date, userLocation.ianaTimezone);
        if (typeof off === 'number') return off;
    }
    if (typeof userLocation.utcOffset === 'number') return userLocation.utcOffset;
    return new Date().getTimezoneOffset() / -60;
}

// 把小时数偏移格式化为 "UTC+08:00" 这样的展示标签
function formatUtcOffset(h) {
    const sign = h >= 0 ? '+' : '-';
    const abs = Math.abs(h);
    const hh = Math.floor(abs);
    const mm = Math.round((abs - hh) * 60);
    return `UTC${sign}${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')}`;
}

// 按指定 UTC 偏移把 Date 格式化为“属地本地墙钟时间”，用于 IP 属地本地时间展示
function formatInOffset(date, offsetHours) {
    const d = new Date(date.getTime() + offsetHours * 3600 * 1000);
    const p = (n) => n.toString().padStart(2, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ` +
        `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

function formatTime(time) {
    if (time === -1) return "极夜";
    const totalSeconds = Math.floor(time * 3600);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

let lastSunriseHtml = '';
let lastTimeHtml = '';
function updateSunriseSunset() {
    const now = getSimDate();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);

    const todayTimes = calculateSunriseSunset(userLocation.latitude, userLocation.longitude, now);
    const tomorrowTimes = calculateSunriseSunset(userLocation.latitude, userLocation.longitude, tomorrow);

    const formatDate = (date) => `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
    const tzLabel = formatUtcOffset(getLocationOffset(now));
    const html =
        `您的位置: ${userLocation.city}, ${userLocation.country} · ${tzLabel}<br><br>` +
        `<b>${formatDate(now)} (今天)</b><br>` +
        `日出时间: ${formatTime(todayTimes.sunrise)}<br>` +
        `日落时间: ${formatTime(todayTimes.sunset)}<br><br>` +
        `<b>${formatDate(tomorrow)} (明天)</b><br>` +
        `日出时间: ${formatTime(tomorrowTimes.sunrise)}<br>` +
        `日落时间: ${formatTime(tomorrowTimes.sunset)}`;

    // 节流：值未变化时不重写 DOM（避免每帧 60fps 的 innerHTML 写操作）
    if (html !== lastSunriseHtml) {
        sunriseSunsetElement.innerHTML = html;
        lastSunriseHtml = html;
    }
}

// ============================================================
// 动画循环
// ============================================================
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

    // 位置标记脉冲微交互
    if (locationMarker) {
        locationMarker.children[1].scale.setScalar(1 + 0.4 * Math.sin(Date.now() * 0.004));
    }

    controls.update();
    earthMaterial.uniforms.uCameraPosition.value.copy(camera.position);
    earthMaterial.uniforms.time.value = Date.now() / 1000;
    renderer.render(scene, camera);
}
animate();

// ============================================================
// 窗口缩放
// ============================================================
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// ============================================================
// 交互：云层 / 相机绕地
// ============================================================
toggleCloudsButton.addEventListener('click', () => {
    cloudsVisible = !cloudsVisible;
    cloud.visible = cloudsVisible;
    toggleCloudsButton.textContent = cloudsVisible ? '隐藏云层' : '显示云层';
});

toggleCameraOrbitButton.addEventListener('click', () => {
    cameraAutoOrbit = !cameraAutoOrbit;
    if (cameraAutoOrbit) {
        toggleCameraOrbitButton.textContent = '停止相机绕地';
        controls.enabled = false;
    } else {
        if (confirm('确定要停止相机绕地并刷新页面重置场景吗？')) {
            toggleCameraOrbitButton.textContent = '开始相机绕地';
            controls.enabled = true;
            location.reload();
        } else {
            cameraAutoOrbit = true;
            toggleCameraOrbitButton.textContent = '停止相机绕地';
            controls.enabled = false;
        }
    }
});

// ============================================================
// 交互：时间滑块（P0）
// ============================================================
function updateOffsetLabel() {
    if (Math.abs(timeOffsetHours) < 0.001) {
        timeOffsetLabel.textContent = '实时';
    } else {
        const sign = timeOffsetHours > 0 ? '+' : '−';
        timeOffsetLabel.textContent = `模拟 ${sign}${Math.abs(timeOffsetHours)}h`;
    }
}
timeSlider.addEventListener('input', () => {
    timeOffsetHours = parseFloat(timeSlider.value);
    updateOffsetLabel();
});
resetTimeButton.addEventListener('click', () => {
    timeOffsetHours = 0;
    timeSlider.value = 0;
    updateOffsetLabel();
});

// ============================================================
// 交互：信任徽章（P0）
// ============================================================
trustBadge.addEventListener('click', () => trustPanel.classList.toggle('show'));

// ============================================================
// 首屏 aha 文案（P1）：短暂浮现，强化“真实”这一核心价值
// ============================================================
setTimeout(() => ahaToast.classList.add('show'), 600);
setTimeout(() => ahaToast.classList.remove('show'), 8000);

// ============================================================
// IP 定位
// ============================================================
function getLocationByIP() {
    fetch('https://ipapi.co/json/')
        .then(response => response.json())
        .then(data => {
            if (data && data.latitude && data.longitude) {
                const offset = parseUtcOffset(data.utc_offset);
                userLocation = {
                    latitude: data.latitude,
                    longitude: data.longitude,
                    city: data.city || "未知城市",
                    country: data.country_name || "未知国家",
                    // IP 属地的真实 UTC 偏移（注意 ipapi.co 返回 "+0800" 无冒号）；解析失败则退回占位值 8（北京）
                    utcOffset: (typeof offset === 'number') ? offset : 8,
                    // IANA 时区名（如 "Europe/London"），用于动态、含夏令时的偏移计算
                    ianaTimezone: data.timezone || null
                };
                updateLocationMarker(); // 用真实位置更新标记
                updateSunriseSunset();
            }
        })
        .catch(error => {
            console.error('IP定位失败:', error);
        });
}
window.addEventListener('load', getLocationByIP);
