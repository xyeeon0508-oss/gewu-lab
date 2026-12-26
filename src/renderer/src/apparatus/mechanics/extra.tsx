import React from 'react'
import { Circle, Group, Line, Rect, Text } from 'react-konva'
import type { ApparatusDefinition } from '@renderer/core/types'
import {
  analyzePaperTapeDots,
  calcCentripetalForce,
  calcForceComposition,
  calcPendulumPeriod,
  parsePaperTapeDotsCsv
} from '@renderer/engines/mechanics'
import {
  AirSlider3D,
  AirTrack3D,
  CentripetalDemo3D,
  CollisionBall3D,
  PaperTape3D,
  PendulumBob3D,
  PhotogateTimer3D,
  ProjectileChute3D,
  PulleyBlock3D,
  RubberBandBoard3D,
  StrobeCamera3D,
  TickerTimer3D
} from '@renderer/apparatus/models/mechanics'

/* 1. 气垫导轨 (Air Track) — 100 × 9 cm */
export const airTrackDef: ApparatusDefinition = {
  type: 'air-track',
  name: '气垫导轨',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['qidiandaogui', 'qddg', 'daogui', 'air', 'track'],
  description: '100cm 铝合金气垫导轨，支持自动卡装气垫滑块与光电门，运行后近乎无摩擦滑行与弹性碰撞。',
  width: 1000,
  height: 90,
  heightZ: 85,
  ports: [{ id: 'air-in', label: '进气口', type: 'mechanical', offsetX: -500, offsetY: 0, offsetZ: 30 }],
  defaultParams: { airPumpOn: true, tiltDeg: 0 },
  paramSchema: [
    { key: 'airPumpOn', label: '气源开关', kind: 'boolean', trueLabel: '通气', falseLabel: '关闭' },
    { key: 'tiltDeg', label: '调平倾角', kind: 'slider', min: -5, max: 5, step: 0.2, unit: '°' }
  ],
  render3D: (props) => <AirTrack3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-500} y={-40} width={1000} height={80} cornerRadius={6} fill="#cbd5e1" stroke="#475569" strokeWidth={2} />
      <Text x={-120} y={-8} width={240} align="center" text="气垫导轨 (100 cm)" fontSize={13} fontStyle="bold" fill="#0f172a" />
    </Group>
  )
}

/* 2. 气垫滑块 (Air-Track Glider with Light-Gate Flag) — 11 × 7 cm */
export const airSliderDef: ApparatusDefinition = {
  type: 'air-slider',
  name: '气垫滑块',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['qidianhuakuai', 'huakuai', 'hk', 'qdhk', 'slider', 'glider', '遮光片'],
  description: '倒 V 形铝滑块，拖到气垫导轨上自动卡合滑行、支持双滑块动量守恒碰撞与光电门测速。',
  width: 110,
  height: 70,
  heightZ: 68,
  ports: [
    { id: 'bumper-l', label: '左弹性碰撞端', type: 'mechanical', offsetX: -56, offsetY: 0, offsetZ: 24 },
    { id: 'bumper-r', label: '右弹性碰撞端', type: 'mechanical', offsetX: 56, offsetY: 0, offsetZ: 24 }
  ],
  defaultParams: { massKg: 0.2, flagWidthMm: 10, initVelocityMs: 0.45 },
  paramSchema: [
    { key: 'massKg', label: '滑块质量 m', kind: 'slider', min: 0.05, max: 1.0, step: 0.05, unit: 'kg' },
    { key: 'flagWidthMm', label: '遮光片宽度 d', kind: 'slider', min: 5, max: 30, step: 1, unit: 'mm' },
    { key: 'initVelocityMs', label: '初速度 v₀', kind: 'slider', min: -1.5, max: 1.5, step: 0.05, unit: 'm/s' }
  ],
  getReadout: (instance, simOutput) => {
    const out: { label: string; value: string; unit?: string; tone?: 'normal' | 'accent' | 'warning' | 'danger' }[] = [
      { label: '质量 m', value: Number(instance.params.massKg ?? 0.2).toFixed(2), unit: 'kg' },
      { label: '遮光宽 d', value: `${Number(instance.params.flagWidthMm ?? 10)}`, unit: 'mm' }
    ]
    if (simOutput?.speedMs !== undefined) {
      out.push({ label: '实时速度 v', value: Number(simOutput.speedMs).toFixed(2), unit: 'm/s', tone: 'accent' })
    }
    return out
  },
  render3D: (props) => <AirSlider3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-55} y={-34} width={110} height={68} cornerRadius={6} fill="#f59e0b" stroke="#92400e" strokeWidth={1.8} />
      <Text x={-50} y={-7} width={100} align="center" text={`滑块 ${Number(instance.params.massKg ?? 0.2).toFixed(2)}kg`} fontSize={11} fontStyle="bold" fill="#ffffff" />
    </Group>
  )
}

