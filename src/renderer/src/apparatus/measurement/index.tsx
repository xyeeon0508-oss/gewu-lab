import React from 'react'
import { Group, Line, Rect, Text } from 'react-konva'
import type { ApparatusDefinition } from '@renderer/core/types'
import { LabRuler3D } from '@renderer/apparatus/models/measurement'
import { GasSyringe3D } from '@renderer/apparatus/models/thermo'
import { calcIdealGasPressureKPa } from '@renderer/engines/thermo'

/* ============================================================================
 * 1. 30cm 精密刻度尺 (30cm Lab Ruler) — 30 × 0.3 × 3.0 cm (3.0 × 0.03 × 0.3 u)
 * ============================================================================ */

export const labRulerDef: ApparatusDefinition = {
  type: 'lab-ruler',
  name: '精密刻度尺',
  category: 'measurement',
  group: 'measurement',
  engineStatus: 'ready',
  keywords: ['keduchi', 'kdc', 'chizi', 'ruler', 'scale', '30cm', 'length'],
  description: '量程可调（15–60cm）的教学刻度尺，严格按 1:1 真实物理尺度绘制，可竖立或旋转测量距离与伸长量。',
  width: 300,
  height: 32,
  heightZ: 6,
  getDimensions: (instance) => {
    const lenCm = Math.max(15, Math.min(60, Number(instance.params.lengthCm ?? 30)))
    const upright = Boolean(instance.params.upright)
    return upright
      ? { width: 42, height: 42, heightZ: Math.round(lenCm * 10 + 10) }
      : { width: Math.round(lenCm * 10), height: 32, heightZ: 6 }
  },
  ports: [
    { id: 'zero', label: '0 刻度端', type: 'signal', offsetX: -140, offsetY: 0, offsetZ: 4 },
    { id: 'end', label: '30cm 端', type: 'signal', offsetX: 140, offsetY: 0, offsetZ: 4 }
  ],
  getPorts: (instance) => {
    const lenCm = Math.max(15, Math.min(60, Number(instance.params.lengthCm ?? 30)))
    const halfPx = Math.round(lenCm * 5 - 10)
    return [
      { id: 'zero', label: '0 刻度端', type: 'signal', offsetX: -halfPx, offsetY: 0, offsetZ: 4 },
      { id: 'end', label: `${lenCm}cm 端`, type: 'signal', offsetX: halfPx, offsetY: 0, offsetZ: 4 }
    ]
  },
  defaultParams: { upright: false, lengthCm: 30 },
  paramSchema: [
    { key: 'lengthCm', label: '刻度尺量程', kind: 'slider', min: 15, max: 60, step: 5, unit: 'cm' },
    { key: 'upright', label: '竖直立起测量高度', kind: 'boolean', trueLabel: '竖立', falseLabel: '平放' }
  ],
  render3D: (props) => <LabRuler3D {...props} />,
  renderKonva: ({ instance }) => {
    const lenCm = Math.max(15, Math.min(60, Number(instance.params.lengthCm ?? 30)))
    const wPx = lenCm * 10
    const span = wPx - 20
    return (
      <Group>
        <Rect x={-wPx / 2} y={-16} width={wPx} height={32} cornerRadius={3} fill="#fef9c3" stroke="#ca8a04" strokeWidth={1.5} />
        {Array.from({ length: lenCm + 1 }).map((_, cm) => {
          const x = -span / 2 + cm * (span / lenCm)
          return (
            <Line
              key={cm}
              points={[x, -16, x, cm % 5 === 0 ? -4 : -9]}
              stroke="#1e293b"
              strokeWidth={cm % 5 === 0 ? 1.5 : 1}
            />
          )
        })}
        <Text x={-span / 2} y={1} width={span} align="center" text={`0 — ${lenCm} cm`} fontSize={10} fontFamily="Consolas, monospace" fill="#334155" />
      </Group>
    )
  }
}

/* ============================================================================
 * 2. 密封刻度注射器 (Graduated Gas Syringe) — 15 × 3.6 × 3.6 cm (热学 PV=nRT)
 * ============================================================================ */

export const gasSyringeDef: ApparatusDefinition = {
  type: 'gas-syringe',
  name: '密封刻度注射器',
  category: 'thermo',
  group: 'thermo',
  engineStatus: 'ready',
  keywords: ['zhusheqi', 'zsq', 'syringe', 'gas', 'boyle', 'pv', '热学'],
  description: '60mL 透明刻度气体注射器，推动活塞改变封闭气体体积 V，按 PV=nRT 实时联动压强。',
  width: 150,
  height: 36,
  heightZ: 44,
  ports: [
    { id: 'nozzle', label: '气压接口', type: 'thermal', offsetX: 78, offsetY: 0, offsetZ: 28 }
  ],
  defaultParams: { volumeMl: 30, temperatureC: 25 },
  paramSchema: [
    { key: 'volumeMl', label: '气体体积 V', kind: 'slider', min: 10, max: 60, step: 1, unit: 'mL' },
    { key: 'temperatureC', label: '气体温度 T', kind: 'slider', min: 0, max: 100, step: 1, unit: '°C' }
  ],
  getReadout: (instance, simOutput) => {
    const v = Number(instance.params.volumeMl ?? 30)
    const tC = Number(simOutput?.coupledTempC ?? instance.params.temperatureC ?? 25)
    const p = calcIdealGasPressureKPa(v, tC)
    return [
      { label: '体积 V', value: `${v}`, unit: 'mL', tone: 'accent' },
      { label: '气压 P', value: p.toFixed(1), unit: 'kPa', tone: 'accent' },
      { label: '温度 T', value: `${tC.toFixed(0)}`, unit: '°C' }
    ]
  },
  render3D: (props) => <GasSyringe3D {...props} />,
  renderKonva: ({ instance }) => {
    const v = Number(instance.params.volumeMl ?? 30)
    return (
      <Group>
        <Rect x={-60} y={-16} width={120} height={32} cornerRadius={4} fill="rgba(224,242,254,0.6)" stroke="#0284c7" strokeWidth={1.8} />
        <Text x={-56} y={-6} width={112} align="center" text={`${v} mL`} fontSize={11} fontStyle="bold" fill="#0c4a6e" />
      </Group>
    )
  }
}

export const MEASUREMENT_THERMO_APPARATUS: ApparatusDefinition[] = [
  labRulerDef,
  gasSyringeDef
]
