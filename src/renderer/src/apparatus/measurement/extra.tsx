import React from 'react'
import { Circle, Group, Rect, Text } from 'react-konva'
import type { ApparatusDefinition } from '@renderer/core/types'
import {
  DigitalScale3D,
  ForceSensor3D,
  Micrometer3D,
  Stopwatch3D,
  VernierCaliper3D
} from '@renderer/apparatus/models/measurement'
import { useLabStore } from '@renderer/store/useLabStore'

/* ============================================================================
 * 1. 游标卡尺 (Vernier Caliper) — 10 / 20 / 50 分度, 22 × 7.5 cm
 * ============================================================================ */
export const vernierCaliperDef: ApparatusDefinition = {
  type: 'vernier-caliper',
  name: '游标卡尺',
  category: 'measurement',
  group: 'measurement',
  engineStatus: 'ready',
  keywords: ['youbiaokachi', 'ybkc', 'kachi', 'vernier', 'caliper', '长度'],
  description: '支持 10/20/50 分度切换的高精度游标卡尺（0–150mm），可调节卡爪开口读取游标精确示数。',
  width: 220,
  height: 75,
  heightZ: 12,
  ports: [
    { id: 'jaw-a', label: '固定卡爪', type: 'signal', offsetX: -96, offsetY: 36, offsetZ: 4 },
    { id: 'jaw-b', label: '游标卡爪', type: 'signal', offsetX: -60, offsetY: 36, offsetZ: 4 }
  ],
  defaultParams: { divisions: '20', openingMm: 24.6 },
  paramSchema: [
    {
      key: 'divisions',
      label: '分度规格',
      kind: 'select',
      options: [
        { label: '10 分度 (0.1 mm)', value: '10' },
        { label: '20 分度 (0.05 mm)', value: '20' },
        { label: '50 分度 (0.02 mm)', value: '50' }
      ]
    },
    { key: 'openingMm', label: '卡爪开口', kind: 'slider', min: 0, max: 150, step: 0.02, unit: 'mm' }
  ],
  getReadout: (instance) => {
    const div = Number(instance.params.divisions ?? 20)
    const step = 1 / div
    const mm = Math.round(Number(instance.params.openingMm ?? 24.6) / step) * step
    return [
      { label: '读数 L', value: mm.toFixed(div === 10 ? 1 : 2), unit: 'mm', tone: 'accent' },
      { label: '精度', value: `${step.toFixed(div === 10 ? 1 : 2)}`, unit: 'mm' }
    ]
  },
  render3D: (props) => <VernierCaliper3D {...props} />,
  renderKonva: ({ instance }) => {
    const mm = Number(instance.params.openingMm ?? 24.6)
    return (
      <Group>
        <Rect x={-110} y={-12} width={220} height={24} cornerRadius={3} fill="#cbd5e1" stroke="#475569" strokeWidth={1.5} />
        <Rect x={-104} y={12} width={14} height={28} fill="#94a3b8" stroke="#475569" strokeWidth={1.2} />
        <Rect x={-86 + Math.min(140, mm)} y={12} width={14} height={28} fill="#64748b" stroke="#334155" strokeWidth={1.2} />
        <Text x={-60} y={-6} width={150} align="center" text={`${mm.toFixed(2)} mm`} fontSize={11} fontStyle="bold" fill="#0f172a" />
      </Group>
    )
  }
}

/* ============================================================================
 * 2. 螺旋测微器 / 千分尺 (Micrometer Screw Gauge) — 0–25 mm, 0.01 mm 精度
 * ============================================================================ */
export const micrometerDef: ApparatusDefinition = {
  type: 'micrometer',
  name: '螺旋测微器',
  category: 'measurement',
  group: 'measurement',
  engineStatus: 'ready',
  keywords: ['luoxuanceweiqi', 'lxcwq', 'qianfenchi', 'qfc', 'micrometer', '直径'],
  description: '0–25mm 千分尺（最小分度 0.01mm，估读至 0.001mm），专用于金属丝直径精准测量。',
  width: 130,
  height: 55,
  heightZ: 18,
  ports: [{ id: 'anvil', label: '测砧口', type: 'signal', offsetX: -32, offsetY: -18, offsetZ: 8 }],
  defaultParams: { openingMm: 0.452 },
  paramSchema: [
    { key: 'openingMm', label: '测微读数', kind: 'slider', min: 0, max: 25, step: 0.005, unit: 'mm' }
  ],
  getReadout: (instance) => [
    { label: '读数 d', value: Number(instance.params.openingMm ?? 0.452).toFixed(3), unit: 'mm', tone: 'accent' }
  ],
  render3D: (props) => <Micrometer3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-62} y={-24} width={124} height={48} cornerRadius={8} fill="#334155" stroke="#0f172a" strokeWidth={1.5} />
      <Text x={-56} y={-7} width={112} align="center" text={`${Number(instance.params.openingMm ?? 0.452).toFixed(3)} mm`} fontSize={11} fontStyle="bold" fill="#f8fafc" />
    </Group>
  )
}

/* ============================================================================
 * 3. 电子秒表 (Digital Stopwatch) — 7.2 × 8.5 cm, Syncs with Sim Clock
 * ============================================================================ */
