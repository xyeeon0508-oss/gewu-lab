import { Arc, Circle, Group, Line, Rect, Text } from 'react-konva'
import type { ApparatusDefinition } from '@renderer/core/types'
import { calcDoubleSlitFringeMm } from '@renderer/engines/modern'
import {
  ConcaveLens3D,
  LightScreen3D,
  MicrometerEyepiece3D,
  OpticalBench3D,
  OpticalPin3D,
  ParallelLightSource3D,
  PlaneMirror3D,
  PointLightSource3D,
  Polarizer3D,
  SemicircleGlass3D,
  SlitPlate3D
} from '@renderer/apparatus/models/optics'

const OPTICAL_Z = 36

/* 1. 平行光源 / 复色光源 (Parallel / White Light Source) */
export const parallelLightSourceDef: ApparatusDefinition = {
  type: 'parallel-light-source',
  name: '平行/复色光源',
  category: 'optics',
  group: 'optics',
  engineStatus: 'demo',
  phaseTag: 'Phase 3',
  keywords: ['pingxingguangyuan', 'fuseguangyuan', 'baiguang', 'pxgy', 'parallel', 'light', 'white'],
  description: '三束平行光 / 复色白光光源盒，用于透镜聚焦、三棱镜色散与光的反射折射演示。',
  width: 110,
  height: 70,
  heightZ: 64,
  ports: [{ id: 'beam-out', label: '出光窗', type: 'optical', offsetX: 56, offsetY: 0, offsetZ: OPTICAL_Z }],
  defaultParams: { mode: 'white', beams: 3, powerOn: true },
  paramSchema: [
    {
      key: 'mode',
      label: '光谱模式',
      kind: 'select',
      options: [
        { label: '复色白光', value: 'white' },
        { label: '单色红光 (650nm)', value: 'red' },
        { label: '单色绿光 (532nm)', value: 'green' }
      ]
    },
    { key: 'beams', label: '平行光束数', kind: 'slider', min: 1, max: 5, step: 1 },
    { key: 'powerOn', label: '光源开关', kind: 'boolean', trueLabel: '点亮', falseLabel: '关闭' }
  ],
  render3D: (props) => <ParallelLightSource3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-55} y={-34} width={110} height={68} cornerRadius={8} fill="#1f2937" stroke="#0f172a" strokeWidth={1.6} />
      <Text x={-50} y={-7} width={100} align="center" text="平行光源" fontSize={11} fontStyle="bold" fill="#fef08a" />
    </Group>
  )
}

/* 2. 点光源 / 蜡烛光源 (Point / Candle Light Source) */
export const pointLightSourceDef: ApparatusDefinition = {
  type: 'point-light-source',
  name: '点光源/F光源',
  category: 'optics',
  group: 'optics',
  engineStatus: 'demo',
  phaseTag: 'Phase 3',
  keywords: ['dianguangyuan', 'lazhu', 'dgy', 'lz', 'point', 'candle', 'f光源', '物距'],
  description: '带 F 发光字样/点光源的立式光学物体座，用于探究凸透镜成像规律。',
  width: 52,
  height: 52,
  heightZ: 60,
  ports: [{ id: 'emit', label: '发光点', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: OPTICAL_Z }],
  defaultParams: { shape: 'f-led', powerOn: true },
  paramSchema: [
    {
      key: 'shape',
      label: '光源形态',
      kind: 'select',
      options: [
        { label: 'F 形 LED 物标', value: 'f-led' },
        { label: '点光源灯珠', value: 'point' },
        { label: '实验蜡烛', value: 'candle' }
      ]
    },
    { key: 'powerOn', label: '开关', kind: 'boolean', trueLabel: '点亮', falseLabel: '熄灭' }
  ],
  render3D: (props) => <PointLightSource3D {...props} />,
  renderKonva: () => (
    <Group>
      <Circle radius={18} fill="#fef08a" stroke="#ca8a04" strokeWidth={2} />
      <Text x={-16} y={-7} width={32} align="center" text="F" fontSize={13} fontStyle="bold" fill="#854d0e" />
    </Group>
  )
}

