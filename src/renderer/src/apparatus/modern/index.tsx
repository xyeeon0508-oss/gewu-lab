import { Circle, Group, Line, Rect, Text } from 'react-konva'
import type { ApparatusDefinition } from '@renderer/core/types'
import { CATHODE_WORK_FUNCTIONS_EV, solvePhotoelectric } from '@renderer/engines/modern'
import {
  AlphaScatteringRig3D,
  AtomicSpectrometer3D,
  GAS_SPECTRA,
  Microammeter3D,
  MonochromaticUvLamp3D,
  Phototube3D,
  RippleTank3D,
  wavelengthToDisplayColor
} from '@renderer/apparatus/models/modern'

const OPTICAL_Z = 36

/* 1. 光电管实验座 (Phototube Assembly — Einstein Photoelectric Engine Ready) */
export const phototubeDef: ApparatusDefinition = {
  type: 'phototube',
  name: '光电管实验座',
  category: 'modern',
  group: 'modern',
  engineStatus: 'ready',
  keywords: ['guangdianguan', 'guangdianxiaoying', 'gdg', 'gdxy', 'phototube', 'photoelectric', '爱因斯坦'],
  description: '真空石英光电管（可选钠/钾/钙/锌/钨阴极），按爱因斯坦光电效应方程实时求解遏止电压 Uc 与饱和光电流。',
  width: 140,
  height: 92,
  heightZ: 120,
  ports: [
    { id: 'cathode', label: '阴极 K (-)', type: 'electrical', offsetX: -48, offsetY: 32, offsetZ: 28, polarity: '-' },
    { id: 'anode', label: '阳极 A (+)', type: 'electrical', offsetX: 48, offsetY: 32, offsetZ: 28, polarity: '+' },
    { id: 'window', label: '入射光窗', type: 'optical', offsetX: -34, offsetY: 0, offsetZ: 36 }
  ],
  defaultParams: { cathode: 'sodium', wavelengthNm: 365, intensity: 60 },
  paramSchema: [
    {
      key: 'cathode',
      label: '阴极金属材料',
      kind: 'select',
      options: Object.entries(CATHODE_WORK_FUNCTIONS_EV).map(([value, meta]) => ({
        value,
        label: `${meta.name} (W₀=${meta.workFunctionEv}eV)`
      }))
    },
    { key: 'wavelengthNm', label: '入射光波长 λ', kind: 'slider', min: 200, max: 750, step: 5, unit: 'nm' },
    { key: 'intensity', label: '入射光强', kind: 'slider', min: 0, max: 100, step: 5, unit: '%' }
  ],
  getReadout: (instance, simOutput) => {
    const effWl = Number(simOutput?.coupledWavelengthNm ?? instance.params.wavelengthNm ?? 365)
    const effIntensity =
      simOutput?.coupledIntensity !== undefined
        ? Number(simOutput.coupledIntensity)
        : Number(instance.params.intensity ?? 60)
    const res = solvePhotoelectric(effWl, String(instance.params.cathode ?? 'sodium'), effIntensity)
    const liveUa = simOutput?.currentMicroA !== undefined ? Number(simOutput.currentMicroA) : undefined
    const uRev = simOutput?.voltage !== undefined ? Number(simOutput.voltage) : undefined
    const noLight = effIntensity <= 0.1
    return [
      {
        label: '状态',
        value: noLight
          ? '无光照 (I=0)'
          : !res.emitsElectrons
            ? '未达截止频率'
            : liveUa !== undefined && uRev !== undefined && uRev >= res.stoppingVoltageV
              ? '反向遏止 (I=0)'
              : '产生光电子',
        tone: noLight || (liveUa !== undefined && liveUa <= 0.1) ? 'warning' : res.emitsElectrons ? 'accent' : 'warning'
      },
      ...(liveUa !== undefined
        ? [{ label: '实时光电流', value: liveUa.toFixed(1), unit: 'μA', tone: 'accent' as const }]
        : []),
      ...(uRev !== undefined
        ? [{ label: '反向电压 U', value: uRev.toFixed(2), unit: 'V' }]
        : []),
      { label: '入射波长 λ', value: `${effWl.toFixed(0)}`, unit: 'nm' },
      { label: '遏止电压 Uc', value: res.stoppingVoltageV.toFixed(2), unit: 'V', tone: 'accent' },
      { label: '截止波长 λ₀', value: res.cutoffWavelengthNm.toFixed(0), unit: 'nm' }
    ]
  },
  render3D: (props) => <Phototube3D {...props} />,
  renderKonva: ({ instance }) => {
    const res = solvePhotoelectric(
      Number(instance.params.wavelengthNm ?? 365),
      String(instance.params.cathode ?? 'sodium'),
      Number(instance.params.intensity ?? 60)
    )
    return (
      <Group>
        <Rect x={-70} y={-46} width={140} height={92} cornerRadius={10} fill="#1e293b" stroke="#059669" strokeWidth={1.8} />
        <Circle x={0} y={-6} radius={26} fill={res.emitsElectrons ? 'rgba(52,211,153,0.28)' : 'rgba(226,232,240,0.16)'} stroke="#cbd5e1" strokeWidth={1.6} />
        <Text x={-64} y={24} width={128} align="center" text={`光电管 Uc=${res.stoppingVoltageV.toFixed(2)}V`} fontSize={10.5} fontStyle="bold" fill="#a7f3d0" />
      </Group>
    )
  }
}