/* 3. 打点计时器 (50Hz Ticker-Tape Timer) — 11 × 7.5 cm */
export const tickerTimerDef: ApparatusDefinition = {
  type: 'ticker-timer',
  name: '打点计时器',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['dadianjishiqi', 'ddjsq', 'zhidai', 'ticker', 'timer', '50hz'],
  description: '50Hz 电磁/电火花打点计时器（周期 0.02s），运行时振片高频敲击、复写纸盘旋转、电火花闪烁并实时在纸带上打点。',
  width: 110,
  height: 75,
  heightZ: 60,
  ports: [
    { id: 'tape-out', label: '纸带出口', type: 'mechanical', offsetX: 56, offsetY: 0, offsetZ: 26 },
    { id: 'ac-1', label: '交流输入 1', type: 'electrical', offsetX: -40, offsetY: 36, offsetZ: 20 },
    { id: 'ac-2', label: '交流输入 2', type: 'electrical', offsetX: -12, offsetY: 36, offsetZ: 20 }
  ],
  defaultParams: { mode: 'spark', freqHz: 50, powerOn: true },
  paramSchema: [
    {
      key: 'mode',
      label: '类型',
      kind: 'select',
      options: [
        { label: '电火花计时器 (220V)', value: 'spark' },
        { label: '电磁打点计时器 (8V)', value: 'coil' }
      ]
    },
    { key: 'freqHz', label: '打点频率 f', kind: 'slider', min: 25, max: 100, step: 5, unit: 'Hz' },
    { key: 'powerOn', label: '打点开关', kind: 'boolean', trueLabel: '运行', falseLabel: '停止' }
  ],
  getReadout: (instance) => {
    const f = Number(instance.params.freqHz ?? 50)
    return [
      { label: '频率 f', value: `${f}`, unit: 'Hz', tone: 'accent' },
      { label: '周期 T', value: (1 / f).toFixed(3), unit: 's' }
    ]
  },
  render3D: (props) => <TickerTimer3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-55} y={-36} width={110} height={72} cornerRadius={8} fill="#1f2937" stroke="#0f172a" strokeWidth={1.8} />
      <Text x={-50} y={-8} width={100} align="center" text={`打点 ${Number(instance.params.freqHz ?? 50)}Hz`} fontSize={11} fontStyle="bold" fill="#f8fafc" />
    </Group>
  )
}

