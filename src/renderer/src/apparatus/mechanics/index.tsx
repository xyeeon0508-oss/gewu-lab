import React from 'react'
import { Circle, Group, Line, Rect, Text } from 'react-konva'
import type { ApparatusDefinition, ApparatusInstance } from '@renderer/core/types'
import {
  CoilSpring3D,
  HookedWeight3D,
  InclinedTrack3D,
  LabCart3D,
  RetortStand3D,
  SpringScale3D
} from '@renderer/apparatus/models/mechanics'

/* ============================================================================
 * 1. 铁架台 (Retort Stand) — Base 20×13 cm, Rod 52 cm tall, Adjustable Clamp
 * ============================================================================ */

function getRetortHookZPx(instance: ApparatusInstance): number {
  const clampCm = Number(instance.params.clampHeightCm ?? 44)
  return Math.max(120, Math.min(500, clampCm * 10 - 12))
}

export const retortStandDef: ApparatusDefinition = {
  type: 'retort-stand',
  name: '铁架台',
  category: 'mechanics',
  group: 'hanging',
  featured: true,
  engineStatus: 'ready',
  keywords: ['tiejiaitai', 'tjt', 'stand', 'retort', 'zhijia', 'guagou', '悬挂'],
  description: '标准铸铁底座与 52cm 不锈钢立杆，带可调高度铁夹与挂钩，可悬挂弹簧、测力计、钩码或单摆。',
  width: 200,
  height: 130,
  heightZ: 540,
  ports: [
    {
      id: 'clamp-hook',
      label: '横杆挂钩',
      type: 'mechanical',
      offsetX: 68,
      offsetY: 0,
      offsetZ: 428,
      hangRole: 'parent'
    }
  ],
  getPorts: (instance) => [
    {
      id: 'clamp-hook',
      label: '横杆挂钩',
      type: 'mechanical',
      offsetX: 68,
      offsetY: 0,
      offsetZ: getRetortHookZPx(instance),
      hangRole: 'parent'
    }
  ],
  defaultParams: {
    clampHeightCm: 44
  },
  paramSchema: [
    {
      key: 'clampHeightCm',
      label: '横杆挂钩高度',
      kind: 'slider',
      min: 16,
      max: 50,
      step: 1,
      unit: 'cm'
    }
  ],
  getReadout: (instance, simOutput) => {
    const h = Number(instance.params.clampHeightCm ?? 44)
    const tension = Number(simOutput?.tensionN ?? 0)
    return [
      { label: '挂钩高度', value: h.toFixed(0), unit: 'cm' },
      ...(tension > 0
        ? [{ label: '悬挂拉力', value: tension.toFixed(2), unit: 'N', tone: 'accent' as const }]
        : [])
    ]
  },
  render3D: (props) => <RetortStand3D {...props} />,
  renderKonva: ({ instance, darkRoom }) => {
    const clampCm = Number(instance.params.clampHeightCm ?? 44)
    const stroke = darkRoom ? '#cbd5e1' : '#334155'
    return (
      <Group>
        <Rect
          x={-100}
          y={-65}
          width={200}
          height={130}
          cornerRadius={8}
          fill={darkRoom ? '#1e293b' : '#334155'}
          stroke={stroke}
          strokeWidth={2}
        />
        <Circle x={-68} y={0} radius={10} fill="#cbd5e1" stroke="#475569" strokeWidth={2} />
        <Line points={[-68, 0, 68, 0]} stroke="#e2e8f0" strokeWidth={6} lineCap="round" />
        <Text
          x={-90}
          y={28}
          width={180}
          align="center"
          text={`铁架台 · 挂钩高 ${clampCm}cm`}
          fontSize={11}
          fill="#e2e8f0"
        />
      </Group>
    )
  }
}

/* ============================================================================
 * 2. 标准钩码 (Hooked Weight) — Authentic 50g / 100g / 200g / 500g Lab Scale
 *    50g: Ø2.8 cm × 3.2 cm body (total height 5.4 cm = 0.54 u)
 * ============================================================================ */

const WEIGHT_DIMENSIONS: Record<string, { r: number; bodyH: number; totalH: number }> = {
  '50': { r: 0.14, bodyH: 0.30, totalH: 0.52 },
  '100': { r: 0.165, bodyH: 0.36, totalH: 0.58 },
  '200': { r: 0.19, bodyH: 0.42, totalH: 0.64 },
  '500': { r: 0.22, bodyH: 0.50, totalH: 0.72 }
}

