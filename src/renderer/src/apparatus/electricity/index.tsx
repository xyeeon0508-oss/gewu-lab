import { Circle, Group, Line, Rect, Text } from 'react-konva'
import type { ApparatusDefinition } from '@renderer/core/types'
import {
  Ammeter3D,
  DcPowerSupply3D,
  FixedResistor3D,
  LightBulb3D,
  SlideRheostat3D,
  SpstSwitch3D,
  Voltmeter3D
} from '@renderer/apparatus/models/electricityCore'

/* ============================================================================
 * 1. 学生直流稳压电源 (DC Power Supply) — 18 × 11 × 13 cm (1.8 × 1.1 × 1.3 u)
 * ============================================================================ */

export const dcPowerSupplyDef: ApparatusDefinition = {
  type: 'dc-power-supply',
  name: '直流稳压电源',
  category: 'electricity',
  group: 'circuit',
  featured: true,
  engineStatus: 'ready',
  keywords: ['zhiliudianyuan', 'dianyuan', 'dy', 'dc', 'power', 'source', 'battery', 'voltage'],
  description: '18×11×13cm 教学直流稳压源，支持 0–15V 电动势与内阻 r 调节，含数显电压表与正负接线柱。',
  width: 180,
  height: 126,
  heightZ: 110,
  ports: [
    { id: 'pos', label: '正极 (+)', type: 'electrical', offsetX: -48, offsetY: 74, offsetZ: 28, polarity: '+' },
    { id: 'neg', label: '负极 (-)', type: 'electrical', offsetX: -12, offsetY: 74, offsetZ: 28, polarity: '-' }
  ],
  defaultParams: { voltage: 6.0, internalResistance: 0.5, powerOn: true },
  paramSchema: [
    { key: 'voltage', label: '电动势 E', kind: 'slider', min: 0, max: 15, step: 0.5, unit: 'V' },
    { key: 'internalResistance', label: '内阻 r', kind: 'slider', min: 0, max: 5, step: 0.1, unit: 'Ω' },
    { key: 'powerOn', label: '输出开关', kind: 'boolean', trueLabel: '通电', falseLabel: '断开' }
  ],
  getReadout: (instance) => {
    const v = Number(instance.params.voltage ?? 6)
    const r = Number(instance.params.internalResistance ?? 0.5)
    const on = Boolean(instance.params.powerOn ?? true)
    return [
      { label: '输出电压', value: on ? v.toFixed(1) : '0.0', unit: 'V', tone: on ? 'accent' : 'normal' },
      { label: '内阻 r', value: r.toFixed(1), unit: 'Ω' }
    ]
  },
  render3D: (props) => <DcPowerSupply3D {...props} />,
  renderKonva: ({ instance, schematicMode, darkRoom }) => {
    const v = Number(instance.params.voltage ?? 6)
    const on = Boolean(instance.params.powerOn ?? true)
    const stroke = darkRoom ? '#e2e8f0' : '#0f172a'
    if (schematicMode) {
      return (
        <Group>
          <Rect x={-90} y={-63} width={180} height={126} cornerRadius={8} fill={darkRoom ? 'rgba(15,23,42,0.75)' : 'rgba(255,255,255,0.9)'} stroke={darkRoom ? '#475569' : '#cbd5e1'} strokeWidth={1.5} />
          <Line points={[-48, 74, -48, 0, -10, 0]} stroke={stroke} strokeWidth={2.5} />
          <Line points={[-10, -26, -10, 26]} stroke={stroke} strokeWidth={2.5} />
          <Line points={[10, -14, 10, 14]} stroke={stroke} strokeWidth={5} />
          <Line points={[10, 0, 48, 0, 48, 74]} stroke={stroke} strokeWidth={2.5} />
          <Text x={-80} y={-54} width={160} align="center" text={`E=${on ? v.toFixed(1) : '0.0'}V`} fontSize={12} fontStyle="bold" fill={stroke} />
        </Group>
      )
    }
    return (
      <Group>
        <Rect x={-90} y={-63} width={180} height={126} cornerRadius={10} fill="#1f3a60" stroke="#0f172a" strokeWidth={2} />
        <Rect x={-72} y={-36} width={144} height={44} cornerRadius={6} fill="#070c16" stroke="#334155" strokeWidth={1.5} />
        <Text x={-68} y={-25} width={136} align="center" text={on ? `${v.toFixed(1)} V` : 'OFF'} fontSize={22} fontStyle="bold" fontFamily="Consolas, monospace" fill={on ? '#38bdf8' : '#64748b'} />
        <Circle x={70} y={-46} radius={5} fill={on ? '#22c55e' : '#64748b'} />
      </Group>
    )
  }
}