/* 2. 可调频单色/紫外光源 (Tunable Monochromatic / UV Lamp) */
export const monochromaticUvLampDef: ApparatusDefinition = {
  type: 'monochromatic-uv-lamp',
  name: '可调频单色光源',
  category: 'modern',
  group: 'modern',
  engineStatus: 'ready',
  keywords: ['danseguangyuan', 'ziwaiguang', 'dsgy', 'zwg', 'uv', 'monochromatic', 'lamp', '光子'],
  description: '200–750 nm 连续可调单色/紫外光源，实时显示频率 ν 与单光子能量 hν，用于光电效应与双缝干涉。',
  width: 120,
  height: 62,
  heightZ: 68,
  ports: [{ id: 'emit', label: '单色光出射口', type: 'optical', offsetX: 60, offsetY: 0, offsetZ: OPTICAL_Z }],
  defaultParams: { wavelengthNm: 365, intensity: 70, enabled: true },
  paramSchema: [
    { key: 'enabled', label: '光源开关', kind: 'boolean', trueLabel: '开启', falseLabel: '关闭' },
    { key: 'wavelengthNm', label: '输出波长 λ', kind: 'slider', min: 200, max: 750, step: 5, unit: 'nm' },
    { key: 'intensity', label: '输出光强', kind: 'slider', min: 10, max: 100, step: 5, unit: '%' }
  ],
  getReadout: (instance) => {
    const res = solvePhotoelectric(Number(instance.params.wavelengthNm ?? 365), 'sodium', 50)
    return [
      { label: '波长 λ', value: `${Number(instance.params.wavelengthNm ?? 365)}`, unit: 'nm', tone: 'accent' },
      { label: '频率 ν', value: res.frequencyTHz.toFixed(0), unit: 'THz' },
      { label: '光子能量 hν', value: res.photonEnergyEv.toFixed(2), unit: 'eV', tone: 'accent' }
    ]
  },
  render3D: (props) => <MonochromaticUvLamp3D {...props} />,
  renderKonva: ({ instance }) => {
    const wl = Number(instance.params.wavelengthNm ?? 365)
    const col = wavelengthToDisplayColor(wl)
    return (
      <Group>
        <Rect x={-58} y={-28} width={116} height={56} cornerRadius={8} fill="#1e293b" stroke={col} strokeWidth={2} />
        <Text x={-52} y={-7} width={104} align="center" text={`单色光 ${wl}nm`} fontSize={11} fontStyle="bold" fill="#f8fafc" />
      </Group>
    )
  }
}

/* 3. 高灵敏微安表 (High-Sensitivity Microammeter μA — MNA Ready) */
export const microammeterDef: ApparatusDefinition = {
  type: 'microammeter',
  name: '高灵敏微安表',
  category: 'modern',
  group: 'modern',
  engineStatus: 'ready',
  keywords: ['weianbiao', 'wab', 'microammeter', 'ua', '光电效应', '光电流'],
  description: '0–100 / 0–500 μA 双量程高灵敏微安表，已接入 MNA 电路实时解算，专用于测量微弱光电流。',
  width: 115,
  height: 92,
  heightZ: 92,
  ports: [
    { id: 'neg', label: '负极 (-)', type: 'electrical', offsetX: -28, offsetY: 28, offsetZ: 45, polarity: '-' },
    { id: 'pos', label: '正极 (+)', type: 'electrical', offsetX: 28, offsetY: 28, offsetZ: 45, polarity: '+' }
  ],
  defaultParams: { rangeMicroA: '100', internalResistance: 50 },
  paramSchema: [
    {
      key: 'rangeMicroA',
      label: '量程选择',
      kind: 'select',
      options: [
        { label: '0 – 100 μA', value: '100' },
        { label: '0 – 500 μA', value: '500' }
      ]
    },
    { key: 'internalResistance', label: '表头内阻 Rμ', kind: 'slider', min: 10, max: 300, step: 10, unit: 'Ω' }
  ],
  getReadout: (_instance, simOutput) => [
    { label: '微安读数 I', value: Number(simOutput?.currentMicroA ?? 0).toFixed(1), unit: 'μA', tone: 'accent' }
  ],
  render3D: (props) => <Microammeter3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-56} y={-44} width={112} height={88} cornerRadius={10} fill="#1f2937" stroke="#0284c7" strokeWidth={1.8} />
      <Rect x={-44} y={-32} width={88} height={44} cornerRadius={6} fill="#f8fafc" />
      <Text x={-40} y={-18} width={80} align="center" text={`μA (0-${instance.params.rangeMicroA ?? '100'})`} fontSize={11.5} fontStyle="bold" fill="#0284c7" />
    </Group>
  )
}

