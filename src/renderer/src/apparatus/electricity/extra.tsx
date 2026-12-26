import React from 'react'
import { Circle, Group, Line, Rect, Text } from 'react-konva'
import type { ApparatusDefinition } from '@renderer/core/types'
import {
  AcSignalSource3D,
  BarMagnet3D,
  Capacitor3D,
  Diode3D,
  Galvanometer3D,
  InductorCoil3D,
  MetalWireBoard3D,
  Multimeter3D,
  Oscilloscope3D,
  Photoresistor3D,
  RelayModule3D,
  ResistanceBox3D,
  SpdtSwitch3D,
  Thermistor3D,
  Transformer3D
} from '@renderer/apparatus/models/electricityExtra'
import {
  calcMetalWireResistance,
  calcPhotoresistorResistance,
  calcThermistorResistance
} from '@renderer/engines/circuit/mna'

/* 1. 单刀双掷开关 (SPDT Switch) — MNA Ready */
export const spdtSwitchDef: ApparatusDefinition = {
  type: 'spdt-switch',
  name: '单刀双掷开关',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['dandaoshuangzhi', 'ddsz', 'kaiguan', 'spdt', 'switch', '双掷'],
  description: '三接线柱单刀双掷开关（公共端 + A/B 两掷位），适用于电容器充放电回路切换。',
  width: 90,
  height: 54,
  heightZ: 34,
  ports: [
    { id: 'com', label: '公共端 COM', type: 'electrical', offsetX: -34, offsetY: 0, offsetZ: 22 },
    { id: 'a', label: '触点 A', type: 'electrical', offsetX: 34, offsetY: -16, offsetZ: 22 },
    { id: 'b', label: '触点 B', type: 'electrical', offsetX: 34, offsetY: 16, offsetZ: 22 }
  ],
  defaultParams: { throwPos: 'a' },
  paramSchema: [
    {
      key: 'throwPos',
      label: '刀闸档位',
      kind: 'select',
      options: [
        { label: '接通 A 端', value: 'a' },
        { label: '接通 B 端', value: 'b' },
        { label: '中间断开', value: 'off' }
      ]
    }
  ],
  getReadout: (instance) => [{ label: '档位', value: String(instance.params.throwPos ?? 'a').toUpperCase(), tone: 'accent' }],
  render3D: (props) => <SpdtSwitch3D {...props} />,
  renderKonva: ({ instance }) => {
    const pos = String(instance.params.throwPos ?? 'a')
    return (
      <Group>
        <Rect x={-45} y={-27} width={90} height={54} cornerRadius={6} fill="#1f2937" stroke="#0f172a" strokeWidth={1.5} />
        <Line points={[-34, 0, 30, pos === 'a' ? -16 : pos === 'b' ? 16 : 0]} stroke="#f59e0b" strokeWidth={3.5} />
      </Group>
    )
  }
}

/* 2. 学生交流信号源 (AC Signal Generator) — 18 × 11 × 13 cm */
export const acSignalSourceDef: ApparatusDefinition = {
  type: 'ac-signal-source',
  name: '交流信号源',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['jiaoliudianyuan', 'xinhaoyuan', 'jldy', 'xhy', 'ac', 'signal', 'generator'],
  description: '学生交流信号发生器，支持有效值电压 0–15V、频率 1–1000Hz 与正弦/方波切换，配套变压器与示波器。',
  width: 180,
  height: 126,
  heightZ: 110,
  ports: [
    { id: 'ac1', label: 'AC 输出 1', type: 'electrical', offsetX: -42, offsetY: 66, offsetZ: 28 },
    { id: 'ac2', label: 'AC 输出 2', type: 'electrical', offsetX: 10, offsetY: 66, offsetZ: 28 }
  ],
  defaultParams: { voltageVrms: 6, freqHz: 50, waveform: 'sine', powerOn: true },
  paramSchema: [
    { key: 'voltageVrms', label: '交流电压 U', kind: 'slider', min: 0, max: 15, step: 0.5, unit: 'V' },
    { key: 'freqHz', label: '频率 f', kind: 'slider', min: 1, max: 1000, step: 1, unit: 'Hz' },
    {
      key: 'waveform',
      label: '波形',
      kind: 'select',
      options: [
        { label: '正弦波 (~)', value: 'sine' },
        { label: '方波 (⊓)', value: 'square' }
      ]
    },
    { key: 'powerOn', label: '输出开关', kind: 'boolean', trueLabel: '通电', falseLabel: '断开' }
  ],
  getReadout: (instance) => [
    { label: '交流 U', value: instance.params.powerOn ? Number(instance.params.voltageVrms ?? 6).toFixed(1) : '0.0', unit: 'V', tone: 'accent' },
    { label: '频率 f', value: `${Number(instance.params.freqHz ?? 50)}`, unit: 'Hz' }
  ],
  render3D: (props) => <AcSignalSource3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-90} y={-62} width={180} height={124} cornerRadius={10} fill="#312e81" stroke="#1e1b4b" strokeWidth={2} />
      <Text x={-80} y={-10} width={160} align="center" text={`AC ~ ${Number(instance.params.voltageVrms ?? 6)}V / ${Number(instance.params.freqHz ?? 50)}Hz`} fontSize={12} fontStyle="bold" fill="#e0e7ff" />
    </Group>
  )
}