/* 4. 光电门与数字计时器 (Photogate & Digital Timer) — 12 × 8 cm */
export const photogateTimerDef: ApparatusDefinition = {
  type: 'photogate-timer',
  name: '光电门计时器',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['guangdianmen', 'gdm', 'jishiqi', 'photogate', 'gate', '瞬时速度'],
  description: 'U 形红外光电门，拖放到气垫导轨或斜面木板上自动切换跨轨卡装形态，滑块/小车穿过时实时测出 Δt 与瞬时速度 v。',
  width: 120,
  height: 80,
  heightZ: 110,
  ports: [{ id: 'gate-beam', label: '红外光束区', type: 'signal', offsetX: 0, offsetY: 0, offsetZ: 70 }],
  defaultParams: { mode: 'single', lastDeltaMs: 0 },
  paramSchema: [
    {
      key: 'mode',
      label: '测时模式',
      kind: 'select',
      options: [
        { label: '挡光时间 Δt', value: 'single' },
        { label: '双门间隔时间', value: 'interval' }
      ]
    }
  ],
  getReadout: (instance, simOutput) => {
    const dtMs = Number(simOutput?.lastDeltaMs ?? instance.params.lastDeltaMs ?? 0)
    const speedMs = Number(simOutput?.lastSpeedMs ?? 0)
    const out: { label: string; value: string; unit?: string; tone?: 'normal' | 'accent' | 'warning' | 'danger' }[] = [
      { label: '挡光 Δt', value: dtMs.toFixed(2), unit: 'ms', tone: simOutput?.blocked ? 'warning' : 'accent' }
    ]
    if (speedMs > 0) {
      out.push({ label: '测得速度 v', value: speedMs.toFixed(2), unit: 'm/s', tone: 'accent' })
    }
    if (simOutput?.mountLabel) {
      out.push({ label: '卡装位置', value: String(simOutput.mountLabel) })
    }
    return out
  },
  render3D: (props) => <PhotogateTimer3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-56} y={-38} width={112} height={76} cornerRadius={8} fill="#334155" stroke="#0f172a" strokeWidth={1.6} />
      <Line points={[0, -28, 0, 28]} stroke="#ef4444" strokeWidth={2} dash={[4, 3]} />
      <Text x={-50} y={14} width={100} align="center" text="光电门" fontSize={11} fontStyle="bold" fill="#f8fafc" />
    </Group>
  )
}

/* 5. 平抛斜槽轨道 (Projectile Curved Chute) — 36 × 10 × 26 cm */
export const projectileChuteDef: ApparatusDefinition = {
  type: 'projectile-chute',
  name: '平抛斜槽轨道',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['pingpao', 'xiecao', 'guidao', 'pp', 'xc', 'projectile', 'chute', 'ramp'],
  description: '带水平末端的圆弧形金属斜槽轨道，释放高度 h 可调，放上碰撞小球并运行即可实时平抛并留存 3D 频闪轨迹。',
  width: 360,
  height: 100,
  heightZ: 260,
  ports: [
    { id: 'release', label: '释放端', type: 'mechanical', offsetX: -150, offsetY: 0, offsetZ: 220 },
    { id: 'launch', label: '水平出射口', type: 'mechanical', offsetX: 170, offsetY: 0, offsetZ: 70 }
  ],
  defaultParams: { releaseHeightCm: 20, showStrobeTrail: true },
  paramSchema: [
    { key: 'releaseHeightCm', label: '释放高度 h', kind: 'slider', min: 5, max: 24, step: 1, unit: 'cm' },
    { key: 'showStrobeTrail', label: '频闪轨迹留影', kind: 'boolean', trueLabel: '开启', falseLabel: '关闭' }
  ],
  render3D: (props) => <ProjectileChute3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-180} y={-48} width={360} height={96} cornerRadius={8} fill="#475569" stroke="#1e293b" strokeWidth={1.8} />
      <Line points={[-150, 0, 170, 0]} stroke="#e2e8f0" strokeWidth={8} lineCap="round" />
      <Text x={-100} y={18} width={200} align="center" text="平抛斜槽轨道" fontSize={12} fontStyle="bold" fill="#f8fafc" />
    </Group>
  )
}