/* ============================================================================
 * 2. 单刀单掷开关 (SPST Knife Switch) — 7.5 × 4.2 cm
 * ============================================================================ */

export const spstSwitchDef: ApparatusDefinition = {
  type: 'spst-switch',
  name: '单刀单掷开关',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['kaiguan', 'kg', 'dandaodanzhi', 'switch', 'spst', 'knife'],
  description: '7.5×4.2cm 教学闸刀开关，可在属性栏切换断开/闭合，3D 铜闸刀同步抬合。',
  width: 76,
  height: 42,
  heightZ: 36,
  ports: [
    { id: 't1', label: '接线柱 1', type: 'electrical', offsetX: -28, offsetY: 0, offsetZ: 24 },
    { id: 't2', label: '接线柱 2', type: 'electrical', offsetX: 28, offsetY: 0, offsetZ: 24 }
  ],
  defaultParams: { closed: false },
  paramSchema: [
    { key: 'closed', label: '开关状态', kind: 'boolean', trueLabel: '闭合', falseLabel: '断开' }
  ],
  getReadout: (instance) => [
    { label: '状态', value: instance.params.closed ? '闭合' : '断开', tone: instance.params.closed ? 'accent' : 'normal' }
  ],
  render3D: (props) => <SpstSwitch3D {...props} />,
  renderKonva: ({ instance, schematicMode, darkRoom }) => {
    const closed = Boolean(instance.params.closed ?? false)
    const stroke = darkRoom ? '#e2e8f0' : '#0f172a'
    if (schematicMode) {
      return (
        <Group>
          <Line points={[-38, 0, -16, 0]} stroke={stroke} strokeWidth={2.5} />
          <Line points={[16, 0, 38, 0]} stroke={stroke} strokeWidth={2.5} />
          <Circle x={-16} y={0} radius={3.5} fill={stroke} />
          <Circle x={16} y={0} radius={3.5} fill={stroke} />
          <Line points={[-16, 0, 16, closed ? 0 : -16]} stroke="#d97706" strokeWidth={2.5} />
        </Group>
      )
    }
    return (
      <Group>
        <Rect x={-38} y={-21} width={76} height={42} cornerRadius={6} fill="#1f2937" stroke="#0f172a" strokeWidth={1.5} />
        <Line points={[-20, 0, 20, closed ? 0 : -14]} stroke="#f59e0b" strokeWidth={4} lineCap="round" />
      </Group>
    )
  }
}

/* ============================================================================
 * 3. 定值电阻 (Fixed Resistor Board) — 9.0 × 4.5 cm
 * ============================================================================ */

export const fixedResistorDef: ApparatusDefinition = {
  type: 'fixed-resistor',
  name: '定值电阻',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['dingzhidianzu', 'dianzu', 'dz', 'resistor', 'ohm', 'r'],
  description: '9×4.5cm 教学定值电阻板，阻值 1–200Ω 连续可调。',
  width: 92,
  height: 46,
  heightZ: 30,
  ports: [
    { id: 't1', label: '左接线柱', type: 'electrical', offsetX: -36, offsetY: 0, offsetZ: 24 },
    { id: 't2', label: '右接线柱', type: 'electrical', offsetX: 36, offsetY: 0, offsetZ: 24 }
  ],
  defaultParams: { resistance: 10 },
  paramSchema: [
    { key: 'resistance', label: '电阻阻值 R', kind: 'slider', min: 1, max: 200, step: 1, unit: 'Ω' }
  ],
  getReadout: (instance) => [
    { label: '阻值 R', value: `${Number(instance.params.resistance ?? 10)}`, unit: 'Ω', tone: 'accent' }
  ],
  render3D: (props) => <FixedResistor3D {...props} />,
  renderKonva: ({ instance, schematicMode, darkRoom }) => {
    const r = Number(instance.params.resistance ?? 10)
    const stroke = darkRoom ? '#e2e8f0' : '#0f172a'
    if (schematicMode) {
      return (
        <Group>
          <Line points={[-46, 0, -24, 0]} stroke={stroke} strokeWidth={2.5} />
          <Line points={[24, 0, 46, 0]} stroke={stroke} strokeWidth={2.5} />
          <Rect x={-24} y={-11} width={48} height={22} fill={darkRoom ? '#0f172a' : '#ffffff'} stroke={stroke} strokeWidth={2.2} />
          <Text x={-30} y={-27} width={60} align="center" text={`${r}Ω`} fontSize={11} fontStyle="bold" fill={stroke} />
        </Group>
      )
    }
    return (
      <Group>
        <Rect x={-46} y={-23} width={92} height={46} cornerRadius={6} fill="#e2e8f0" stroke="#64748b" strokeWidth={1.5} />
        <Rect x={-24} y={-10} width={48} height={20} cornerRadius={4} fill="#b45309" />
        <Text x={-24} y={-6} width={48} align="center" text={`${r}Ω`} fontSize={11} fontStyle="bold" fill="#ffffff" />
      </Group>
    )
  }
}