function getWeightDims(instance: ApparatusInstance) {
  const key = String(instance.params.massGrams ?? '50')
  return WEIGHT_DIMENSIONS[key] ?? WEIGHT_DIMENSIONS['50']
}

export const hookedWeightDef: ApparatusDefinition = {
  type: 'hooked-weight',
  name: '标准钩码',
  category: 'mechanics',
  group: 'hanging',
  featured: true,
  engineStatus: 'ready',
  keywords: ['gouma', 'gm', 'fama', 'fm', 'weight', 'mass', '50g', '100g', '悬挂'],
  description: '真实厘米比例实验钩码（50g 仅 Ø2.8×3.2cm），带上下挂钩，支持直接拖至铁架台、弹簧或其它钩码下自动磁吸叠挂。',
  width: 36,
  height: 36,
  heightZ: 54,
  ports: [
    { id: 'hook-top', label: '上挂钩', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 52, hangRole: 'child' },
    { id: 'hook-bottom', label: '下挂环', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 4, hangRole: 'parent' }
  ],
  getPorts: (instance) => {
    const dims = getWeightDims(instance)
    return [
      {
        id: 'hook-top',
        label: '上挂钩',
        type: 'mechanical',
        offsetX: 0,
        offsetY: 0,
        offsetZ: Math.round(dims.totalH * 100),
        hangRole: 'child'
      },
      {
        id: 'hook-bottom',
        label: '下挂环',
        type: 'mechanical',
        offsetX: 0,
        offsetY: 0,
        offsetZ: 4,
        hangRole: 'parent'
      }
    ]
  },
  defaultParams: {
    massGrams: '50',
    finish: 'chrome'
  },
  paramSchema: [
    {
      key: 'massGrams',
      label: '质量规格',
      kind: 'select',
      options: [
        { label: '50 g (0.49 N)', value: '50' },
        { label: '100 g (0.98 N)', value: '100' },
        { label: '200 g (1.96 N)', value: '200' },
        { label: '500 g (4.90 N)', value: '500' }
      ]
    },
    {
      key: 'finish',
      label: '表面工艺',
      kind: 'select',
      options: [
        { label: '镀铬钢', value: 'chrome' },
        { label: '标准黄铜', value: 'brass' },
        { label: '烤漆铸铁', value: 'iron' }
      ]
    }
  ],
  getReadout: (instance) => {
    const g = Number(instance.params.massGrams ?? 50)
    return [
      { label: '质量 m', value: `${g}`, unit: 'g', tone: 'accent' },
      { label: '重力 mg', value: ((g / 1000) * 9.8).toFixed(2), unit: 'N' }
    ]
  },
  render3D: (props) => <HookedWeight3D {...props} />,
  renderKonva: ({ instance }) => {
    const g = Number(instance.params.massGrams ?? 50)
    const finishKey = String(instance.params.finish ?? 'chrome')
    const fill =
      finishKey === 'brass' ? '#d4a634' : finishKey === 'iron' ? '#475569' : '#cbd5e1'
    const r = g >= 500 ? 20 : g >= 200 ? 17 : g >= 100 ? 15 : 13
    return (
      <Group>
        <Circle radius={r} fill={fill} stroke="#334155" strokeWidth={1.8} />
        <Text
          x={-20}
          y={-6}
          width={40}
          align="center"
          text={`${g}g`}
          fontSize={10}
          fontStyle="bold"
          fill="#0f172a"
        />
      </Group>
    )
  }
}

/* ============================================================================
 * 3. 轻质弹簧 (Helical Coil Spring) — Real 3D Helix Tube, Stretches via F = kx
 * ============================================================================ */

function getSpringTotalLengthPx(
  instance: ApparatusInstance,
  simOutput?: Record<string, unknown>
): number {
  const restCm = Number(instance.params.lengthCm ?? 12)
  const stretchPx = Number(simOutput?.stretchPx ?? 0)
  return restCm * 10 + stretchPx
}