/* 3. 旋钮式电阻箱 (Decade Resistance Box 0–9999 Ω) — MNA Ready */
export const resistanceBoxDef: ApparatusDefinition = {
  type: 'resistance-box',
  name: '旋钮式电阻箱',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['dianzuxiang', 'dzx', 'xuanniu', 'resistance', 'box', 'decade'],
  description: '0–9999.9Ω 精密旋钮式电阻箱，已直通直流 MNA 引擎，适用于测电动势与改装电表。',
  width: 165,
  height: 100,
  heightZ: 64,
  ports: [
    { id: 't1', label: '接线柱 1', type: 'electrical', offsetX: -68, offsetY: -32, offsetZ: 62 },
    { id: 't2', label: '接线柱 2', type: 'electrical', offsetX: 68, offsetY: -32, offsetZ: 62 }
  ],
  defaultParams: { resistance: 100 },
  paramSchema: [
    { key: 'resistance', label: '设定阻值 R', kind: 'slider', min: 0.1, max: 9999, step: 1, unit: 'Ω' }
  ],
  getReadout: (instance) => [
    { label: '阻值 R', value: Number(instance.params.resistance ?? 100).toFixed(1), unit: 'Ω', tone: 'accent' }
  ],
  render3D: (props) => <ResistanceBox3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-82} y={-50} width={164} height={100} cornerRadius={8} fill="#1f2937" stroke="#0f172a" strokeWidth={1.8} />
      <Text x={-74} y={-8} width={148} align="center" text={`电阻箱 ${Number(instance.params.resistance ?? 100)} Ω`} fontSize={12} fontStyle="bold" fill="#38bdf8" />
    </Group>
  )
}

/* 4. 电容器模块 (Capacitor Module) */
export const capacitorDef: ApparatusDefinition = {
  type: 'capacitor',
  name: '电容器',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['dianrongqi', 'dianrong', 'drq', 'dr', 'capacitor', 'rc', 'uf'],
  description: '电解/薄膜教学电容器模块（10–4700μF 可调），配合单刀双掷开关实时模拟 RC 指数充放电电压与双向电流。',
  width: 90,
  height: 54,
  heightZ: 62,
  ports: [
    { id: 'pos', label: '正极 (+)', type: 'electrical', offsetX: -34, offsetY: 0, offsetZ: 22, polarity: '+' },
    { id: 'neg', label: '负极 (-)', type: 'electrical', offsetX: 34, offsetY: 0, offsetZ: 22, polarity: '-' }
  ],
  defaultParams: { capacitanceUf: 1000 },
  paramSchema: [
    { key: 'capacitanceUf', label: '电容量 C', kind: 'slider', min: 10, max: 4700, step: 10, unit: 'μF' }
  ],
  getReadout: (instance, simOutput) => {
    const out: { label: string; value: string; unit?: string; tone?: 'normal' | 'accent' | 'warning' | 'danger' }[] = [
      { label: '电容 C', value: `${Number(instance.params.capacitanceUf ?? 1000)}`, unit: 'μF' }
    ]
    if (simOutput?.voltage !== undefined) {
      out.unshift({ label: '电容电压 Uc', value: Number(simOutput.voltage).toFixed(2), unit: 'V', tone: 'accent' })
    }
    if (simOutput?.currentMa !== undefined) {
      out.push({ label: '充放电流 Ic', value: Number(simOutput.currentMa).toFixed(2), unit: 'mA' })
    }
    return out
  },
  render3D: (props) => <Capacitor3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-45} y={-27} width={90} height={54} cornerRadius={6} fill="#e2e8f0" stroke="#475569" strokeWidth={1.5} />
      <Line points={[-6, -14, -6, 14]} stroke="#1d4ed8" strokeWidth={3.5} />
      <Line points={[6, -14, 6, 14]} stroke="#1d4ed8" strokeWidth={3.5} />
      <Text x={-42} y={13} width={84} align="center" text={`${Number(instance.params.capacitanceUf ?? 1000)}μF`} fontSize={9.5} fill="#0f172a" />
    </Group>
  )
}