/* ============================================================================
 * 4. 滑动变阻器 (Sliding Rheostat) — 21 × 8.5 × 6.5 cm
 * ============================================================================ */

export const slideRheostatDef: ApparatusDefinition = {
  type: 'slide-rheostat',
  name: '滑动变阻器',
  category: 'electricity',
  group: 'circuit',
  featured: true,
  engineStatus: 'ready',
  keywords: ['huadongbianzuqi', 'bianzuqi', 'hdbzq', 'bzq', 'rheostat', 'potentiometer'],
  description: '21cm 四接线柱教学滑动变阻器（A/B/C/D），滑片位置实时联动，支持限流与分压接法。',
  width: 210,
  height: 64,
  heightZ: 88,
  ports: [
    { id: 'A', label: '左下 A', type: 'electrical', offsetX: -96, offsetY: 20, offsetZ: 20 },
    { id: 'B', label: '右下 B', type: 'electrical', offsetX: 96, offsetY: 20, offsetZ: 20 },
    { id: 'C', label: '左上 C', type: 'electrical', offsetX: -96, offsetY: -18, offsetZ: 74 },
    { id: 'D', label: '右上 D', type: 'electrical', offsetX: 96, offsetY: -18, offsetZ: 74 }
  ],
  defaultParams: { maxResistance: 20, sliderPos: 0.5 },
  paramSchema: [
    { key: 'maxResistance', label: '最大阻值 Rₘ', kind: 'slider', min: 5, max: 100, step: 5, unit: 'Ω' },
    { key: 'sliderPos', label: '滑片位置', kind: 'slider', min: 0, max: 1, step: 0.02 }
  ],
  getReadout: (instance) => {
    const rMax = Number(instance.params.maxResistance ?? 20)
    const p = Number(instance.params.sliderPos ?? 0.5)
    return [
      { label: '左段阻值', value: (rMax * p).toFixed(1), unit: 'Ω', tone: 'accent' },
      { label: '滑片', value: `${Math.round(p * 100)}%` }
    ]
  },
  render3D: (props) => <SlideRheostat3D {...props} />,
  renderKonva: ({ instance, schematicMode, darkRoom }) => {
    const rMax = Number(instance.params.maxResistance ?? 20)
    const p = Number(instance.params.sliderPos ?? 0.5)
    const sx = -70 + p * 140
    const stroke = darkRoom ? '#e2e8f0' : '#0f172a'
    if (schematicMode) {
      return (
        <Group>
          <Rect x={-70} y={-10} width={140} height={20} fill={darkRoom ? '#0f172a' : '#ffffff'} stroke={stroke} strokeWidth={2} />
          <Line points={[sx, -26, sx, -10]} stroke="#dc2626" strokeWidth={2.5} />
          <Line points={[-96, -26, 96, -26]} stroke={stroke} strokeWidth={2} />
          <Text x={-60} y={14} width={120} align="center" text={`${(rMax * p).toFixed(1)}/${rMax}Ω`} fontSize={11} fill={stroke} />
        </Group>
      )
    }
    return (
      <Group>
        <Rect x={-100} y={-24} width={200} height={48} cornerRadius={8} fill="#475569" stroke="#1e293b" strokeWidth={2} />
        <Line points={[-94, -18, 94, -18]} stroke="#e2e8f0" strokeWidth={4} />
        <Rect x={sx - 12} y={-26} width={24} height={18} cornerRadius={4} fill="#0f172a" />
        <Text x={-60} y={4} width={120} align="center" text={`${(rMax * p).toFixed(1)} / ${rMax} Ω`} fontSize={11} fontStyle="bold" fill="#f8fafc" />
      </Group>
    )
  }
}