/* 4. 水面波槽与双振子 (Ripple Tank with Dual Wave Dippers) */
export const rippleTankDef: ApparatusDefinition = {
  type: 'ripple-tank',
  name: '水面波槽与双振子',
  category: 'modern',
  group: 'modern',
  engineStatus: 'demo',
  phaseTag: 'Phase 5',
  keywords: ['shuimianbocao', 'shuangzhenzi', 'smbc', 'ripple', 'tank', 'wave', '干涉', '衍射'],
  description: '32×24cm 透明水波演示槽，支持单/双振子切换，用于观察机械波的干涉条纹与单缝衍射现象。',
  width: 320,
  height: 240,
  heightZ: 68,
  ports: [{ id: 'center', label: '波槽中心', type: 'signal', offsetX: 0, offsetY: 0, offsetZ: 30 }],
  defaultParams: { sourceCount: '2', frequencyHz: 8, separationCm: 8 },
  paramSchema: [
    {
      key: 'sourceCount',
      label: '振子数量',
      kind: 'select',
      options: [
        { label: '双振子干涉 (2)', value: '2' },
        { label: '单点波源 (1)', value: '1' }
      ]
    },
    { key: 'frequencyHz', label: '振动频率 f', kind: 'slider', min: 2, max: 20, step: 1, unit: 'Hz' },
    { key: 'separationCm', label: '双振子间距 d', kind: 'slider', min: 3, max: 16, step: 1, unit: 'cm' }
  ],
  getReadout: (instance) => [
    { label: '模式', value: instance.params.sourceCount === '1' ? '单波源' : '双振子干涉' },
    { label: '频率 f', value: `${Number(instance.params.frequencyHz ?? 8)}`, unit: 'Hz', tone: 'accent' }
  ],
  render3D: (props) => <RippleTank3D {...props} />,
  renderKonva: ({ instance }) => {
    const dual = instance.params.sourceCount !== '1'
    const sepPx = (Number(instance.params.separationCm ?? 8) * 10) / 2
    const xs = dual ? [-sepPx, sepPx] : [0]
    return (
      <Group>
        <Rect x={-160} y={-120} width={320} height={240} cornerRadius={10} fill="rgba(14,165,233,0.18)" stroke="#0284c7" strokeWidth={2} />
        {xs.map((sx, i) => (
          <Group key={i} x={sx} y={-40}>
            <Circle radius={6} fill="#f59e0b" />
            {[26, 52, 78].map((r) => (
              <Circle key={r} radius={r} stroke="rgba(2,132,199,0.45)" strokeWidth={1.2} />
            ))}
          </Group>
        ))}
        <Text x={-80} y={88} width={160} align="center" text={`水波槽 ${Number(instance.params.frequencyHz ?? 8)}Hz`} fontSize={11} fontStyle="bold" fill="#0c4a6e" />
      </Group>
    )
  }
}

