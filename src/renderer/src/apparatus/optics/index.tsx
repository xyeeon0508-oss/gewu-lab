import { Circle, Group, Line, RegularPolygon, Rect, Text } from 'react-konva'
import type { ApparatusDefinition } from '@renderer/core/types'
import { wavelengthToHex } from '@renderer/engines/optics/spectrum'
import {
  ConvexLens3D,
  GlassBlock3D,
  GlassPrism3D,
  LaserPointer3D
} from '@renderer/apparatus/models/optics'

/** Unified optical bench beam axis height: 3.6 cm = 36 px = 0.36 Three.js units */
const OPTICAL_AXIS_Z = 36

/* ============================================================================
 * 1. 半导体激光器 (Laser Pointer on Stand) — Aperture aligned to optical axis 3.6cm
 * ============================================================================ */

const LASER_ANCHOR = { x: 72, y: 0, z: OPTICAL_AXIS_Z } as const

export const laserPointerDef: ApparatusDefinition = {
  type: 'laser-pointer',
  name: '半导体激光器',
  category: 'optics',
  group: 'optics',
  featured: true,
  engineStatus: 'ready',
  keywords: ['jiguangqi', 'jiguangbi', 'jgq', 'jgb', 'laser', 'light', 'beam'],
  description: '带光学底座的可调波长单色激光源（380–780nm），实时接入斯涅尔定律光路追迹与全反射求解。',
  width: 120,
  height: 56,
  heightZ: 48,
  ports: [
    {
      id: 'beam-out',
      label: '出光口',
      type: 'optical',
      offsetX: LASER_ANCHOR.x,
      offsetY: LASER_ANCHOR.y,
      offsetZ: LASER_ANCHOR.z
    }
  ],
  defaultParams: { wavelengthNm: 650, beamOn: true },
  paramSchema: [
    { key: 'wavelengthNm', label: '激光波长 λ', kind: 'slider', min: 380, max: 780, step: 5, unit: 'nm' },
    { key: 'beamOn', label: '激光开关', kind: 'boolean', trueLabel: '发射', falseLabel: '关闭' }
  ],
  getReadout: (instance, simOutput) => {
    const wl = Number(instance.params.wavelengthNm ?? 650)
    const inc = simOutput?.incidenceDeg as number | undefined
    const refr = simOutput?.refractionDeg as number | undefined
    const tir = Boolean(simOutput?.totalInternalReflection)
    return [
      { label: '波长 λ', value: `${wl}`, unit: 'nm', tone: 'accent' },
      ...(inc !== undefined ? [{ label: '入射角 θ₁', value: inc.toFixed(1), unit: '°' }] : []),
      ...(refr !== undefined
        ? [{ label: '折射角 θ₂', value: refr.toFixed(1), unit: '°', tone: 'accent' as const }]
        : []),
      ...(tir ? [{ label: '全反射', value: '已触发', tone: 'warning' as const }] : [])
    ]
  },
  render3D: (props) => <LaserPointer3D {...props} />,
  renderKonva: ({ instance }) => {
    const wl = Number(instance.params.wavelengthNm ?? 650)
    const on = Boolean(instance.params.beamOn ?? true)
    const color = wavelengthToHex(wl)
    return (
      <Group>
        <Rect x={-60} y={-14} width={120} height={28} cornerRadius={6} fill="#111827" stroke="#475569" strokeWidth={1.5} />
        <Rect x={54} y={-9} width={14} height={18} cornerRadius={2} fill="#d4a634" />
        {on && <Circle x={72} y={0} radius={4.5} fill={color} shadowColor={color} shadowBlur={8} />}
      </Group>
    )
  }
}

/* ============================================================================
 * 2. 矩形玻璃砖 (Rectangular Optical Glass Block) — 10 × 5.6 × 5.2 cm
 * ============================================================================ */