/* 6. 碰撞小球 (Collision Sphere) — Adjustable diameter */
export const collisionBallDef: ApparatusDefinition = {
  type: 'collision-ball',
  name: '碰撞小球',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['pengzhuangxiaoqiu', 'xiaoqiu', 'gangqiu', 'pz', 'xq', 'ball', 'sphere', 'collision'],
  description: '直径（1.5–6cm）、质量与恢复系数 e 可调的实验钢球/玻璃球，支持弹性/非弹性碰撞与悬挂。',
  width: 30,
  height: 30,
  heightZ: 30,
  getDimensions: (instance) => {
    const dPx = Math.round(Math.max(1.5, Number(instance.params.diameterCm ?? 2.5)) * 10)
    return { width: dPx + 4, height: dPx + 4, heightZ: dPx + 5 }
  },
  ports: [{ id: 'hook-top', label: '顶挂点', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 28, hangRole: 'child' }],
  getPorts: (instance) => {
    const dCm = Math.max(1.5, Number(instance.params.diameterCm ?? 2.5))
    return [{ id: 'hook-top', label: '顶挂点', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: Math.round(dCm * 10 + 3), hangRole: 'child' }]
  },
  defaultParams: { massGrams: 50, diameterCm: 2.5, restitution: 0.95, material: 'steel' },
  paramSchema: [
    { key: 'diameterCm', label: '小球直径 Ø', kind: 'slider', min: 1.5, max: 6.0, step: 0.2, unit: 'cm' },
    { key: 'massGrams', label: '小球质量 m', kind: 'slider', min: 10, max: 200, step: 5, unit: 'g' },
    { key: 'restitution', label: '恢复系数 e', kind: 'slider', min: 0, max: 1, step: 0.05 },
    {
      key: 'material',
      label: '球体材质',
      kind: 'select',
      options: [
        { label: '不锈钢球', value: 'steel' },
        { label: '黄铜球', value: 'brass' },
        { label: '橡胶球', value: 'rubber' }
      ]
    }
  ],
  getReadout: (instance) => [
    { label: '质量 m', value: `${Number(instance.params.massGrams ?? 50)}`, unit: 'g', tone: 'accent' },
    { label: '直径 Ø', value: Number(instance.params.diameterCm ?? 2.5).toFixed(1), unit: 'cm' }
  ],
  render3D: (props) => <CollisionBall3D {...props} />,
  renderKonva: ({ instance }) => {
    const r = Math.max(1.5, Number(instance.params.diameterCm ?? 2.5)) * 5
    return <Circle radius={r} fill="#cbd5e1" stroke="#334155" strokeWidth={1.8} />
  }
}

/* 7. 定/动滑轮组 (Fixed / Movable Pulley Block) — Connects to Hanging Tree! */
export const pulleyBlockDef: ApparatusDefinition = {
  type: 'pulley-block',
  name: '定/动滑轮',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['hualun', 'dinghualun', 'donghualun', 'hl', 'pulley'],
  description: 'Ø4.8cm 带槽黄铜滑轮，带上下双向力学挂钩，可挂于铁架台组成定滑轮或滑轮组。',
  width: 52,
  height: 26,
  heightZ: 88,
  ports: [
    { id: 'hook-top', label: '上挂钩', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 86, hangRole: 'child' },
    { id: 'hook-bottom', label: '下挂钩', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 4, hangRole: 'parent' }
  ],
  defaultParams: { kind: 'fixed', friction: 0.02 },
  paramSchema: [
    {
      key: 'kind',
      label: '滑轮模式',
      kind: 'select',
      options: [
        { label: '定滑轮', value: 'fixed' },
        { label: '动滑轮', value: 'movable' }
      ]
    }
  ],
  render3D: (props) => <PulleyBlock3D {...props} />,
  renderKonva: () => (
    <Group>
      <Circle radius={22} fill="#d4a634" stroke="#854d0e" strokeWidth={2} />
      <Circle radius={6} fill="#334155" />
    </Group>
  )
}

/* 8. 单摆摆球组件 (Simple Pendulum Bob & String) — Connects directly to Retort Stand! */
export const pendulumBobDef: ApparatusDefinition = {
  type: 'pendulum-bob',
  name: '单摆摆球',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['danbai', 'baiqiu', 'db', 'bq', 'pendulum', '重力加速度', 'g'],
  description: '可调摆长（15–45cm）的金属摆球与轻细线，可直接磁吸挂在铁架台上，并支持用鼠标或手指直接拉偏摆球松手起摆。',
  width: 30,
  height: 30,
  heightZ: 300,
  ports: [
    { id: 'hook-top', label: '悬点挂环', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 300, hangRole: 'child' }
  ],
  getPorts: (instance) => {
    const lenPx = Math.round(Number(instance.params.lengthCm ?? 30) * 10)
    return [{ id: 'hook-top', label: '悬点挂环', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: lenPx, hangRole: 'child' }]
  },
  defaultParams: { lengthCm: 30, massGrams: 50, amplitudeDeg: 5 },
  paramSchema: [
    { key: 'lengthCm', label: '摆长 L', kind: 'slider', min: 15, max: 45, step: 1, unit: 'cm' },
    { key: 'massGrams', label: '摆球质量 m', kind: 'slider', min: 20, max: 200, step: 10, unit: 'g' },
    { key: 'amplitudeDeg', label: '摆角 θ（可直接拖球）', kind: 'slider', min: 0, max: 75, step: 1, unit: '°' }
  ],
  getReadout: (instance) => {
    const L = Number(instance.params.lengthCm ?? 30)
    const T = calcPendulumPeriod(L)
    return [
      { label: '理论周期 T', value: T.toFixed(3), unit: 's', tone: 'accent' },
      { label: '摆长 L', value: `${L}`, unit: 'cm' }
    ]
  },
  render3D: (props) => <PendulumBob3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Circle radius={13} fill="#cbd5e1" stroke="#334155" strokeWidth={1.8} />
      <Text x={-26} y={16} width={52} align="center" text={`L=${Number(instance.params.lengthCm ?? 30)}cm`} fontSize={10} fill="#1e293b" />
    </Group>
  )
}

