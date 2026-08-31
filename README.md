# 地球实时昼夜分布模拟

> 一个用 **Three.js + Electron** 实现的地球实时昼夜分布可视化：精致贴图与渲染，可切换日期与经纬，既是数据可视化作品，也是可运行的桌面应用。

![Type](https://img.shields.io/badge/Type-Interview%20Portfolio-9cf)
![Frontend](https://img.shields.io/badge/Frontend-JavaScript%20%2F%20Three.js-orange?logo=javascript)
![Stack](https://img.shields.io/badge/Stack-Electron-blue)
![Privacy](https://img.shields.io/badge/Privacy-%E6%9C%AC%E5%9C%B0%E8%BF%90%E8%A1%8C-success)

---

## 📌 项目简介

用 Three.js 渲染地球，实时呈现昼夜分界与光照变化，配合高精度贴图；可桌面端 Electron 打包运行，也可以纯网页打开。对应本人在**数据可视化 / 地理信息**方向的实践。

## ✨ 核心亮点

- **实时昼夜**：根据日期与时间计算昼夜分界，动态光照。
- **精致渲染**：高精度地球贴图（昼 / 夜 / 凹凸 / 高光），视觉效果接近真实。
- **可调参数**：可切换日期与经纬度，观察不同光照条件。
- **双形态**：网页直接打开 `index.html`，或 Electron 打包为桌面应用。

## 🚀 快速开始

```bash
# 网页版：用浏览器打开 index.html（建议 live-server 等静态服务器）
# 桌面版：
npm install
npm start          # 由 main-electron.js 启动
```

## 📂 目录结构

```
地球实时昼夜分布模拟/
├── index.html             # 网页入口
├── main.js                # 渲染主逻辑（Three.js）
├── main-electron.js       # Electron 桌面入口
├── package.json           # 依赖与启动脚本
├── assets/                # 地球贴图等素材
├── dist/                  # 构建产物
└── 误差调试.py             # 光照误差调试脚本
```

## 🔒 隐私与安全

- 本地运行，无数据上传、无账号体系。

## 👤 关于本仓库

本仓库是 **Auther-sudo** 的面试作品集之一，展示**三维数据可视化 + 桌面应用打包**能力。

> 欢迎在 GitHub 主页查看更多作品：[@Auther-sudo](https://github.com/Auther-sudo)
