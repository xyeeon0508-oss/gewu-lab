# 格物云实验 (GeWu Lab) — 项目架构宪法 (ARCHITECTURE.md)

> 本文档是「格物云实验 (GeWu Lab)」桌面端虚拟物理仿真实验室的最高工程规范。所有后续阶段开发、器材扩充、引擎重构与子代理协作必须严格遵守本文件约定，不得破坏分层边界。

---

## 1. 产品定位与核心原则

- **产品名称**：格物云实验 (GeWu Lab)
- **核心理念（对标 NOBOOK）**：**独立物理仿真引擎 + 标准化接口器材 + 场景 JSON（`.gewu`）存档** 的自由组装沙盒。任何实验都不是写死的动画，全部 21 个高中物理必做实验与重点演示实验均为可自由拆改的 `.gewu` 场景预设。
- **3D 物理尺度与真三维坐标系约定**：
  - 统一真实物理比例：**`1 Three.js 单位 = 10 cm = 100 逻辑像素`**（即 `10 px = 1 cm`，标准实验台 `160 cm × 95 cm`），所有 3D 实体器材必须按真实高中实验室毫米/厘米尺寸建模（如 50g 钩码 Ø2.8×3.2 cm、直流稳压电源 18×11×13 cm、铁架台高 52 cm）。
  - 所有器材实例均拥有三维空间坐标 `(x, y, z)`：`x` 为台面左右、`y` 为台面前后、`z` 为离台面垂直高度（默认 `0` 表示置放于台面，正值表示悬空/挂接高度），3D 视图提供 Z 轴升降控制与挂钩磁吸悬挂，2D 视图支持「俯视 XY / 正视 XZ」切换。
- **视觉与教学风格**：
  - **Liquid Glass 通透玻璃设计语言**（对标「格物工作台」）：全屏铺满的 3D/2D 空间实验台 + 悬浮式高透明玻璃浮岛面板（轻折射 `backdrop-filter`、顶边亮白高光、边缘折射环、柔和悬浮投影，支持「通透 / 磨砂」两档材质切换与面板收起）。
  - **3D 立体实验室 + 2D 平面/原理图双视图**：默认进入可 360° 旋转俯仰的 3D 实体物理实验台（所有器材拥有真实 PBR 3D 模型），并支持一键切换 2D 平面视图与国标原理图符号视图，底层共享同一份场景数据与物理引擎。
  - **光学暗室联动**：启用暗室模式或进入光学实验时，3D 实验室灯光与 2D 背景自动切入深蓝光学暗室环境，突出光束与干涉条纹。
  - **课堂投影演示模式**：支持一键开启大字号读数浮窗（HUD）、高对比连线/光路以及 `F11` 全屏演示。

---

## 2. 技术栈约定

| 层级 | 技术选型 | 说明 |
| :--- | :--- | :--- |
| 桌面端与构建 | Electron + `electron-vite` + `electron-builder` | 支持离线运行、本地 `.gewu` 文件关联、Windows `.exe`/便携版与 macOS `.dmg` 打包 |
| 前端框架 | React 18 + TypeScript + Tailwind CSS | 强类型 UI、全屏悬浮 Liquid Glass 空间工作台 |
| 3D 实验室渲染 | `Three.js` + `@react-three/fiber` + `@react-three/drei` | 60fps 3D PBR 实体器材渲染、实时阴影、轨道视角控制、台面射线拖拽与吸附 |
| 2D 平面/原理图画布 | `react-konva` + `konva` | 60fps 2D 平面实验台、国标原理图视图、精密标尺与纸带标注 |
| 状态管理 | Zustand（内置 Undo / Redo 历史栈） | 集中管理场景图、选中态、仿真时钟、视图模式与文档脏状态 |
| 力学底座（Phase 2） | Matter.js + 自研解析约束混合求解器 | 刚体碰撞走 Matter.js，滑轮/单摆/斜槽平抛/50Hz 打点纸带叠加高精度解析求解，支持开关“真实实验误差” |
| 自动化测试 | Vitest | 对 `core`、`store` 以及全部物理引擎核心公式进行数值精度回归校验 |

---

## 3. 不可违背的工程规范

### 3.1 进程隔离与 IPC 安全
- **主进程 (`src/main/`)**：仅负责窗口管理、原生菜单与快捷键、本地 `.gewu` / `.json` 文件打开/保存对话框与磁盘 I/O。严禁在主进程引入 DOM 或物理引擎逻辑。
- **预加载脚本 (`src/preload/`)**：通过 `contextBridge.exposeInMainWorld('gewuAPI', ...)` 暴露最小化、类型安全的异步 IPC 接口，严格开启 `contextIsolation: true`、`nodeIntegration: false`。
- **渲染进程 (`src/renderer/`)**：负责 UI 展示、画布渲染、状态管理与物理仿真计算，不得直接调用 Node `fs` 或 Electron 原生模块。