/* 9. 向心力演示器 (Centripetal Force Demonstrator) — 30 × 15 × 20 cm */
export const centripetalDemoDef: ApparatusDefinition = {
  type: 'centripetal-demo',
  name: '向心力演示器',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['xiangxinli', 'xxl', 'yanshiqi', 'centripetal', 'omega', '角速度'],
  description: '双变速塔轮向心力演示器，实时根据质量 m、半径 r 与角速度 ω 输出 F = mω²r。',
  width: 300,
  height: 150,
  heightZ: 200,
  ports: [{ id: 'crank', label: '手摇变速轮', type: 'mechanical', offsetX: 135, offsetY: 0, offsetZ: 70 }],
  defaultParams: { massGrams: 50, radiusCm: 10, omegaRadS: 6 },
  paramSchema: [
    { key: 'massGrams', label: '钢球质量 m', kind: 'slider', min: 20, max: 200, step: 10, unit: 'g' },
    { key: 'radiusCm', label: '转动半径 r', kind: 'slider', min: 5, max: 20, step: 1, unit: 'cm' },
    { key: 'omegaRadS', label: '角速度 ω', kind: 'slider', min: 1, max: 20, step: 0.5, unit: 'rad/s' }
  ],
  getReadout: (instance) => {
    const f = calcCentripetalForce(
      Number(instance.params.massGrams ?? 50),
      Number(instance.params.radiusCm ?? 10),
      Number(instance.params.omegaRadS ?? 6)
    )
    return [{ label: '向心力 F', value: f.toFixed(3), unit: 'N', tone: 'accent' }]
  },
  render3D: (props) => <CentripetalDemo3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-150} y={-72} width={300} height={144} cornerRadius={10} fill="#334155" stroke="#0f172a" strokeWidth={1.8} />
      <Text x={-110} y={-8} width={220} align="center" text="向心力演示器" fontSize={13} fontStyle="bold" fill="#f8fafc" />
    </Group>
  )
}

/* 10. 频闪照相机 (Stroboscopic Camera) — 11 × 8 × 14 cm */
export const strobeCameraDef: ApparatusDefinition = {
  type: 'strobe-camera',
  name: '频闪照相机',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['pinshan', 'zhaoxiangji', 'ps', 'zxj', 'strobe', 'camera'],
  description: '可调闪光频率（5–50Hz）的物理频闪相机，自动在平抛运动中记录等时间间隔 3D 轨迹虚影点。',
  width: 110,
  height: 80,
  heightZ: 140,
  ports: [{ id: 'lens', label: '镜头视轴', type: 'optical', offsetX: 0, offsetY: -42, offsetZ: 96 }],
  defaultParams: { freqHz: 20, enabled: true },
  paramSchema: [
    { key: 'freqHz', label: '频闪频率 f', kind: 'slider', min: 5, max: 50, step: 5, unit: 'Hz' },
    { key: 'enabled', label: '频闪记录', kind: 'boolean', trueLabel: '开启', falseLabel: '关闭' }
  ],
  render3D: (props) => <StrobeCamera3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-52} y={-36} width={104} height={72} cornerRadius={8} fill="#111827" stroke="#475569" strokeWidth={1.6} />
      <Text x={-48} y={-7} width={96} align="center" text="频闪相机" fontSize={11} fontStyle="bold" fill="#f8fafc" />
    </Group>
  )
}