/* 5. 电感线圈 / 螺线管 (Solenoid / Inductor Coil) */
export const inductorCoilDef: ApparatusDefinition = {
  type: 'inductor-coil',
  name: '螺线管（电感线圈）',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['luoxianguan', 'diangan', 'xianquan', 'lxg', 'dg', 'solenoid', 'inductor', 'coil', '楞次'],
  description: '中空多匝漆包铜线螺线管（匝数 N 可调），中孔可插入条形磁铁或铁芯探究电磁感应。',
  width: 120,
  height: 70,
  heightZ: 74,
  ports: [
    { id: 't1', label: '线圈端 1', type: 'electrical', offsetX: -48, offsetY: 22, offsetZ: 22 },
    { id: 't2', label: '线圈端 2', type: 'electrical', offsetX: 48, offsetY: 22, offsetZ: 22 }
  ],
  defaultParams: { turns: 400, hasIronCore: false },
  paramSchema: [
    { key: 'turns', label: '线圈匝数 N', kind: 'slider', min: 100, max: 1600, step: 100 },
    { key: 'hasIronCore', label: '插入软铁芯', kind: 'boolean', trueLabel: '已插入', falseLabel: '空心' }
  ],
  getReadout: (instance) => [{ label: '匝数 N', value: `${Number(instance.params.turns ?? 400)}`, unit: '匝', tone: 'accent' }],
  render3D: (props) => <InductorCoil3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-60} y={-35} width={120} height={70} cornerRadius={8} fill="#1f2937" stroke="#0f172a" strokeWidth={1.6} />
      <Rect x={-44} y={-20} width={88} height={36} cornerRadius={6} fill="#b45309" />
      <Text x={-42} y={-7} width={84} align="center" text={`N=${Number(instance.params.turns ?? 400)}`} fontSize={11} fontStyle="bold" fill="#fef3c7" />
    </Group>
  )
}

/* 6. 半导体二极管 (Semiconductor Diode) — MNA Ready */
export const diodeDef: ApparatusDefinition = {
  type: 'diode',
  name: '半导体二极管',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['erjiguan', 'ejg', 'diode', 'led', '单向导电'],
  description: '带正负极色环标识的硅二极管模块，用于探究半导体单向导电性。',
  width: 82,
  height: 44,
  heightZ: 28,
  ports: [
    { id: 'anode', label: '正极 (+)', type: 'electrical', offsetX: -32, offsetY: 0, offsetZ: 22, polarity: '+' },
    { id: 'cathode', label: '负极 (-)', type: 'electrical', offsetX: 32, offsetY: 0, offsetZ: 22, polarity: '-' }
  ],
  defaultParams: { forwardDropV: 0.7 },
  paramSchema: [{ key: 'forwardDropV', label: '正向压降', kind: 'slider', min: 0.2, max: 2.0, step: 0.1, unit: 'V' }],
  getReadout: (_instance, simOutput) => {
    const cond = simOutput?.conducting
    return [
      {
        label: '导通状态',
        value: cond === undefined ? '待测' : cond ? '正向导通 (~15Ω)' : '反向截止 (∞)',
        tone: cond ? 'accent' : 'warning'
      }
    ]
  },
  render3D: (props) => <Diode3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-41} y={-22} width={82} height={44} cornerRadius={6} fill="#e2e8f0" stroke="#475569" strokeWidth={1.5} />
      <Line points={[-14, -10, 10, 0, -14, 10, -14, -10]} closed fill="#1e293b" stroke="#0f172a" strokeWidth={1.5} />
      <Line points={[12, -11, 12, 11]} stroke="#0f172a" strokeWidth={3} />
    </Group>
  )
}