### 3.2 双端兼容存储抽象 (`StorageService`)
- 所有实验存档的读写必须经过 `src/renderer/src/services/storage.ts`。
- 在 Electron 桌面环境中优先调用 `window.gewuAPI` 原生对话框与直写保存；在纯浏览器调试模式（`npm run dev:web`）下自动降级为浏览器 `<input type="file">` 与 Blob 下载。

### 3.3 统一器材协议与注册中心
- 所有器材必须实现 `src/renderer/src/core/types.ts` 中定义的 `ApparatusDefinition` 接口（包含 `type`、`name`、`category`、`defaultParams`、`paramSchema`、`ports`、`width/height`、序列化钩子与画布渲染器）。
- 所有器材必须通过 `src/renderer/src/core/registry.ts` 注册，禁止在 `Workbench`、`ApparatusDock` 或 `InspectorPanel` 中硬编码具体器材的 `if/else` 分支。

### 3.4 物理引擎严格隔离
- 全部物理数学求解逻辑必须位于 `src/renderer/src/engines/` 下的对应子目录：
  - `engines/circuit/` — 电学：改进节点分析法（MNA）直流/瞬态求解器
  - `engines/mechanics/` — 力学：Matter.js + 解析约束混合求解器（滑轮、弹簧、斜面、单摆、50Hz 打点与光电门）
  - `engines/optics/` — 光学：向量光线追迹（反射/斯涅尔折射/全反射/色散）与波动干涉光强计算
  - `engines/thermo/` — 热学：理想气体 $PV=nRT$ 联动与油膜扩散模型
  - `engines/modern/` — 近代物理：光电效应伏安特性、机械波与能级模型
- **红线规则**：禁止在 React 组件或 Konva 渲染层中编写物理公式；UI 层只读取引擎输出的仿真快照（`SimulationOutput`）。

---

## 4. 目录结构规范

```text
e:\格物实验室\
├── ARCHITECTURE.md               # 本架构宪法
├── AGENTS.md                     # AI 协作持久规则
├── electron.vite.config.ts       # electron-vite 三端构建配置
├── vite.web.config.ts            # 纯浏览器调试 Vite 配置
├── electron-builder.yml          # Windows/macOS 离线打包配置
├── vitest.config.ts              # 引擎与核心协议单元测试配置
└── src/
    ├── main/                     # Electron 主进程（窗口、菜单、.gewu 文件对话框与 IPC）
    ├── preload/                  # contextBridge 安全桥接与类型声明
    └── renderer/
        ├── index.html
        └── src/
            ├── core/             # types.ts / registry.ts / serializer.ts
            ├── services/         # storage.ts（Electron / 浏览器双端存储抽象）
            ├── store/            # useLabStore.ts（Zustand + Undo/Redo）
            ├── engines/          # circuit / mechanics / optics / thermo / modern
            ├── apparatus/        # 按模块组织的标准化可注册器材实现
            ├── components/       # Toolbar / ApparatusDock / Workbench / InspectorPanel / HUD
            └── presets/          # 高中物理 21 个必做实验 + 重点演示实验 .gewu 预设
```

---

## 5. `.gewu` 场景存档格式 (v1.0)

`.gewu` 文件本质为 UTF-8 JSON 文档，顶层结构由 `SceneDocument` 约束：

```json
{
  "schemaVersion": "1.0.0",
  "meta": {
    "title": "未命名实验",
    "description": "",
    "createdAt": "2026-12-11T00:00:00.000Z",
    "updatedAt": "2026-12-11T00:00:00.000Z"
  },
  "settings": {
    "gridSnap": true,
    "gridSize": 20,
    "schematicMode": false,
    "darkRoom": false,
    "projectionMode": false,
    "measurementNoise": false
  },
  "viewport": { "x": 0, "y": 0, "scale": 1 },
  "apparatus": [],
  "connections": []
}
```

---

## 6. 分阶段开发路线图

- **Step 0 & Phase 0（当前）**：工程规范、桌面端底座、`.gewu` 本地读写、统一器材协议、四区工作台与 2 个占位样机器材闭环验证。
- **Phase 1**：电学 MNA 直流/瞬态仿真引擎、自由垂坠导线、实物/原理图切换、首批 10 种电学器材、2 个必做预设与实时绘图窗。
- **Phase 2**：力学 Matter.js + 解析混合引擎、绳/滑轮/弹簧/斜面/单摆/50Hz 打点纸带/光电门、首批力学器材与 3 个必做预设。
- **Phase 3**：几何光学向量追迹（含色散与全反射）+ 双缝干涉波动引擎、自动暗室、首批光学器材与 2 个必做预设。
- **Phase 4**：热学（$PV=nRT$ 气体联动 + 油膜法）与近代物理（光电效应实验台）模块及 3 个必做预设。
- **Phase 5**：全量补齐 21 个高中物理必做实验所需全部真实可交互器材（游标卡尺、螺旋测微器、多用电表、可拆变压器、螺线管与磁铁、传感器与继电器、向心力演示器等）、实验大厅、最小二乘拟合数据工作台与报告导出、离线打包验证。