/* 11. 力的合成木板与橡皮筋 (Force Parallelogram Board) — 32 × 24 cm */
export const rubberBandBoardDef: ApparatusDefinition = {
  type: 'rubber-band-board',
  name: '力的合成图板',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['lidehecheng', 'xiangpijin', 'tuban', 'ldhc', 'xpj', 'parallelogram', 'force'],
  description: '32×24cm 白纸方木板与橡皮筋节点 O，配合双弹簧测力计实时按平行四边形定则求解两分力与合力。',
  width: 320,
  height: 240,
  heightZ: 24,
  ports: [
    { id: 'ring-a', label: '细绳拉环 A', type: 'mechanical', offsetX: -50, offsetY: 60, offsetZ: 22 },
    { id: 'ring-b', label: '细绳拉环 B', type: 'mechanical', offsetX: 50, offsetY: 60, offsetZ: 22 }
  ],
  defaultParams: { f1N: 2.0, f2N: 2.0, angleBetweenDeg: 60 },
  paramSchema: [
    { key: 'f1N', label: '分力 F₁', kind: 'slider', min: 0.5, max: 5.0, step: 0.1, unit: 'N' },
    { key: 'f2N', label: '分力 F₂', kind: 'slider', min: 0.5, max: 5.0, step: 0.1, unit: 'N' },
    { key: 'angleBetweenDeg', label: '两分力夹角 θ', kind: 'slider', min: 15, max: 150, step: 5, unit: '°' }
  ],
  getReadout: (instance, simOutput) => {
    const f1 = Number(simOutput?.coupledF1N ?? instance.params.f1N ?? 2.0)
    const f2 = Number(simOutput?.coupledF2N ?? instance.params.f2N ?? 2.0)
    const ang = Number(simOutput?.coupledAngleDeg ?? instance.params.angleBetweenDeg ?? 60)
    const res = calcForceComposition(f1, f2, ang)
    const resultant = simOutput?.coupledResultantN !== undefined ? Number(simOutput.coupledResultantN) : res.resultantN
    return [
      { label: simOutput?.coupledResultantN !== undefined ? '实测合力 F' : '理论合力 F', value: resultant.toFixed(2), unit: 'N', tone: 'accent' },
      { label: '分力夹角 θ', value: `${Math.round(ang)}`, unit: '°' },
      { label: 'F₁ / F₂', value: `${f1.toFixed(2)} / ${f2.toFixed(2)}`, unit: 'N' }
    ]
  },
  render3D: (props) => <RubberBandBoard3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-160} y={-120} width={320} height={240} cornerRadius={8} fill="#c89f6d" stroke="#8c6239" strokeWidth={2} />
      <Rect x={-144} y={-104} width={288} height={208} fill="#f8fafc" stroke="#cbd5e1" strokeWidth={1} />
      <Line points={[0, -78, 0, 12]} stroke="#f59e0b" strokeWidth={4} />
      <Text x={-100} y={40} width={200} align="center" text="力的合成图板 (节点 O)" fontSize={12} fill="#334155" />
    </Group>
  )
}