/* 3. 半圆形玻璃砖 (Semicircular Glass Block) — Raytracer Ready! */
export const semicircleGlassDef: ApparatusDefinition = {
  type: 'semicircle-glass',
  name: '半圆形玻璃砖',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['banyuanxingbolizhuan', 'banyuan', 'byx', 'semicircle', 'glass', '全反射', '临界角'],
  description: '可调直径与高度的半圆形光学玻璃砖，已接入斯涅尔折射与全反射追迹，可直观观察全反射临界角 C=arcsin(1/n)。',
  width: 90,
  height: 46,
  heightZ: 54,
  getDimensions: (instance) => {
    const dCm = Math.max(5, Number(instance.params.diameterCm ?? 9))
    const hCm = Math.max(4.2, Number(instance.params.heightCm ?? 5.2))
    return {
      width: Math.round(dCm * 10 + 16),
      height: Math.round(dCm * 10 + 16),
      heightZ: Math.round(hCm * 10 + 6)
    }
  },
  ports: [{ id: 'center', label: '圆心 O', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: OPTICAL_Z }],
  defaultParams: { refractiveIndex: 1.52, diameterCm: 9, heightCm: 5.2 },
  paramSchema: [
    { key: 'refractiveIndex', label: '折射率 n', kind: 'slider', min: 1.3, max: 2.0, step: 0.01 },
    { key: 'diameterCm', label: '玻璃砖直径 Ø', kind: 'slider', min: 5, max: 18, step: 0.5, unit: 'cm' },
    { key: 'heightCm', label: '玻璃砖高度', kind: 'slider', min: 4.2, max: 10, step: 0.5, unit: 'cm' }
  ],
  getReadout: (instance) => {
    const n = Number(instance.params.refractiveIndex ?? 1.52)
    const critDeg = (Math.asin(1 / Math.max(1.01, n)) * 180) / Math.PI
    return [
      { label: '折射率 n', value: n.toFixed(2), tone: 'accent' },
      { label: '临界角 C', value: critDeg.toFixed(1), unit: '°' }
    ]
  },
  render3D: (props) => <SemicircleGlass3D {...props} />,
  renderKonva: ({ instance }) => {
    const rPx = Math.max(5, Number(instance.params.diameterCm ?? 9)) * 5
    return (
      <Group>
        <Arc innerRadius={0} outerRadius={rPx} angle={180} rotation={0} fill="rgba(186,230,253,0.45)" stroke="#0284c7" strokeWidth={2} />
      </Group>
    )
  }
}

/* 4. 平面镜座 (Plane Mirror on Stand) — Raytracer Specular Reflection Ready! */
function getRectMountCenterZPx(heightCm: number): number {
  return Math.round(Math.max(OPTICAL_Z, (heightCm / 2 + 0.95) * 10))
}