/* 5. 氢原子光谱仪 / 玻尔能级管 (Atomic Emission Spectrometer) */
export const atomicSpectrometerDef: ApparatusDefinition = {
  type: 'atomic-spectrometer',
  name: '氢原子光谱仪',
  category: 'modern',
  group: 'modern',
  engineStatus: 'demo',
  phaseTag: 'Phase 5',
  keywords: ['qingyuanzi', 'guangpuyi', 'boer', 'qyz', 'gpy', 'spectrometer', 'balmer', '能级'],
  description: '气体放电管与明线光谱观察仪（氢巴耳末系 / 氦 / 汞 / 钠），用于理解玻尔原子能级跃迁与特征谱线。',
  width: 200,
  height: 96,
  heightZ: 100,
  ports: [{ id: 'slit', label: '入射狭缝', type: 'optical', offsetX: -65, offsetY: 0, offsetZ: 60 }],
  defaultParams: { gas: 'H' },
  paramSchema: [
    {
      key: 'gas',
      label: '放电气体种类',
      kind: 'select',
      options: Object.entries(GAS_SPECTRA).map(([value, meta]) => ({ value, label: meta.label }))
    }
  ],
  getReadout: (instance) => {
    const spec = GAS_SPECTRA[String(instance.params.gas ?? 'H')] ?? GAS_SPECTRA.H
    return [{ label: '明线光谱', value: spec.label, tone: 'accent' }]
  },
  render3D: (props) => <AtomicSpectrometer3D {...props} />,
  renderKonva: ({ instance }) => {
    const spec = GAS_SPECTRA[String(instance.params.gas ?? 'H')] ?? GAS_SPECTRA.H
    return (
      <Group>
        <Rect x={-100} y={-48} width={200} height={96} cornerRadius={10} fill="#0f172a" stroke="#6366f1" strokeWidth={1.8} />
        <Rect x={-82} y={-24} width={164} height={36} cornerRadius={4} fill="#020617" />
        {spec.lines.map((ln, idx) => (
          <Line key={idx} points={[-80 + ln.frac * 160, -22, -80 + ln.frac * 160, 10]} stroke={ln.color} strokeWidth={3} />
        ))}
        <Text x={-90} y={20} width={180} align="center" text={spec.label} fontSize={10.5} fontStyle="bold" fill="#c7d2fe" />
      </Group>
    )
  }
}

/* 6. α 粒子散射演示装置 (Rutherford Alpha-Particle Scattering Rig) */
export const alphaScatteringRigDef: ApparatusDefinition = {
  type: 'alpha-scattering-rig',
  name: 'α 粒子散射演示装置',
  category: 'modern',
  group: 'modern',
  engineStatus: 'demo',
  phaseTag: 'Phase 5',
  keywords: ['alizi', 'sanshe', 'lusefu', 'alpha', 'scattering', 'rutherford', '金箔', '原子核'],
  description: '卢瑟福 α 粒子轰击极薄金箔实验模型，可旋转显微镜观察角（0°–180°）体验极少数大角度偏转规律。',
  width: 220,
  height: 220,
  heightZ: 82,
  ports: [{ id: 'foil', label: '金箔靶心', type: 'signal', offsetX: 0, offsetY: 0, offsetZ: 46 }],
  defaultParams: { detectorAngleDeg: 15 },
  paramSchema: [
    { key: 'detectorAngleDeg', label: '荧光显微镜观察角 θ', kind: 'slider', min: 0, max: 180, step: 5, unit: '°' }
  ],
  getReadout: (instance) => {
    const deg = Number(instance.params.detectorAngleDeg ?? 15)
    const hint = deg <= 20 ? '绝大多数几乎直穿' : deg <= 90 ? '少数发生明显偏转' : '极少数大角度弹回'
    return [
      { label: '观察角 θ', value: `${deg}`, unit: '°', tone: 'accent' },
      { label: '散射统计特征', value: hint }
    ]
  },
  render3D: (props) => <AlphaScatteringRig3D {...props} />,
  renderKonva: ({ instance }) => {
    const deg = Number(instance.params.detectorAngleDeg ?? 15)
    const rad = (deg * Math.PI) / 180
    return (
      <Group>
        <Circle radius={105} fill="rgba(30,41,59,0.12)" stroke="#475569" strokeWidth={2} />
        <Rect x={-94} y={-16} width={34} height={32} cornerRadius={4} fill="#475569" />
        <Line points={[0, -24, 0, 24]} stroke="#eab308" strokeWidth={4} />
        <Line points={[-60, 0, 0, 0]} stroke="#0ea5e9" strokeWidth={2.5} />
        <Line points={[0, 0, Math.cos(rad) * 86, Math.sin(rad) * 86]} stroke="#10b981" strokeWidth={3} />
        <Text x={-70} y={66} width={140} align="center" text={`α散射 θ=${deg}°`} fontSize={11} fontStyle="bold" fill="#065f46" />
      </Group>
    )
  }
}

export const MODERN_APPARATUS: ApparatusDefinition[] = [
  phototubeDef,
  monochromaticUvLampDef,
  microammeterDef,
  rippleTankDef,
  atomicSpectrometerDef,
  alphaScatteringRigDef
]