export const coilSpringDef: ApparatusDefinition = {
  type: 'coil-spring',
  name: '轻质弹簧',
  category: 'mechanics',
  group: 'hanging',
  featured: true,
  engineStatus: 'ready',
  keywords: ['tanhuang', 'th', 'spring', 'hooke', 'huke', 'k', '弹力'],
  description: '遵循胡克定律 F=kx 的真实 3D 螺旋弹簧。挂在铁架台上并在下方挂接钩码时，弹簧会自动伸长。',
  width: 28,
  height: 28,
  heightZ: 120,
  ports: [
    { id: 'hook-top', label: '上挂环', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 120, hangRole: 'child' },
    { id: 'hook-bottom', label: '下挂钩', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 4, hangRole: 'parent' }
  ],
  getPorts: (instance, simOutput) => {
    const totalPx = getSpringTotalLengthPx(instance, simOutput)
    return [
      {
        id: 'hook-top',
        label: '上挂环',
        type: 'mechanical',
        offsetX: 0,
        offsetY: 0,
        offsetZ: Math.round(totalPx),
        hangRole: 'child'
      },
      {
        id: 'hook-bottom',
        label: '下挂钩',
        type: 'mechanical',
        offsetX: 0,
        offsetY: 0,
        offsetZ: 4,
        hangRole: 'parent'
      }
    ]
  },
  defaultParams: {
    stiffness: 20,
    lengthCm: 12,
    maxStretchCm: 18
  },
  paramSchema: [
    {
      key: 'stiffness',
      label: '劲度系数 k',
      kind: 'slider',
      min: 5,
      max: 100,
      step: 1,
      unit: 'N/m'
    },
    {
      key: 'lengthCm',
      label: '自然原长 L₀',
      kind: 'slider',
      min: 8,
      max: 20,
      step: 1,
      unit: 'cm'
    }
  ],
  getReadout: (instance, simOutput) => {
    const k = Number(instance.params.stiffness ?? 20)
    const restCm = Number(instance.params.lengthCm ?? 12)
    const tension = Number(simOutput?.tensionN ?? 0)
    const stretchCm = Number(simOutput?.stretchM ?? 0) * 100
    return [
      { label: '弹力 F', value: tension.toFixed(2), unit: 'N', tone: 'accent' },
      { label: '伸长 Δx', value: stretchCm.toFixed(2), unit: 'cm' },
      { label: '总长 L', value: (restCm + stretchCm).toFixed(2), unit: 'cm' },
      { label: 'k', value: k.toFixed(0), unit: 'N/m' }
    ]
  },
  render3D: (props) => <CoilSpring3D {...props} />,
  renderKonva: ({ instance, simOutput, darkRoom }) => {
    const totalLen = getSpringTotalLengthPx(instance, simOutput)
    const stroke = darkRoom ? '#e2e8f0' : '#334155'
    return (
      <Group>
        <Circle radius={12} fill="transparent" stroke={stroke} strokeWidth={2} />
        <Circle radius={6} fill="transparent" stroke="#3056d3" strokeWidth={1.5} />
        <Text
          x={-36}
          y={16}
          width={72}
          align="center"
          text={`L=${(totalLen / 10).toFixed(1)}cm`}
          fontSize={10}
          fill={stroke}
        />
      </Group>
    )
  }
}

/* ============================================================================
 * 4. 弹簧测力计 (Spring Dynamometer / Newton Meter) — 3.0 × 17.5 × 2.0 cm
 * ============================================================================ */

export const springScaleDef: ApparatusDefinition = {
  type: 'spring-scale',
  name: '弹簧测力计',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['tanhuangceliji', 'thclj', 'celiji', 'clj', 'newton', 'scale', 'dynamometer', '拉力'],
  description: '量程可选（2.5N / 5N / 10N）的教学弹簧测力计，支持悬于铁架台并直接读取下方钩码实时拉力。',
  width: 34,
  height: 24,
  heightZ: 180,
  ports: [
    { id: 'hook-top', label: '顶部提环', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 180, hangRole: 'child' },
    { id: 'hook-bottom', label: '底部挂钩', type: 'mechanical', offsetX: 0, offsetY: 0, offsetZ: 4, hangRole: 'parent' }
  ],
  getPorts: (_instance, simOutput) => {
    const stretchPx = Number(simOutput?.stretchPx ?? 0)
    return [
      {
        id: 'hook-top',
        label: '顶部提环',
        type: 'mechanical',
        offsetX: 0,
        offsetY: 0,
        offsetZ: Math.round(180 + stretchPx),
        hangRole: 'child'
      },
      {
        id: 'hook-bottom',
        label: '底部挂钩',
        type: 'mechanical',
        offsetX: 0,
        offsetY: 0,
        offsetZ: 4,
        hangRole: 'parent'
      }
    ]
  },
  defaultParams: {
    maxForce: 5
  },
  paramSchema: [
    {
      key: 'maxForce',
      label: '测力计量程',
      kind: 'select',
      options: [
        { label: '2.5 N', value: '2.5' },
        { label: '5 N', value: '5' },
        { label: '10 N', value: '10' }
      ]
    }
  ],
  getReadout: (instance, simOutput) => {
    const maxF = Number(instance.params.maxForce ?? 5)
    const f = Number(simOutput?.tensionN ?? 0)
    return [
      {
        label: '示数 F',
        value: Math.min(maxF, f).toFixed(2),
        unit: 'N',
        tone: f > maxF ? 'danger' : 'accent'
      },
      { label: '量程', value: `${maxF}`, unit: 'N' }
    ]
  },
  render3D: (props) => <SpringScale3D {...props} />,
  renderKonva: ({ simOutput }) => {
    const f = Number(simOutput?.tensionN ?? 0)
    return (
      <Group>
        <Rect x={-16} y={-14} width={32} height={28} cornerRadius={5} fill="#2563eb" stroke="#1e3a8a" strokeWidth={1.5} />
        <Text x={-26} y={16} width={52} align="center" text={`${f.toFixed(2)}N`} fontSize={10} fontStyle="bold" fill="#1e293b" />
      </Group>
    )
  }
}