/* 7. 热敏电阻传感器 (Thermistor NTC/PTC) — MNA Ready */
export const thermistorDef: ApparatusDefinition = {
  type: 'thermistor',
  name: '热敏电阻',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['remindianzu', 'rmdz', 'thermistor', 'ntc', 'ptc', '温度传感器'],
  description: 'NTC / PTC 热敏电阻模块，调节环境温度 T 时阻值按指数规律实时改变并直通 MNA 电路。',
  width: 88,
  height: 48,
  heightZ: 34,
  ports: [
    { id: 't1', label: '接线柱 1', type: 'electrical', offsetX: -34, offsetY: 0, offsetZ: 22 },
    { id: 't2', label: '接线柱 2', type: 'electrical', offsetX: 34, offsetY: 0, offsetZ: 22 }
  ],
  defaultParams: { mode: 'ntc', temperatureC: 25 },
  paramSchema: [
    {
      key: 'mode',
      label: '热敏类型',
      kind: 'select',
      options: [
        { label: '负温度系数 (NTC)', value: 'ntc' },
        { label: '正温度系数 (PTC)', value: 'ptc' }
      ]
    },
    { key: 'temperatureC', label: '环境温度 T', kind: 'slider', min: 0, max: 100, step: 1, unit: '°C' }
  ],
  getReadout: (instance, simOutput) => {
    const effT = Number(simOutput?.coupledTempC ?? instance.params.temperatureC ?? 25)
    const r = calcThermistorResistance(effT, String(instance.params.mode ?? 'ntc'))
    return [
      { label: '实时阻值 R', value: r.toFixed(1), unit: 'Ω', tone: 'accent' },
      { label: '感应温度 T', value: `${effT.toFixed(0)}`, unit: '°C' }
    ]
  },
  render3D: (props) => <Thermistor3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-44} y={-24} width={88} height={48} cornerRadius={6} fill="#fee2e2" stroke="#dc2626" strokeWidth={1.6} />
      <Text x={-40} y={-7} width={80} align="center" text={`热敏 ${Number(instance.params.temperatureC ?? 25)}°C`} fontSize={10.5} fontStyle="bold" fill="#991b1b" />
    </Group>
  )
}

/* 8. 光敏电阻传感器 (Photoresistor / LDR) — MNA Ready */
export const photoresistorDef: ApparatusDefinition = {
  type: 'photoresistor',
  name: '光敏电阻',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['guangmindianzu', 'gmdz', 'photoresistor', 'ldr', '光控传感器'],
  description: '硫化镉光敏电阻，调节光照强度（1–1000 Lux）时阻值实时剧变并直通 MNA 电路。',
  width: 88,
  height: 48,
  heightZ: 30,
  ports: [
    { id: 't1', label: '接线柱 1', type: 'electrical', offsetX: -34, offsetY: 0, offsetZ: 22 },
    { id: 't2', label: '接线柱 2', type: 'electrical', offsetX: 34, offsetY: 0, offsetZ: 22 }
  ],
  defaultParams: { illuminanceLux: 200 },
  paramSchema: [
    { key: 'illuminanceLux', label: '光照强度', kind: 'slider', min: 1, max: 1000, step: 10, unit: 'Lux' }
  ],
  getReadout: (instance, simOutput) => {
    const lux = Number(simOutput?.coupledLux ?? instance.params.illuminanceLux ?? 200)
    const r = Number(simOutput?.resistance ?? calcPhotoresistorResistance(lux))
    return [
      { label: '实时阻值 R', value: r.toFixed(1), unit: 'Ω', tone: 'accent' },
      {
        label: simOutput?.coupledLux !== undefined ? '受光照度' : '环境照度',
        value: `${Math.round(lux)}`,
        unit: 'Lux'
      }
    ]
  },
  render3D: (props) => <Photoresistor3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-44} y={-24} width={88} height={48} cornerRadius={6} fill="#fef3c7" stroke="#d97706" strokeWidth={1.6} />
      <Text x={-40} y={-7} width={80} align="center" text={`光敏 ${Number(instance.params.illuminanceLux ?? 200)}lx`} fontSize={10} fontStyle="bold" fill="#92400e" />
    </Group>
  )
}

