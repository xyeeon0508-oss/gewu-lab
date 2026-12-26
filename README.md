# 格物云实验 (GeWu Lab)

> 面向高中物理的 3D / 2D 虚拟仿真实验室桌面端应用。

## 功能概览

- **多学科物理仿真引擎**：内置电路（MNA 节点分析与自动布线）、力学（动力学/运动学/悬挂与装配）、光学（光线追踪与光谱）、热学与近代物理引擎。
- **丰富的 3D 实验器材模型**：涵盖电学、力学、光学、热学、测量与近代物理器材。
- **预设实验与实验大厅**：内置常见高中物理实验预设，开箱即用。
- **精密仪器与属性检查面板**：支持实时参数调节、器材属性检查与 FPS 监控。
- **桌面端与 Web 双模式**：基于 Electron + Vite，同时支持单独启动 Web 开发模式。

## 开发与构建

```bash
# 安装依赖
npm install

# 启动 Electron 桌面端开发模式
npm run dev

# 仅启动 Web 开发模式
npm run dev:web

# 类型检查
npm run typecheck

# 运行单元测试
npm test

# 构建 / 打包
npm run build
npm run package:win   # Windows
npm run package:mac   # macOS
```

## 目录结构

- `src/renderer/src/apparatus/`：各类物理实验器材与 3D 模型定义
- `src/renderer/src/components/`：工作台、工具栏、器材坞、属性检查器与弹窗组件
- `src/renderer/src/engines/`：电路、力学、光学、热学、近代物理仿真引擎及单元测试
- `src/renderer/src/core/`：场景序列化、放置逻辑、注册表与类型定义
- `src/renderer/src/presets/`：预设实验场景
- `src/renderer/src/store/`：Zustand 状态管理
- `ARCHITECTURE.md`：架构设计说明

## 技术栈

Electron · React 18 · TypeScript · Three.js / React Three Fiber / Drei · Konva · Zustand · Tailwind CSS · Vitest