/* ============================================================================
 * 5. 小灯泡座 (Miniature Bulb & Holder) — 7.0 × 6.8 × 5.2 cm
 * ============================================================================ */

export const lightBulbDef: ApparatusDefinition = {
  type: 'light-bulb',
  name: '小灯泡',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['xiaodengpao', 'dengpao', 'dp', 'xdp', 'bulb', 'lamp', 'light'],
  description: '7×5.2cm 螺口小灯泡座（额定 2.5V / 3.8V 可选），通电后玻璃泡与灯丝随功率真实发光。',
  width: 72,
  height: 52,
  heightZ: 68,
  ports: [
    { id: 't1', label: '接线柱 1', type: 'electrical', offsetX: -26, offsetY: 14, offsetZ: 24 },
    { id: 't2', label: '接线柱 2', type: 'electrical', offsetX: 26, offsetY: 14, offsetZ: 24 }
  ],
  defaultParams: { ratedVoltage: 2.5, ratedCurrent: 0.3, previewLit: false },
  paramSchema: [
    { key: 'ratedVoltage', label: '额定电压', kind: 'slider', min: 1.5, max: 6, step: 0.1, unit: 'V' },
    { key: 'ratedCurrent', label: '额定电流', kind: 'slider', min: 0.1, max: 1.0, step: 0.05, unit: 'A' },
    { key: 'previewLit', label: '点亮预览', kind: 'boolean', trueLabel: '发光', falseLabel: '熄灭' }
  ],
  getReadout: (instance) => [
    { label: '规格', value: `${Number(instance.params.ratedVoltage ?? 2.5).toFixed(1)}V / ${Number(instance.params.ratedCurrent ?? 0.3).toFixed(2)}A` }
  ],
  render3D: (props) => <LightBulb3D {...props} />,
  renderKonva: ({ instance, schematicMode, darkRoom }) => {
    const lit = Boolean(instance.params.previewLit)
    const stroke = darkRoom ? '#e2e8f0' : '#0f172a'
    if (schematicMode) {
      return (
        <Group>
          <Circle radius={18} fill={lit ? 'rgba(250,204,21,0.35)' : 'transparent'} stroke={stroke} strokeWidth={2} />
          <Line points={[-12, -12, 12, 12]} stroke={stroke} strokeWidth={2} />
          <Line points={[-12, 12, 12, -12]} stroke={stroke} strokeWidth={2} />
        </Group>
      )
    }
    return (
      <Group>
        <Rect x={-36} y={-26} width={72} height={52} cornerRadius={8} fill="#1f2937" stroke="#0f172a" strokeWidth={1.5} />
        <Circle x={0} y={-2} radius={16} fill={lit ? '#fde047' : '#e2e8f0'} stroke="#94a3b8" strokeWidth={2} />
      </Group>
    )
  }
}

/* ============================================================================
 * 6 & 7. 教学电流表 & 电压表 (Slanted Bench Meters) — 11.5 × 9.5 × 9.0 cm
 * ============================================================================ */