/* 9. 电磁继电器 (Electromagnetic Relay) */
export const relayModuleDef: ApparatusDefinition = {
  type: 'relay-module',
  name: '电磁继电器',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['jidianqi', 'diancijidianqi', 'jdq', 'relay', '自动控制'],
  description: '低电压控制高电压的电磁继电器模块，控制线圈电流达到阈值时自动吸合常开触点接通负载回路。',
  width: 110,
  height: 74,
  heightZ: 56,
  ports: [
    { id: 'coil-1', label: '控制线圈 1', type: 'electrical', offsetX: -44, offsetY: 22, offsetZ: 22 },
    { id: 'coil-2', label: '控制线圈 2', type: 'electrical', offsetX: -44, offsetY: -22, offsetZ: 22 },
    { id: 'com', label: '受控公共端', type: 'electrical', offsetX: 44, offsetY: 0, offsetZ: 22 },
    { id: 'no', label: '常开触点 NO', type: 'electrical', offsetX: 44, offsetY: -22, offsetZ: 22 }
  ],
  defaultParams: { pullInMa: 30, energized: false },
  paramSchema: [
    { key: 'pullInMa', label: '吸合电流阈值', kind: 'slider', min: 10, max: 100, step: 5, unit: 'mA' },
    { key: 'energized', label: '手动测试吸合', kind: 'boolean', trueLabel: '吸合', falseLabel: '释放' }
  ],
  getReadout: (instance, simOutput) => {
    const energized = Boolean(simOutput?.energized ?? instance.params.energized)
    const iMa = Number(simOutput?.currentMa ?? 0)
    return [
      { label: '衔铁触点', value: energized ? '已吸合 (NO 闭合)' : '释放 (断开)', tone: energized ? 'accent' : 'normal' },
      { label: '线圈电流', value: iMa.toFixed(1), unit: 'mA' }
    ]
  },
  render3D: (props) => <RelayModule3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-55} y={-37} width={110} height={74} cornerRadius={8} fill="#1f2937" stroke="#0284c7" strokeWidth={1.8} />
      <Text x={-48} y={-7} width={96} align="center" text="电磁继电器" fontSize={11} fontStyle="bold" fill="#e0f2fe" />
    </Group>
  )
}

/* 10. 灵敏电流计 (Center-Zero Galvanometer G) — MNA Ready */
export const galvanometerDef: ApparatusDefinition = {
  type: 'galvanometer',
  name: '灵敏电流计',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['lingmindianliuji', 'lmdlj', 'gbiao', 'galvanometer', '微电流', '楞次'],
  description: '零刻度在中央的双向灵敏电流计（-300 ~ +300 μA），用于楞次定律、电磁感应与微弱电流检测。',
  width: 115,
  height: 92,
  heightZ: 92,
  ports: [
    { id: 'neg', label: '负极 (-)', type: 'electrical', offsetX: -28, offsetY: 28, offsetZ: 45, polarity: '-' },
    { id: 'pos', label: '正极 (+)', type: 'electrical', offsetX: 28, offsetY: 28, offsetZ: 45, polarity: '+' }
  ],
  defaultParams: { internalResistance: 100 },
  paramSchema: [
    { key: 'internalResistance', label: '表头内阻 Rg', kind: 'slider', min: 10, max: 500, step: 10, unit: 'Ω' }
  ],
  getReadout: (_instance, simOutput) => [
    { label: '电流 Ig', value: Number(simOutput?.currentMicroA ?? 0).toFixed(1), unit: 'μA', tone: 'accent' }
  ],
  render3D: (props) => <Galvanometer3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-56} y={-44} width={112} height={88} cornerRadius={10} fill="#1f2937" stroke="#0f172a" strokeWidth={1.8} />
      <Rect x={-44} y={-32} width={88} height={44} cornerRadius={6} fill="#f8fafc" />
      <Text x={-40} y={-18} width={80} align="center" text="G (±300μA)" fontSize={12} fontStyle="bold" fill="#059669" />
    </Group>
  )
}