export const planeMirrorDef: ApparatusDefinition = {
  type: 'plane-mirror',
  name: '平面镜',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['pingmianjing', 'pmj', 'jingzi', 'mirror', 'reflection', '反射'],
  description: '可调宽度与高度的光学镀银平面镜座，已接入实时光线追迹反射定律（入射角 = 反射角）。',
  width: 90,
  height: 18,
  heightZ: 64,
  getDimensions: (instance) => {
    const wCm = Math.max(4, Number(instance.params.widthCm ?? 9))
    const hCm = Math.max(3.5, Number(instance.params.heightCm ?? 4.2))
    const cz = getRectMountCenterZPx(hCm)
    return {
      width: Math.round(wCm * 10),
      height: 36,
      heightZ: Math.round(cz + hCm * 5)
    }
  },
  ports: [{ id: 'surface', label: '反射面中心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: OPTICAL_Z }],
  getPorts: (instance) => {
    const hCm = Math.max(3.5, Number(instance.params.heightCm ?? 4.2))
    return [{ id: 'surface', label: '反射面中心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: getRectMountCenterZPx(hCm) }]
  },
  defaultParams: { reflectivity: 0.98, widthCm: 9, heightCm: 4.2 },
  paramSchema: [
    { key: 'widthCm', label: '镜面宽度', kind: 'slider', min: 4, max: 22, step: 0.5, unit: 'cm' },
    { key: 'heightCm', label: '镜面高度', kind: 'slider', min: 3.5, max: 12, step: 0.5, unit: 'cm' }
  ],
  render3D: (props) => <PlaneMirror3D {...props} />,
  renderKonva: ({ instance }) => {
    const hw = Math.max(4, Number(instance.params.widthCm ?? 9)) * 5
    return (
      <Group>
        <Line points={[-hw, 0, hw, 0]} stroke="#0284c7" strokeWidth={4} />
        <Line points={[-hw, -5, hw, -5]} stroke="#64748b" strokeWidth={2} dash={[4, 4]} />
      </Group>
    )
  }
}

/* 5. 凹透镜座 (Concave Lens on Stand) */
function getExtraLensCenterZPx(diameterCm: number): number {
  const outerRCm = diameterCm / 2 + 0.24
  return Math.round(Math.max(OPTICAL_Z, (outerRCm + 0.85) * 10))
}

export const concaveLensDef: ApparatusDefinition = {
  type: 'concave-lens',
  name: '凹透镜',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['aotoujing', 'atj', 'toujing', 'concave', 'lens', '发散'],
  description: '带立式光学座的双凹发散透镜，焦距 f (-30 ~ -5 cm) 与口径 (3–14 cm) 可调，实时接入薄透镜发散追迹。',
  width: 38,
  height: 54,
  heightZ: 64,
  getDimensions: (instance) => {
    const dCm = Math.max(3, Number(instance.params.diameterCm ?? 5))
    const cz = getExtraLensCenterZPx(dCm)
    return {
      width: Math.round(Math.max(36, dCm * 5.2)),
      height: Math.round(dCm * 10 + 8),
      heightZ: Math.round(cz + (dCm / 2 + 0.24) * 10)
    }
  },
  ports: [{ id: 'optical-axis', label: '光心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: OPTICAL_Z }],
  getPorts: (instance) => {
    const dCm = Math.max(3, Number(instance.params.diameterCm ?? 5))
    return [{ id: 'optical-axis', label: '光心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: getExtraLensCenterZPx(dCm) }]
  },
  defaultParams: { focalLengthCm: -15, diameterCm: 5 },
  paramSchema: [
    { key: 'focalLengthCm', label: '焦距 f', kind: 'slider', min: -30, max: -5, step: 1, unit: 'cm' },
    { key: 'diameterCm', label: '透镜口径 Ø', kind: 'slider', min: 3, max: 14, step: 0.5, unit: 'cm' }
  ],
  getReadout: (instance) => [
    { label: '焦距 f', value: `${Number(instance.params.focalLengthCm ?? -15)}`, unit: 'cm', tone: 'accent' },
    { label: '口径 Ø', value: Number(instance.params.diameterCm ?? 5).toFixed(1), unit: 'cm' }
  ],
  render3D: (props) => <ConcaveLens3D {...props} />,
  renderKonva: ({ instance }) => {
    const halfH = Math.max(3, Number(instance.params.diameterCm ?? 5)) * 5
    const rim = Math.min(10, Math.max(5, halfH * 0.22))
    return (
      <Group>
        <Line
          points={[-rim, -halfH, rim, -halfH, 2.5, 0, rim, halfH, -rim, halfH, -2.5, 0]}
          closed
          fill="rgba(204, 251, 241, 0.55)"
          stroke="#0d9488"
          strokeWidth={2.2}
        />
        <Text
          x={-36}
          y={halfH + 4}
          width={72}
          align="center"
          text={`f=${Number(instance.params.focalLengthCm ?? -15)}cm`}
          fontSize={10}
          fill="#0f766e"
        />
      </Group>
    )
  }
}

/* 6. 光具座导轨 (Optical Bench Rail) */
export const opticalBenchDef: ApparatusDefinition = {
  type: 'optical-bench',
  name: '光具座',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['guangjuzuo', 'gjz', 'daogui', 'optical', 'bench', 'rail'],
  description: '长度可调（50–150cm）的带厘米标尺铝合金光具座，供光源、透镜、双缝挡板与光屏共轴对齐摆放。',
  width: 1000,
  height: 84,
  heightZ: 32,
  getDimensions: (instance) => ({
    width: Math.round(Math.max(50, Math.min(150, Number(instance.params.lengthCm ?? 100))) * 10),
    height: 84,
    heightZ: 32
  }),
  ports: [
    { id: 'left', label: '0cm 端', type: 'optical', offsetX: -480, offsetY: 0, offsetZ: 30 },
    { id: 'right', label: '100cm 端', type: 'optical', offsetX: 480, offsetY: 0, offsetZ: 30 }
  ],
  getPorts: (instance) => {
    const lenCm = Math.max(50, Math.min(150, Number(instance.params.lengthCm ?? 100)))
    const halfPx = Math.round(lenCm * 5 - 20)
    return [
      { id: 'left', label: '0cm 端', type: 'optical', offsetX: -halfPx, offsetY: 0, offsetZ: 30 },
      { id: 'right', label: `${lenCm}cm 端`, type: 'optical', offsetX: halfPx, offsetY: 0, offsetZ: 30 }
    ]
  },
  defaultParams: { lengthCm: 100 },
  paramSchema: [
    { key: 'lengthCm', label: '导轨长度', kind: 'slider', min: 50, max: 150, step: 10, unit: 'cm' }
  ],
  render3D: (props) => <OpticalBench3D {...props} />,
  renderKonva: ({ instance }) => {
    const lenCm = Math.max(50, Math.min(150, Number(instance.params.lengthCm ?? 100)))
    const wPx = lenCm * 10
    return (
      <Group>
        <Rect x={-wPx / 2} y={-24} width={wPx} height={48} cornerRadius={4} fill="#cbd5e1" stroke="#475569" strokeWidth={1.8} />
        <Text x={-120} y={-7} width={240} align="center" text={`光具座 (0 – ${lenCm} cm)`} fontSize={12} fontStyle="bold" fill="#0f172a" />
      </Group>
    )
  }
}

/* 7. 白色光屏座 (Optical Viewing Screen) */
export const lightScreenDef: ApparatusDefinition = {
  type: 'light-screen',
  name: '白色光屏',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['guangping', 'gp', 'baiping', 'screen', '像屏'],
  description: '宽高可调的带立式底座磨砂白屏，用于承接激光光斑、凸透镜实像或双缝干涉明暗条纹。',
  width: 34,
  height: 80,
  heightZ: 62,
  getDimensions: (instance) => {
    const wCm = Math.max(4, Number(instance.params.widthCm ?? 8))
    const hCm = Math.max(4, Number(instance.params.heightCm ?? 5))
    const cz = getRectMountCenterZPx(hCm)
    return {
      width: 36,
      height: Math.round(wCm * 10),
      heightZ: Math.round(cz + hCm * 5)
    }
  },
  ports: [{ id: 'screen-center', label: '光屏中心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: OPTICAL_Z }],
  getPorts: (instance) => {
    const hCm = Math.max(4, Number(instance.params.heightCm ?? 5))
    return [{ id: 'screen-center', label: '光屏中心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: getRectMountCenterZPx(hCm) }]
  },
  defaultParams: { showCrosshair: true, widthCm: 8, heightCm: 5 },
  paramSchema: [
    { key: 'showCrosshair', label: '显示十字标尺', kind: 'boolean', trueLabel: '显示', falseLabel: '隐藏' },
    { key: 'widthCm', label: '光屏宽度', kind: 'slider', min: 4, max: 24, step: 0.5, unit: 'cm' },
    { key: 'heightCm', label: '光屏高度', kind: 'slider', min: 4, max: 18, step: 0.5, unit: 'cm' }
  ],
  getReadout: (_instance, simOutput) => {
    if (!simOutput?.interferenceActive) return []
    return [
      { label: '干涉条纹 Δx', value: Number(simOutput.interferenceFringeMm ?? 0).toFixed(3), unit: 'mm', tone: 'accent' },
      { label: '光屏距 L', value: Number(simOutput.screenDistanceCm ?? 0).toFixed(1), unit: 'cm' },
      { label: '波长 λ', value: `${Number(simOutput.interferenceWavelengthNm ?? 632)}`, unit: 'nm' }
    ]
  },
  render3D: (props) => <LightScreen3D {...props} />,
  renderKonva: ({ instance }) => {
    const hPx = Math.max(4, Number(instance.params.widthCm ?? 8)) * 10
    return <Rect x={-8} y={-hPx / 2} width={16} height={hPx} cornerRadius={3} fill="#f8fafc" stroke="#475569" strokeWidth={1.8} />
  }
}

/* 8. 双缝 / 单缝挡板 (Double / Single Slit Plate) */
export const slitPlateDef: ApparatusDefinition = {
  type: 'slit-plate',
  name: '双缝/单缝挡板',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['shuangfeng', 'danfeng', 'ganshe', 'yanshe', 'sf', 'df', 'slit', 'interference', 'diffraction'],
  description: '可切换双缝干涉 / 单缝衍射的精密狭缝挡板，口径可调，按 Δx = (L/d)·λ 实时输出理论干涉条纹间距。',
  width: 32,
  height: 54,
  heightZ: 64,
  getDimensions: (instance) => {
    const dCm = Math.max(3.5, Number(instance.params.diameterCm ?? 5))
    const cz = getExtraLensCenterZPx(dCm)
    return {
      width: 34,
      height: Math.round(dCm * 10 + 8),
      heightZ: Math.round(cz + (dCm / 2 + 0.24) * 10)
    }
  },
  ports: [{ id: 'slit-center', label: '狭缝中心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: OPTICAL_Z }],
  getPorts: (instance) => {
    const dCm = Math.max(3.5, Number(instance.params.diameterCm ?? 5))
    return [{ id: 'slit-center', label: '狭缝中心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: getExtraLensCenterZPx(dCm) }]
  },
  defaultParams: { mode: 'double', slitSepMm: 0.25, screenDistCm: 60, refWavelengthNm: 633, diameterCm: 5 },
  paramSchema: [
    {
      key: 'mode',
      label: '狭缝模式',
      kind: 'select',
      options: [
        { label: '双缝干涉', value: 'double' },
        { label: '单缝衍射', value: 'single' }
      ]
    },
    { key: 'slitSepMm', label: '缝距 d', kind: 'slider', min: 0.1, max: 1.0, step: 0.05, unit: 'mm' },
    { key: 'screenDistCm', label: '屏距 L', kind: 'slider', min: 20, max: 120, step: 5, unit: 'cm' },
    { key: 'refWavelengthNm', label: '参考波长 λ', kind: 'slider', min: 380, max: 780, step: 5, unit: 'nm' },
    { key: 'diameterCm', label: '挡板口径 Ø', kind: 'slider', min: 3.5, max: 12, step: 0.5, unit: 'cm' }
  ],
  getReadout: (instance) => {
    const dx = calcDoubleSlitFringeMm(
      Number(instance.params.refWavelengthNm ?? 633),
      Number(instance.params.slitSepMm ?? 0.25),
      Number(instance.params.screenDistCm ?? 60)
    )
    return [
      { label: '条纹间距 Δx', value: dx.toFixed(3), unit: 'mm', tone: 'accent' },
      { label: '缝距 d', value: Number(instance.params.slitSepMm ?? 0.25).toFixed(2), unit: 'mm' }
    ]
  },
  render3D: (props) => <SlitPlate3D {...props} />,
  renderKonva: ({ instance }) => {
    const hPx = Math.max(3.5, Number(instance.params.diameterCm ?? 5)) * 10
    return (
      <Group>
        <Rect x={-6} y={-hPx / 2} width={12} height={hPx} fill="#111827" stroke="#475569" strokeWidth={1.5} />
        <Line points={[-6, -6, 6, -6]} stroke="#f8fafc" strokeWidth={2} />
        <Line points={[-6, 6, 6, 6]} stroke="#f8fafc" strokeWidth={2} />
      </Group>
    )
  }
}

/* 9. 干涉测量头（带分划板）(Micrometer Eyepiece) */
export const micrometerEyepieceDef: ApparatusDefinition = {
  type: 'micrometer-eyepiece',
  name: '干涉测量头',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['celiangtou', 'fenhuaban', 'clt', 'fhb', 'eyepiece', '双缝测波长'],
  description: '带分划板与螺旋手轮的目镜测量头，用于读取双缝干涉亮纹中心间距 Δx。',
  width: 110,
  height: 60,
  heightZ: 74,
  ports: [{ id: 'eye', label: '目镜光轴', type: 'optical', offsetX: -54, offsetY: 0, offsetZ: OPTICAL_Z }],
  defaultParams: { drumReadingMm: 12.45 },
  paramSchema: [{ key: 'drumReadingMm', label: '手轮分划读数', kind: 'slider', min: 0, max: 25, step: 0.01, unit: 'mm' }],
  getReadout: (instance) => [{ label: '分划读数', value: Number(instance.params.drumReadingMm ?? 12.45).toFixed(2), unit: 'mm', tone: 'accent' }],
  render3D: (props) => <MicrometerEyepiece3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-54} y={-22} width={108} height={44} cornerRadius={8} fill="#111827" stroke="#64748b" strokeWidth={1.6} />
      <Text x={-50} y={-7} width={100} align="center" text="干涉测量头" fontSize={10.5} fontStyle="bold" fill="#f8fafc" />
    </Group>
  )
}

/* 10. 偏振片座 (Optical Polarizer) */
export const polarizerDef: ApparatusDefinition = {
  type: 'polarizer',
  name: '偏振片',
  category: 'optics',
  group: 'optics',
  engineStatus: 'demo',
  phaseTag: 'Phase 3',
  keywords: ['pianzhenpian', 'pzp', 'polarizer', 'malus', '偏振'],
  description: '带 0–360° 角度刻度的起偏器/检偏器偏振片座，口径可调，用于演示光的偏振与马吕斯定律。',
  width: 34,
  height: 54,
  heightZ: 64,
  getDimensions: (instance) => {
    const dCm = Math.max(3.5, Number(instance.params.diameterCm ?? 5))
    const cz = getExtraLensCenterZPx(dCm)
    return {
      width: 36,
      height: Math.round(dCm * 10 + 10),
      heightZ: Math.round(cz + (dCm / 2 + 0.24) * 10)
    }
  },
  ports: [{ id: 'axis', label: '光轴中心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: OPTICAL_Z }],
  getPorts: (instance) => {
    const dCm = Math.max(3.5, Number(instance.params.diameterCm ?? 5))
    return [{ id: 'axis', label: '光轴中心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: getExtraLensCenterZPx(dCm) }]
  },
  defaultParams: { axisAngleDeg: 0, diameterCm: 5 },
  paramSchema: [
    { key: 'axisAngleDeg', label: '透振方向角 θ', kind: 'slider', min: 0, max: 360, step: 5, unit: '°' },
    { key: 'diameterCm', label: '镜片口径 Ø', kind: 'slider', min: 3.5, max: 12, step: 0.5, unit: 'cm' }
  ],
  getReadout: (instance) => [{ label: '透振角 θ', value: `${Number(instance.params.axisAngleDeg ?? 0)}`, unit: '°', tone: 'accent' }],
  render3D: (props) => <Polarizer3D {...props} />,
  renderKonva: ({ instance }) => {
    const halfH = Math.max(3.5, Number(instance.params.diameterCm ?? 5)) * 5
    return (
      <Group>
        <Line points={[0, -halfH, 0, halfH]} stroke="#7c3aed" strokeWidth={4} />
        <Text x={-26} y={halfH + 4} width={52} align="center" text={`${Number(instance.params.axisAngleDeg ?? 0)}°`} fontSize={10} fill="#5b21b6" />
      </Group>
    )
  }
}

/* 11. 光学大头针 (Optical Pin) */
export const opticalPinDef: ApparatusDefinition = {
  type: 'optical-pin',
  name: '光学大头针',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['datouzhen', 'dtz', 'chazhen', 'pin', '折射率'],
  description: '经典插针法测玻璃砖折射率定位大头针，立于台面标记入射与出射视线。',
  width: 14,
  height: 14,
  heightZ: 46,
  ports: [{ id: 'tip', label: '针尖位置', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: 4 }],
  defaultParams: { headColor: '#dc2626' },
  paramSchema: [{ key: 'headColor', label: '针帽颜色', kind: 'color' }],
  render3D: (props) => <OpticalPin3D {...props} />,
  renderKonva: ({ instance }) => <Circle radius={6} fill={String(instance.params.headColor ?? '#dc2626')} stroke="#ffffff" strokeWidth={1.5} />
}

export const EXTRA_OPTICS_APPARATUS: ApparatusDefinition[] = [
  parallelLightSourceDef,
  pointLightSourceDef,
  semicircleGlassDef,
  planeMirrorDef,
  concaveLensDef,
  opticalBenchDef,
  lightScreenDef,
  slitPlateDef,
  micrometerEyepieceDef,
  polarizerDef,
  opticalPinDef
]