/* 12. 打点计时器纸带 (Ticker-Tape Paper Ribbon) — Auto-threads Ticker Timer <-> Lab Cart! */
export const paperTapeDef: ApparatusDefinition = {
  type: 'paper-tape',
  name: '打点纸带',
  category: 'mechanics',
  group: 'hanging',
  featured: true,
  engineStatus: 'ready',
  keywords: ['zhidai', 'dadianzhidai', 'zd', 'ddzd', 'paper', 'tape', '计数点', '打点'],
  description: '1.8cm 宽实验纸带，与打点计时器和小车同台摆放时自动穿孔连接，运行后按 50Hz 实时打出真实碳粉/电火花点迹（每 5 点标红计数点）并自动逐差求加速度。',
  width: 280,
  height: 22,
  heightZ: 8,
  ports: [
    { id: 'tail', label: '纸带进端', type: 'mechanical', offsetX: -140, offsetY: 0, offsetZ: 4 },
    { id: 'lead', label: '小车固定端', type: 'mechanical', offsetX: 140, offsetY: 0, offsetZ: 4 }
  ],
  getPorts: (instance, simOutput) => {
    const detached = Boolean(instance.params.detached ?? false)
    const savedDots = parsePaperTapeDotsCsv(instance.params.recordedDotsCsv)
    const maxDot = savedDots.length > 0 ? savedDots[savedDots.length - 1] : 0
    const spanCm = detached
      ? Math.max(20, maxDot + 5, Number(instance.params.lengthCm ?? 32))
      : Number(simOutput?.tapeSpanCm ?? instance.params.lengthCm ?? 32)
    const halfPx = Math.round(Math.max(30, (spanCm * 10) / 2))
    return [
      { id: 'tail', label: '纸带进端', type: 'mechanical', offsetX: -halfPx, offsetY: 0, offsetZ: 4 },
      { id: 'lead', label: '小车固定端', type: 'mechanical', offsetX: halfPx, offsetY: 0, offsetZ: 4 }
    ]
  },
  defaultParams: { lengthCm: 32, detached: false, recordedDotsCsv: '' },
  paramSchema: [
    { key: 'lengthCm', label: '初始纸带长度', kind: 'slider', min: 15, max: 60, step: 1, unit: 'cm' },
    { key: 'detached', label: '纸带状态', kind: 'boolean', trueLabel: '已取出测量', falseLabel: '穿入计时器' }
  ],
  getReadout: (instance, simOutput) => {
    const liveDots = Array.isArray(simOutput?.dotsCm) ? (simOutput!.dotsCm as number[]) : []
    const dots = liveDots.length > 0 ? liveDots : parsePaperTapeDotsCsv(instance.params.recordedDotsCsv)
    const spanCm = Number(simOutput?.tapeSpanCm ?? (dots.length > 0 ? dots[dots.length - 1] : 0))
    const analysis = analyzePaperTapeDots(dots, 50)
    const accel = Number(simOutput?.measuredAccelMs2 ?? analysis.accelMs2 ?? 0)
    const out: { label: string; value: string; unit?: string; tone?: 'normal' | 'accent' | 'warning' | 'danger' }[] = [
      {
        label: Boolean(instance.params.detached) ? '已取出点数' : '已打点数',
        value: `${dots.length}`,
        unit: '点',
        tone: 'accent'
      }
    ]
    if (analysis.intervalsCm.length > 0) {
      out.push({
        label: '计数间距(cm)',
        value: analysis.intervalsCm.slice(0, 4).map((x) => x.toFixed(1)).join(' / ')
      })
    } else if (spanCm > 0) {
      out.push({ label: '拉出长度', value: spanCm.toFixed(1), unit: 'cm' })
    }
    if (accel > 0.01) {
      out.push({ label: '逐差法 a', value: accel.toFixed(2), unit: 'm/s²', tone: 'accent' })
    }
    return out
  },
  render3D: (props) => <PaperTape3D {...props} />,
  renderKonva: ({ simOutput }) => {
    const dots = Array.isArray(simOutput?.dotsCm) ? (simOutput!.dotsCm as number[]) : []
    return (
      <Group>
        <Rect x={-140} y={-10} width={280} height={20} cornerRadius={2} fill="#fef9ec" stroke="#b45309" strokeWidth={1.2} />
        {dots.slice(-24).map((_, i) => (
          <Circle key={i} x={-120 + i * 10} y={0} radius={i % 5 === 0 ? 3 : 2} fill={i % 5 === 0 ? '#dc2626' : '#312e81'} />
        ))}
        <Text x={-70} y={-24} width={140} align="center" text={`纸带 (${dots.length} 点)`} fontSize={10} fill="#78350f" />
      </Group>
    )
  }
}

export const EXTRA_MECHANICS_APPARATUS: ApparatusDefinition[] = [
  airTrackDef,
  airSliderDef,
  tickerTimerDef,
  photogateTimerDef,
  projectileChuteDef,
  collisionBallDef,
  pulleyBlockDef,
  pendulumBobDef,
  centripetalDemoDef,
  strobeCameraDef,
  rubberBandBoardDef,
  paperTapeDef
]