/* 11. 多用电表 (Multimeter) — 10.5 × 17 × 4 cm */
export const multimeterDef: ApparatusDefinition = {
  type: 'multimeter',
  name: '多用电表',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['duoyongdianbiao', 'wanyongbiao', 'dydb', 'wyb', 'multimeter', '欧姆档'],
  description: '实时接入 MNA 的多用电表（支持直点旋钮切换档位），内置欧姆档电源可实测电阻与二极管正反向单向导电性。',
  width: 106,
  height: 168,
  heightZ: 42,
  ports: [
    { id: 'red-probe', label: '红表笔 (+)', type: 'electrical', offsetX: 28, offsetY: 66, offsetZ: 42, polarity: '+' },
    { id: 'black-probe', label: '黑表笔 (-)', type: 'electrical', offsetX: -28, offsetY: 66, offsetZ: 42, polarity: '-' }
  ],
  defaultParams: { mode: 'ohm-x10', zeroTrim: 0 },
  paramSchema: [
    {
      key: 'mode',
      label: '选择开关档位',
      kind: 'select',
      options: [
        { label: '欧姆档 ×1', value: 'ohm-x1' },
        { label: '欧姆档 ×10', value: 'ohm-x10' },
        { label: '欧姆档 ×100', value: 'ohm-x100' },
        { label: '直流电压 10V', value: 'dcv-10' },
        { label: '直流电流 500mA', value: 'dca-500' }
      ]
    },
    { key: 'zeroTrim', label: '欧姆调零旋钮', kind: 'slider', min: -10, max: 10, step: 0.5 }
  ],
  getReadout: (instance, simOutput) => {
    const mode = String(instance.params.mode ?? 'ohm-x10')
    if (mode === 'dcv-10') {
      return [{ label: '直流电压 U', value: Number(simOutput?.voltage ?? 0).toFixed(2), unit: 'V', tone: 'accent' }]
    }
    if (mode === 'dca-500') {
      return [{ label: '直流电流 I', value: Number(simOutput?.currentMa ?? 0).toFixed(1), unit: 'mA', tone: 'accent' }]
    }
    const ohm = simOutput?.measuredOhm
    const open = typeof ohm !== 'number' || !Number.isFinite(ohm) || ohm > 99999
    return [
      {
        label: '实测电阻 R',
        value: open ? '∞ (开路/反偏)' : ohm >= 1000 ? `${(ohm / 1000).toFixed(2)}k` : ohm.toFixed(1),
        unit: open ? '' : 'Ω',
        tone: open ? 'warning' : 'accent'
      }
    ]
  },
  render3D: (props) => <Multimeter3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-52} y={-82} width={104} height={164} cornerRadius={10} fill="#f59e0b" stroke="#92400e" strokeWidth={2} />
      <Rect x={-40} y={-68} width={80} height={54} cornerRadius={5} fill="#f8fafc" />
      <Circle x={0} y={18} radius={22} fill="#1f2937" />
      <Text x={-40} y={-48} width={80} align="center" text="多用电表" fontSize={11} fontStyle="bold" fill="#0f172a" />
    </Group>
  )
}

/* 12. 教学示波器 (Bench Oscilloscope with Live Green Waveform CRT) — 26 × 14 × 18 cm */
export const oscilloscopeDef: ApparatusDefinition = {
  type: 'oscilloscope',
  name: '教学示波器',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'demo',
  phaseTag: 'Phase 5',
  keywords: ['shiboqi', 'sbq', 'oscilloscope', 'crt', 'waveform', '波形'],
  description: '双踪教学示波器，支持时基与垂直增益调节，直观观察交流电、自感与声波电压波形。',
  width: 260,
  height: 170,
  heightZ: 146,
  ports: [
    { id: 'ch1', label: 'CH1 信号输入', type: 'electrical', offsetX: 78, offsetY: 94, offsetZ: 36 },
    { id: 'gnd', label: '公共地 GND', type: 'electrical', offsetX: 108, offsetY: 94, offsetZ: 36, polarity: '-' }
  ],
  defaultParams: { timebaseMs: 4, voltPerDiv: 2 },
  paramSchema: [
    { key: 'timebaseMs', label: '扫描时基', kind: 'slider', min: 1, max: 20, step: 1, unit: 'ms/div' },
    { key: 'voltPerDiv', label: '垂直增益', kind: 'slider', min: 0.5, max: 10, step: 0.5, unit: 'V/div' }
  ],
  render3D: (props) => <Oscilloscope3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-130} y={-85} width={260} height={170} cornerRadius={10} fill="#334155" stroke="#0f172a" strokeWidth={2} />
      <Rect x={-110} y={-62} width={150} height={100} cornerRadius={6} fill="#062016" stroke="#22c55e" strokeWidth={1.5} />
      <Text x={-105} y={-18} width={140} align="center" text="示波器 CRT" fontSize={12} fontStyle="bold" fill="#4ade80" />
    </Group>
  )
}