export const stopwatchDef: ApparatusDefinition = {
  type: 'stopwatch',
  name: '电子秒表',
  category: 'measurement',
  group: 'measurement',
  engineStatus: 'ready',
  keywords: ['miaobiao', 'dianzimiabiao', 'mb', 'dzmb', 'stopwatch', 'timer', '时间'],
  description: '0.01s 精度数字电子秒表，与实验台仿真时钟实时同步计时，适用于单摆周期与直线运动测时。',
  width: 72,
  height: 86,
  heightZ: 20,
  ports: [{ id: 'sync', label: '计时触发', type: 'signal', offsetX: 0, offsetY: 0, offsetZ: 18 }],
  defaultParams: { offsetSec: 0 },
  paramSchema: [
    { key: 'offsetSec', label: '基准零点偏移', kind: 'number', min: 0, step: 0.1, unit: 's' }
  ],
  getReadout: (instance) => {
    const t = Math.max(0, useLabStore.getState().simTime - Number(instance.params.offsetSec ?? 0))
    return [{ label: '计时 t', value: t.toFixed(2), unit: 's', tone: 'accent' }]
  },
  render3D: (props) => <Stopwatch3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-36} y={-42} width={72} height={84} cornerRadius={12} fill="#1e293b" stroke="#0f172a" strokeWidth={1.5} />
      <Rect x={-26} y={-22} width={52} height={26} cornerRadius={4} fill="#d9ead3" />
      <Text x={-26} y={-14} width={52} align="center" text="0.00s" fontSize={11} fontStyle="bold" fill="#0f172a" />
    </Group>
  )
}

/* ============================================================================
 * 4. 电子天平 (Digital Electronic Balance) — 16 × 18 × 4.5 cm
 * ============================================================================ */
export const digitalScaleDef: ApparatusDefinition = {
  type: 'digital-scale',
  name: '电子天平',
  category: 'measurement',
  group: 'measurement',
  engineStatus: 'ready',
  keywords: ['tianping', 'dianzitianping', 'dianzicheng', 'tp', 'dzc', 'scale', 'balance', 'mass'],
  description: '0.01g 精度教学电子天平（量程 2000g），将钩码、小车、玻璃砖等直接放到秤盘上即自动称重并实时显示在数码管上。',
  width: 160,
  height: 180,
  heightZ: 44,
  ports: [{ id: 'pan', label: '称量托盘', type: 'mechanical', offsetX: 0, offsetY: -14, offsetZ: 44 }],
  defaultParams: { sampleMassG: 0, tareG: 0 },
  paramSchema: [
    { key: 'sampleMassG', label: '附加砝码质量', kind: 'slider', min: 0, max: 2000, step: 0.5, unit: 'g' },
    { key: 'tareG', label: '去皮质量', kind: 'number', min: 0, max: 500, step: 0.1, unit: 'g' }
  ],
  getReadout: (instance, simOutput) => {
    const panMass = Number(simOutput?.measuredMassG ?? 0)
    const net = Math.max(0, panMass + Number(instance.params.sampleMassG ?? 0) - Number(instance.params.tareG ?? 0))
    return [{ label: '净重 m', value: net.toFixed(2), unit: 'g', tone: 'accent' }]
  },
  render3D: (props) => <DigitalScale3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-80} y={-90} width={160} height={180} cornerRadius={10} fill="#f1f5f9" stroke="#64748b" strokeWidth={1.8} />
      <Circle x={0} y={-14} radius={54} fill="#cbd5e1" stroke="#475569" strokeWidth={1.5} />
      <Text x={-60} y={54} width={120} align="center" text={`${Number(instance.params.sampleMassG ?? 0).toFixed(1)} g`} fontSize={12} fontStyle="bold" fill="#0f172a" />
    </Group>
  )
}

/* ============================================================================
 * 5. 数字力传感器 (Digital Force Sensor) — Connects directly to 3D Hanging Tree!
 * ============================================================================ */
export const forceSensorDef: ApparatusDefinition = {
  type: 'force-sensor',
  name: '数字力传感器',
  category: 'measurement',
  group: 'measurement',
  engineStatus: 'ready',
  keywords: ['lichuanganqi', 'lcgq', 'sensor', 'force', '拉力传感器'],
  description: '0.001N 高精度 DIS 数字拉压力传感器，支持直接磁吸悬挂于铁架台并实时读取下方拉力。',
  width: 48,
  height: 30,
  heightZ: 104,
  ports: [
    { id: 'hook-top', label: '上挂环', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 102, hangRole: 'child' },
    { id: 'hook-bottom', label: '下挂钩', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 4, hangRole: 'parent' },
    { id: 'data-out', label: '数据口', type: 'signal', offsetX: 24, offsetY: 0, offsetZ: 56 }
  ],
  defaultParams: { maxRangeN: 20 },
  paramSchema: [
    { key: 'maxRangeN', label: '传感器量程', kind: 'slider', min: 5, max: 50, step: 5, unit: 'N' }
  ],
  getReadout: (_instance, simOutput) => [
    { label: '数字拉力 F', value: Number(simOutput?.tensionN ?? 0).toFixed(3), unit: 'N', tone: 'accent' }
  ],
  render3D: (props) => <ForceSensor3D {...props} />,
  renderKonva: ({ simOutput }) => (
    <Group>
      <Rect x={-24} y={-15} width={48} height={30} cornerRadius={6} fill="#0f172a" stroke="#38bdf8" strokeWidth={1.5} />
      <Text x={-24} y={-5} width={48} align="center" text={`${Number(simOutput?.tensionN ?? 0).toFixed(2)}N`} fontSize={9.5} fontStyle="bold" fill="#38bdf8" />
    </Group>
  )
}

export const EXTRA_MEASUREMENT_APPARATUS: ApparatusDefinition[] = [
  vernierCaliperDef,
  micrometerDef,
  stopwatchDef,
  digitalScaleDef,
  forceSensorDef
]