/* ============================================================================
 * 5. 斜面长木板 (Inclined Wooden Track) — 60 × 12 cm with End Pulley
 * ============================================================================ */

export const inclinedTrackDef: ApparatusDefinition = {
  type: 'inclined-track',
  name: '斜面长木板',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['xiemian', 'changmuban', 'muban', 'xm', 'cmb', 'track', 'incline', 'pulley'],
  description: '长度（40–100cm）、倾角（0–35°）与动摩擦因数 μ 可调的实验长木板，支持自动承载实验小车、打点计时器、光电门与纸带。',
  width: 600,
  height: 120,
  heightZ: 120,
  getDimensions: (instance) => {
    const lenCm = Math.max(40, Math.min(100, Number(instance.params.lengthCm ?? 60)))
    const deg = Number(instance.params.angleDeg ?? 10)
    const baseCm = Math.max(0, Math.min(34, Number(instance.params.baseHeightCm ?? 0)))
    return {
      width: Math.round(lenCm * 10),
      height: 120,
      heightZ: Math.round(Math.max(40, baseCm * 10 + Math.sin((deg * Math.PI) / 180) * lenCm * 10 + 25))
    }
  },
  ports: [
    { id: 'pulley-end', label: '端头定滑轮', type: 'mechanical', offsetX: 314, offsetY: 0, offsetZ: 16 }
  ],
  getPorts: (instance) => {
    const lenCm = Math.max(40, Math.min(100, Number(instance.params.lengthCm ?? 60)))
    const deg = Number(instance.params.angleDeg ?? 10)
    const rad = (deg * Math.PI) / 180
    const basePx = Math.max(0, Math.min(340, Number(instance.params.baseHeightCm ?? 0) * 10))
    return [
      {
        id: 'pulley-end',
        label: '端头定滑轮',
        type: 'mechanical',
        offsetX: Math.round(lenCm * 5 + 14 * Math.cos(rad) + 8 * Math.sin(rad)),
        offsetY: 0,
        offsetZ: Math.round(basePx + 8 - 14 * Math.sin(rad) + 8 * Math.cos(rad))
      }
    ]
  },
  defaultParams: {
    angleDeg: 10,
    frictionCoeff: 0.15,
    lengthCm: 60,
    baseHeightCm: 0
  },
  paramSchema: [
    { key: 'lengthCm', label: '木板长度 L', kind: 'slider', min: 40, max: 100, step: 5, unit: 'cm' },
    { key: 'angleDeg', label: '斜面倾角 θ', kind: 'slider', min: 0, max: 35, step: 1, unit: '°' },
    { key: 'frictionCoeff', label: '动摩擦因数 μ', kind: 'slider', min: 0, max: 0.6, step: 0.02 },
    { key: 'baseHeightCm', label: '垫高支座高度', kind: 'slider', min: 0, max: 32, step: 2, unit: 'cm' }
  ],
  getReadout: (instance) => [
    { label: '倾角 θ', value: `${Number(instance.params.angleDeg ?? 10)}`, unit: '°' },
    { label: '摩擦 μ', value: Number(instance.params.frictionCoeff ?? 0.15).toFixed(2) }
  ],
  render3D: (props) => <InclinedTrack3D {...props} />,
  renderKonva: ({ instance }) => {
    const deg = Number(instance.params.angleDeg ?? 10)
    const lenCm = Math.max(40, Math.min(100, Number(instance.params.lengthCm ?? 60)))
    const wPx = lenCm * 10
    return (
      <Group>
        <Rect x={-wPx / 2} y={-60} width={wPx} height={120} cornerRadius={6} fill="#c89f6d" stroke="#8c6239" strokeWidth={2} />
        <Circle x={wPx / 2 + 12} y={0} radius={12} fill="#d4a634" stroke="#854d0e" strokeWidth={2} />
        <Text x={-100} y={-8} width={200} align="center" text={`长木板 ${lenCm}cm · θ=${deg}°`} fontSize={13} fontStyle="bold" fill="#451a03" />
      </Group>
    )
  }
}