/* 13. 条形 / 蹄形磁铁 (Bar / Horseshoe Magnet) — 12 × 2.4 × 1.6 cm */
export const barMagnetDef: ApparatusDefinition = {
  type: 'bar-magnet',
  name: '条形/蹄形磁铁',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['citie', 'tiaoxingcitie', 'tixingcitie', 'ct', 'magnet', 'north', 'south', '磁场'],
  description: '红 N 极 / 蓝 S 极教学永磁体（一键切换条形/蹄形），支持开启悬停插入螺线管演示电磁感应。',
  width: 120,
  height: 26,
  heightZ: 20,
  ports: [
    { id: 'north', label: 'N 极', type: 'signal', offsetX: -56, offsetY: 0, offsetZ: 10 },
    { id: 'south', label: 'S 极', type: 'signal', offsetX: 56, offsetY: 0, offsetZ: 10 }
  ],
  defaultParams: { shape: 'bar', fieldStrengthT: 0.25 },
  paramSchema: [
    {
      key: 'shape',
      label: '磁铁外形',
      kind: 'select',
      options: [
        { label: '条形磁铁', value: 'bar' },
        { label: '蹄形（U形）磁铁', value: 'horseshoe' }
      ]
    },
    { key: 'fieldStrengthT', label: '磁感应强度 B', kind: 'slider', min: 0.05, max: 1.0, step: 0.05, unit: 'T' }
  ],
  getReadout: (instance) => [{ label: '磁感应强度 B', value: Number(instance.params.fieldStrengthT ?? 0.25).toFixed(2), unit: 'T', tone: 'accent' }],
  render3D: (props) => <BarMagnet3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-60} y={-13} width={60} height={26} fill="#dc2626" stroke="#7f1d1d" strokeWidth={1.5} />
      <Rect x={0} y={-13} width={60} height={26} fill="#2563eb" stroke="#1e3a8a" strokeWidth={1.5} />
      <Text x={-52} y={-6} text="N" fontSize={12} fontStyle="bold" fill="#ffffff" />
      <Text x={38} y={-6} text="S" fontSize={12} fontStyle="bold" fill="#ffffff" />
    </Group>
  )
}

/* 14. 可拆式学生变压器 (Demountable Transformer) */
export const transformerDef: ApparatusDefinition = {
  type: 'transformer',
  name: '可拆变压器',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['bianyaqi', 'kechaibianyaqi', 'byq', 'transformer', '匝数'],
  description: '闭合硅钢片铁芯可拆学生变压器，原/副线圈匝数 n₁、n₂ 可调，实时计算理想变压比 U₂ = U₁·(n₂/n₁)。',
  width: 145,
  height: 96,
  heightZ: 120,
  ports: [
    { id: 'p1', label: '原线圈 1', type: 'electrical', offsetX: -56, offsetY: 36, offsetZ: 24 },
    { id: 'p2', label: '原线圈 2', type: 'electrical', offsetX: -24, offsetY: 36, offsetZ: 24 },
    { id: 's1', label: '副线圈 1', type: 'electrical', offsetX: 24, offsetY: 36, offsetZ: 24 },
    { id: 's2', label: '副线圈 2', type: 'electrical', offsetX: 56, offsetY: 36, offsetZ: 24 }
  ],
  defaultParams: { primaryTurns: 400, secondaryTurns: 800, primaryVoltageV: 6 },
  paramSchema: [
    { key: 'primaryTurns', label: '原线圈匝数 n₁', kind: 'slider', min: 100, max: 1600, step: 100 },
    { key: 'secondaryTurns', label: '副线圈匝数 n₂', kind: 'slider', min: 100, max: 1600, step: 100 },
    { key: 'primaryVoltageV', label: '原线圈输入 U₁', kind: 'slider', min: 0, max: 12, step: 0.5, unit: 'V' }
  ],
  getReadout: (instance, simOutput) => {
    const n1 = Math.max(1, Number(instance.params.primaryTurns ?? 400))
    const n2 = Number(instance.params.secondaryTurns ?? 800)
    const u1 = Number(instance.params.primaryVoltageV ?? 6)
    const u2 = simOutput?.voltage !== undefined ? Number(simOutput.voltage) : (u1 * n2) / n1
    return [
      { label: '副线圈 U₂', value: u2.toFixed(2), unit: 'V', tone: 'accent' },
      { label: '匝数比 n₂/n₁', value: (n2 / n1).toFixed(2) }
    ]
  },
  render3D: (props) => <Transformer3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-72} y={-48} width={144} height={96} cornerRadius={8} fill="#334155" stroke="#0f172a" strokeWidth={1.8} />
      <Text x={-66} y={-8} width={132} align="center" text={`变压器 ${Number(instance.params.primaryTurns ?? 400)}:${Number(instance.params.secondaryTurns ?? 800)}`} fontSize={11} fontStyle="bold" fill="#fef3c7" />
    </Group>
  )
}