export const glassBlockDef: ApparatusDefinition = {
  type: 'glass-block',
  name: '矩形玻璃砖',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['bolizhuan', 'blz', 'juxingbolizhuan', 'glass', 'block', 'refraction'],
  description: '可调长/厚/高尺寸与折射率 n（1.3–2.0）的光学矩形玻璃砖，激光入射时实时按斯涅尔定律折射与平移出射。',
  width: 100,
  height: 52,
  heightZ: 56,
  getDimensions: (instance) => ({
    width: Math.round(Math.max(4, Number(instance.params.widthCm ?? 10)) * 10),
    height: Math.round(Math.max(2, Number(instance.params.depthCm ?? 5.2)) * 10),
    heightZ: Math.round(Math.max(4.2, Number(instance.params.heightCm ?? 5.6)) * 10)
  }),
  ports: [
    { id: 'optical-center', label: '光学中心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: OPTICAL_AXIS_Z }
  ],
  defaultParams: { refractiveIndex: 1.52, widthCm: 10, depthCm: 5.2, heightCm: 5.6 },
  paramSchema: [
    { key: 'refractiveIndex', label: '折射率 n', kind: 'slider', min: 1.3, max: 2.0, step: 0.01 },
    { key: 'widthCm', label: '长度 (长)', kind: 'slider', min: 4, max: 24, step: 0.5, unit: 'cm' },
    { key: 'depthCm', label: '厚度 (宽)', kind: 'slider', min: 2, max: 14, step: 0.2, unit: 'cm' },
    { key: 'heightCm', label: '高度 (高)', kind: 'slider', min: 4.2, max: 12, step: 0.5, unit: 'cm' }
  ],
  getReadout: (instance) => [
    { label: '折射率 n', value: Number(instance.params.refractiveIndex ?? 1.52).toFixed(2), tone: 'accent' },
    {
      label: '尺寸',
      value: `${Number(instance.params.widthCm ?? 10)}×${Number(instance.params.depthCm ?? 5.2)}`,
      unit: 'cm'
    }
  ],
  render3D: (props) => <GlassBlock3D {...props} />,
  renderKonva: ({ instance }) => {
    const wPx = Math.max(4, Number(instance.params.widthCm ?? 10)) * 10
    const hPx = Math.max(2, Number(instance.params.depthCm ?? 5.2)) * 10
    return (
      <Group>
        <Rect
          x={-wPx / 2}
          y={-hPx / 2}
          width={wPx}
          height={hPx}
          cornerRadius={2}
          fill="rgba(186, 230, 253, 0.42)"
          stroke="#0284c7"
          strokeWidth={2}
        />
        <Text
          x={-wPx / 2}
          y={Math.max(-6, hPx / 2 - 16)}
          width={wPx}
          align="center"
          text={`n=${Number(instance.params.refractiveIndex ?? 1.52).toFixed(2)}`}
          fontSize={11}
          fontStyle="bold"
          fill="#0284c7"
        />
      </Group>
    )
  }
}

/* ============================================================================
 * 3. 等边三棱镜 (True Beveled Extruded Equilateral Optical Prism)
 *    Triangle vertices strictly match raytracer.ts (R = sideCm / √3, angle -π/2 + k*2π/3)
 * ============================================================================ */

export const glassPrismDef: ApparatusDefinition = {
  type: 'glass-prism',
  name: '三棱镜',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['sanlengjing', 'slj', 'prism', 'dispersion'],
  description: '可调边长与高度的倒角等边光学玻璃三棱镜，折射率可调，实时支持激光偏折与全反射。',
  width: 68,
  height: 62,
  heightZ: 74,
  getDimensions: (instance) => {
    const sideCm = Math.max(3.5, Number(instance.params.sideCm ?? 6.6))
    const heightCm = Math.max(4.2, Number(instance.params.heightCm ?? 6.0))
    return {
      width: Math.round(sideCm * 10.4),
      height: Math.round(sideCm * 9.5),
      heightZ: Math.round(heightCm * 10 + 14)
    }
  },
  ports: [
    { id: 'optical-center', label: '棱镜中心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: OPTICAL_AXIS_Z }
  ],
  defaultParams: { refractiveIndex: 1.62, sideCm: 6.6, heightCm: 6.0 },
  paramSchema: [
    { key: 'refractiveIndex', label: '折射率 n', kind: 'slider', min: 1.3, max: 2.0, step: 0.01 },
    { key: 'sideCm', label: '三棱镜边长', kind: 'slider', min: 3.5, max: 14, step: 0.2, unit: 'cm' },
    { key: 'heightCm', label: '三棱镜高度', kind: 'slider', min: 4.2, max: 12, step: 0.5, unit: 'cm' }
  ],
  getReadout: (instance) => [
    { label: '折射率 n', value: Number(instance.params.refractiveIndex ?? 1.62).toFixed(2), tone: 'accent' },
    { label: '边长', value: Number(instance.params.sideCm ?? 6.6).toFixed(1), unit: 'cm' }
  ],
  render3D: (props) => <GlassPrism3D {...props} />,
  renderKonva: ({ instance }) => {
    const rPx =
      instance.params.sideCm !== undefined
        ? (Math.max(3.5, Number(instance.params.sideCm)) / Math.sqrt(3)) * 10
        : 38
    return (
      <Group>
        <RegularPolygon
          sides={3}
          radius={rPx}
          fill="rgba(186, 230, 253, 0.45)"
          stroke="#0284c7"
          strokeWidth={2}
        />
      </Group>
    )
  }
}

/* ============================================================================
 * 4. 凸透镜座 (Convex Lens on Optical Stand) — True Biconvex Lathe Lens
 * ============================================================================ */

function getLensCenterZPx(diameterCm: number): number {
  const outerRCm = diameterCm / 2 + 0.24
  return Math.round(Math.max(OPTICAL_AXIS_Z, (outerRCm + 0.85) * 10))
}

export const convexLensDef: ApparatusDefinition = {
  type: 'convex-lens',
  name: '凸透镜',
  category: 'optics',
  group: 'optics',
  engineStatus: 'ready',
  keywords: ['tutoujing', 'ttj', 'toujing', 'lens', 'convex', 'focal'],
  description: '带立式光学座的双凸会聚透镜，焦距 f (5–30cm) 与口径 (3–14cm) 均可自由调节，实时接入薄透镜光线追迹。',
  width: 38,
  height: 54,
  heightZ: 64,
  getDimensions: (instance) => {
    const dCm = Math.max(3, Number(instance.params.diameterCm ?? 5))
    const centerZ = getLensCenterZPx(dCm)
    return {
      width: Math.round(Math.max(36, dCm * 5.2)),
      height: Math.round(dCm * 10 + 8),
      heightZ: Math.round(centerZ + (dCm / 2 + 0.24) * 10)
    }
  },
  ports: [
    { id: 'optical-axis', label: '光心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: OPTICAL_AXIS_Z }
  ],
  getPorts: (instance) => {
    const dCm = Math.max(3, Number(instance.params.diameterCm ?? 5))
    return [
      { id: 'optical-axis', label: '光心', type: 'optical', offsetX: 0, offsetY: 0, offsetZ: getLensCenterZPx(dCm) }
    ]
  },
  defaultParams: { focalLengthCm: 15, diameterCm: 5 },
  paramSchema: [
    { key: 'focalLengthCm', label: '焦距 f', kind: 'slider', min: 5, max: 30, step: 1, unit: 'cm' },
    { key: 'diameterCm', label: '透镜口径 Ø', kind: 'slider', min: 3, max: 14, step: 0.5, unit: 'cm' }
  ],
  getReadout: (instance) => [
    { label: '焦距 f', value: `${Number(instance.params.focalLengthCm ?? 15)}`, unit: 'cm', tone: 'accent' },
    { label: '口径 Ø', value: Number(instance.params.diameterCm ?? 5).toFixed(1), unit: 'cm' }
  ],
  render3D: (props) => <ConvexLens3D {...props} />,
  renderKonva: ({ instance }) => {
    const halfH = Math.max(3, Number(instance.params.diameterCm ?? 5)) * 5
    const bulge = Math.min(12, Math.max(5, halfH * 0.24))
    return (
      <Group>
        <Line
          points={[0, -halfH, bulge, 0, 0, halfH, -bulge, 0]}
          closed
          tension={0.45}
          fill="rgba(186, 230, 253, 0.55)"
          stroke="#0284c7"
          strokeWidth={2.4}
        />
        <Circle x={0} y={0} radius={4} fill="#38bdf8" />
        <Text
          x={-36}
          y={halfH + 4}
          width={72}
          align="center"
          text={`f=${Number(instance.params.focalLengthCm ?? 15)}cm`}
          fontSize={10}
          fill="#0369a1"
        />
      </Group>
    )
  }
}

export const OPTICS_APPARATUS: ApparatusDefinition[] = [
  laserPointerDef,
  glassBlockDef,
  glassPrismDef,
  convexLensDef
]