/* ============================================================================
 * 6. 实验小车 (Lab Dynamics Cart) — 13 × 6.5 × 4.5 cm
 * ============================================================================ */

export const labCartDef: ApparatusDefinition = {
  type: 'lab-cart',
  name: '实验小车',
  category: 'mechanics',
  group: 'hanging',
  engineStatus: 'ready',
  keywords: ['shiyanxiaoche', 'xiaoche', 'xc', 'cart', 'car', 'dynamics'],
  description: '13×6.5cm 低摩擦四轮实验小车，带凹槽配重仓：可直接放入标准钩码实时增重并参与牛顿第二定律加速度演算，放到斜面上可带动纸带打点。',
  width: 130,
  height: 65,
  heightZ: 45,
  ports: [
    { id: 'tow-front', label: '前端牵引环', type: 'mechanical', offsetX: 69, offsetY: 0, offsetZ: 26 },
    { id: 'tow-rear', label: '后端纸带夹', type: 'mechanical', offsetX: -66, offsetY: 0, offsetZ: 26 }
  ],
  defaultParams: {
    massKg: 0.25,
    flagWidthMm: 12
  },
  paramSchema: [
    { key: 'massKg', label: '小车质量 M', kind: 'slider', min: 0.1, max: 2.0, step: 0.05, unit: 'kg' },
    { key: 'flagWidthMm', label: '挡光片宽 d', kind: 'slider', min: 5, max: 30, step: 1, unit: 'mm' }
  ],
  getReadout: (instance, simOutput) => {
    const baseKg = Number(instance.params.massKg ?? 0.25)
    const loadedG = Number(simOutput?.loadedMassG ?? 0)
    const loadedCount = Number(simOutput?.loadedWeightCount ?? 0)
    const totalKg = baseKg + loadedG / 1000
    const out: { label: string; value: string; unit?: string; tone?: 'normal' | 'accent' | 'warning' | 'danger' }[] = [
      {
        label: loadedG > 0 ? '总质量 M+Δm' : '质量 M',
        value: totalKg.toFixed(3).replace(/0$/, ''),
        unit: 'kg',
        tone: loadedG > 0 ? 'accent' : 'normal'
      }
    ]
    if (loadedG > 0) {
      out.push({
        label: '车内砝码',
        value: `${loadedCount}个 (+${Math.round(loadedG)}g)`,
        tone: 'accent'
      })
    }
    if (simOutput?.speedMs !== undefined) {
      out.push({ label: '瞬时速度 v', value: Number(simOutput.speedMs).toFixed(2), unit: 'm/s', tone: 'accent' })
    }
    if (simOutput?.accelMs2 !== undefined) {
      out.push({ label: '加速度 a', value: Number(simOutput.accelMs2).toFixed(2), unit: 'm/s²', tone: 'accent' })
    }
    if (simOutput?.mountLabel) {
      out.push({ label: '承载面', value: String(simOutput.mountLabel) })
    }
    return out
  },
  render3D: (props) => <LabCart3D {...props} />,
  renderKonva: ({ instance }) => {
    const m = Number(instance.params.massKg ?? 0.25)
    return (
      <Group>
        <Rect x={-65} y={-32} width={130} height={64} cornerRadius={8} fill="#2563eb" stroke="#1e3a8a" strokeWidth={2} />
        <Text x={-55} y={-8} width={110} align="center" text={`小车 ${m.toFixed(2)}kg`} fontSize={12} fontStyle="bold" fill="#ffffff" />
      </Group>
    )
  }
}

export const MECHANICS_APPARATUS: ApparatusDefinition[] = [
  retortStandDef,
  hookedWeightDef,
  coilSpringDef,
  springScaleDef,
  inclinedTrackDef,
  labCartDef
]