/* 15. 金属丝电阻率测试架 (Metal Wire Resistivity Jig) — MNA Ready */
export const metalWireBoardDef: ApparatusDefinition = {
  type: 'metal-wire-board',
  name: '金属丝测试架',
  category: 'electricity',
  group: 'circuit',
  engineStatus: 'ready',
  keywords: ['jinshusi', 'dianzulv', 'jss', 'dzl', 'resistivity', 'wire', 'nichrome'],
  description: '金属丝电阻率测量木板架（镍铬/康铜/铁/铜丝、长度 L 与直径 d 可调），按 R=ρL/S 实时直通 MNA 电路。',
  width: 340,
  height: 58,
  heightZ: 28,
  ports: [
    { id: 't1', label: '左接线柱', type: 'electrical', offsetX: -152, offsetY: 0, offsetZ: 22 },
    { id: 't2', label: '右接线柱', type: 'electrical', offsetX: 152, offsetY: 0, offsetZ: 22 }
  ],
  defaultParams: { material: 'nichrome', lengthCm: 50, diameterMm: 0.4 },
  paramSchema: [
    {
      key: 'material',
      label: '金属丝材质',
      kind: 'select',
      options: [
        { label: '镍铬合金 (ρ=1.1×10⁻⁶)', value: 'nichrome' },
        { label: '康铜合金 (ρ=4.9×10⁻⁷)', value: 'constantan' },
        { label: '纯铁丝 (ρ=1.0×10⁻⁷)', value: 'iron' },
        { label: '紫铜丝 (ρ=1.72×10⁻⁸)', value: 'copper' }
      ]
    },
    { key: 'lengthCm', label: '接入长度 L', kind: 'slider', min: 10, max: 100, step: 2, unit: 'cm' },
    { key: 'diameterMm', label: '金属丝直径 d', kind: 'slider', min: 0.1, max: 1.5, step: 0.05, unit: 'mm' }
  ],
  getReadout: (instance) => {
    const r = calcMetalWireResistance(
      String(instance.params.material ?? 'nichrome'),
      Number(instance.params.lengthCm ?? 50),
      Number(instance.params.diameterMm ?? 0.4)
    )
    return [
      { label: '计算阻值 R', value: r.toFixed(2), unit: 'Ω', tone: 'accent' },
      { label: '长度 L', value: `${Number(instance.params.lengthCm ?? 50)}`, unit: 'cm' }
    ]
  },
  render3D: (props) => <MetalWireBoard3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-170} y={-28} width={340} height={56} cornerRadius={6} fill="#c89f6d" stroke="#8c6239" strokeWidth={1.8} />
      <Line points={[-152, 0, 152, 0]} stroke="#334155" strokeWidth={2.5} />
      <Text x={-100} y={8} width={200} align="center" text={`金属丝 L=${Number(instance.params.lengthCm ?? 50)}cm d=${Number(instance.params.diameterMm ?? 0.4)}mm`} fontSize={10.5} fill="#451a03" />
    </Group>
  )
}

export const EXTRA_ELECTRICITY_APPARATUS: ApparatusDefinition[] = [
  spdtSwitchDef,
  acSignalSourceDef,
  resistanceBoxDef,
  capacitorDef,
  inductorCoilDef,
  diodeDef,
  thermistorDef,
  photoresistorDef,
  relayModuleDef,
  galvanometerDef,
  multimeterDef,
  oscilloscopeDef,
  barMagnetDef,
  transformerDef,
  metalWireBoardDef
]