export const ammeterDef: ApparatusDefinition = {
  type: 'ammeter',
  name: '直流电流表',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['dianliubiao', 'dlb', 'ammeter', 'current', 'amp'],
  description: '11.5×9.5cm 双量程教学电流表（0–0.6A / 0–3A），指针与课堂大字 HUD 实时联动。',
  width: 115,
  height: 92,
  heightZ: 92,
  ports: [
    { id: 'neg', label: '负极 (-)', type: 'electrical', offsetX: -36, offsetY: 28, offsetZ: 45, polarity: '-' },
    { id: 'r06', label: '0.6A 量程', type: 'electrical', offsetX: 0, offsetY: 28, offsetZ: 45, polarity: '+' },
    { id: 'r3', label: '3A 量程', type: 'electrical', offsetX: 36, offsetY: 28, offsetZ: 45, polarity: '+' }
  ],
  defaultParams: { range: '0.6', internalResistance: 0.1 },
  paramSchema: [
    {
      key: 'range',
      label: '量程选择',
      kind: 'select',
      options: [
        { label: '0 – 0.6 A', value: '0.6' },
        { label: '0 – 3 A', value: '3' }
      ]
    },
    { key: 'internalResistance', label: '表头内阻 Rₐ', kind: 'slider', min: 0, max: 2, step: 0.05, unit: 'Ω' }
  ],
  getReadout: (instance, simOutput) => {
    const val = Number(simOutput?.current ?? 0)
    return [
      { label: '电流 I', value: val.toFixed(3), unit: 'A', tone: 'accent' },
      { label: '量程', value: `${instance.params.range ?? '0.6'}`, unit: 'A' }
    ]
  },
  render3D: (props) => <Ammeter3D {...props} />,
  renderKonva: ({ instance, schematicMode, darkRoom }) => {
    const stroke = darkRoom ? '#e2e8f0' : '#0f172a'
    if (schematicMode) {
      return (
        <Group>
          <Circle radius={24} fill={darkRoom ? '#0f172a' : '#ffffff'} stroke={stroke} strokeWidth={2.2} />
          <Text x={-16} y={-10} width={32} align="center" text="A" fontSize={18} fontStyle="bold" fill="#dc2626" />
        </Group>
      )
    }
    return (
      <Group>
        <Rect x={-56} y={-44} width={112} height={88} cornerRadius={10} fill="#1f2937" stroke="#0f172a" strokeWidth={2} />
        <Rect x={-46} y={-34} width={92} height={48} cornerRadius={6} fill="#f8fafc" />
        <Text x={-40} y={-20} width={80} align="center" text={`A · ${instance.params.range ?? '0.6'}A`} fontSize={13} fontStyle="bold" fill="#dc2626" />
      </Group>
    )
  }
}

export const voltmeterDef: ApparatusDefinition = {
  type: 'voltmeter',
  name: '直流电压表',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['dianyabiao', 'dyb', 'voltmeter', 'voltage', 'volt'],
  description: '11.5×9.5cm 双量程教学电压表（0–3V / 0–15V），支持高阻测量与量程切换。',
  width: 115,
  height: 92,
  heightZ: 92,
  ports: [
    { id: 'neg', label: '负极 (-)', type: 'electrical', offsetX: -36, offsetY: 28, offsetZ: 45, polarity: '-' },
    { id: 'r3', label: '3V 量程', type: 'electrical', offsetX: 0, offsetY: 28, offsetZ: 45, polarity: '+' },
    { id: 'r15', label: '15V 量程', type: 'electrical', offsetX: 36, offsetY: 28, offsetZ: 45, polarity: '+' }
  ],
  defaultParams: { range: '3', internalResistance: 3000 },
  paramSchema: [
    {
      key: 'range',
      label: '量程选择',
      kind: 'select',
      options: [
        { label: '0 – 3 V', value: '3' },
        { label: '0 – 15 V', value: '15' }
      ]
    },
    { key: 'internalResistance', label: '表头内阻 Rᵥ', kind: 'slider', min: 1000, max: 30000, step: 500, unit: 'Ω' }
  ],
  getReadout: (instance, simOutput) => {
    const val = Number(simOutput?.voltage ?? 0)
    return [
      { label: '电压 U', value: val.toFixed(2), unit: 'V', tone: 'accent' },
      { label: '量程', value: `${instance.params.range ?? '3'}`, unit: 'V' }
    ]
  },
  render3D: (props) => <Voltmeter3D {...props} />,
  renderKonva: ({ instance, schematicMode, darkRoom }) => {
    const stroke = darkRoom ? '#e2e8f0' : '#0f172a'
    if (schematicMode) {
      return (
        <Group>
          <Circle radius={24} fill={darkRoom ? '#0f172a' : '#ffffff'} stroke={stroke} strokeWidth={2.2} />
          <Text x={-16} y={-10} width={32} align="center" text="V" fontSize={18} fontStyle="bold" fill="#2563eb" />
        </Group>
      )
    }
    return (
      <Group>
        <Rect x={-56} y={-44} width={112} height={88} cornerRadius={10} fill="#1f2937" stroke="#0f172a" strokeWidth={2} />
        <Rect x={-46} y={-34} width={92} height={48} cornerRadius={6} fill="#f8fafc" />
        <Text x={-40} y={-20} width={80} align="center" text={`V · ${instance.params.range ?? '3'}V`} fontSize={13} fontStyle="bold" fill="#2563eb" />
      </Group>
    )
  }
}

export const ELECTRICITY_APPARATUS: ApparatusDefinition[] = [
  dcPowerSupplyDef,
  spstSwitchDef,
  fixedResistorDef,
  slideRheostatDef,
  lightBulbDef,
  ammeterDef,
  voltmeterDef
]
