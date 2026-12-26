import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Apparatus3DRenderProps } from '@renderer/core/types'
import { useLabStore } from '@renderer/store/useLabStore'
import {
  calcCentripetalForce,
  parsePaperTapeDotsCsv,
  stepPendulumOscillation,
  type PendulumOscState
} from '@renderer/engines/mechanics'
import {
  ChamferedBox,
  GraduatedTicks3D,
  HelicalCoil3D,
  KnurledBindingPost,
  MAT,
  RotaryKnob3D,
  RubberFeet,
  SevenSegmentDisplay3D,
  SlottedScrew,
  ToggleSwitch3D,
  usePartDrag
} from '@renderer/apparatus/models/shared/HardwareParts'

/* ============================================================================
 * Shared Precision Mechanical Sub-Components (100% Pure 3D Geometry)
 * ============================================================================ */

/** Knurled brass thumbscrew with threaded shaft, collar & radial grip flutes */
const BrassThumbscrew: React.FC<{
  position?: [number, number, number]
  rotation?: [number, number, number]
  shaftLen?: number
  headRadius?: number
  headLen?: number
  withTomBar?: boolean
}> = ({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  shaftLen = 0.14,
  headRadius = 0.062,
  headLen = 0.08,
  withTomBar = false
}) => (
  <group position={position} rotation={rotation}>
    {/* Threaded brass shaft along +Y */}
    <mesh position={[0, shaftLen / 2, 0]} castShadow>
      <cylinderGeometry args={[headRadius * 0.42, headRadius * 0.42, shaftLen, 12]} />
      <meshStandardMaterial {...MAT.brass} />
    </mesh>
    {/* Fine thread rings */}
    {[0.28, 0.52, 0.76].map((f, i) => (
      <mesh key={i} position={[0, shaftLen * f, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[headRadius * 0.44, 0.004, 6, 12]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
    ))}
    {/* Knurled head cap */}
    <mesh position={[0, shaftLen + headLen / 2, 0]} castShadow>
      <cylinderGeometry args={[headRadius * 0.94, headRadius, headLen, 18]} />
      <meshStandardMaterial {...MAT.brass} />
    </mesh>
    {/* Radial knurl ribs */}
    {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const a = (k * Math.PI) / 4
      return (
        <mesh
          key={k}
          position={[Math.cos(a) * headRadius * 0.96, shaftLen + headLen / 2, Math.sin(a) * headRadius * 0.96]}
          rotation={[0, -a, 0]}
        >
          <boxGeometry args={[0.009, headLen * 0.84, 0.009]} />
          <meshStandardMaterial color="#b48322" metalness={0.86} roughness={0.3} />
        </mesh>
      )
    })}
    {/* Optional tommy-bar cross pin for bosshead tightening */}
    {withTomBar && (
      <mesh position={[0, shaftLen + headLen * 0.55, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.013, 0.013, headRadius * 3.8, 10]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
    )}
  </group>
)

/** Lathe-turned V-grooved brass pulley sheave centered at origin, spinning around Z */
const GroovedBrassSheave: React.FC<{
  radius?: number
  thickness?: number
  position?: [number, number, number]
}> = ({ radius = 0.24, thickness = 0.095, position = [0, 0, 0] }) => {
  const geo = useMemo(() => {
    const hw = thickness / 2
    const grooveR = radius * 0.77
    const hubR = radius * 0.28
    const pts = [
      new THREE.Vector2(0.01, -hw * 1.05),
      new THREE.Vector2(hubR, -hw * 1.05),
      new THREE.Vector2(hubR, -hw * 0.62),
      new THREE.Vector2(radius * 0.74, -hw * 0.62),
      new THREE.Vector2(radius * 0.88, -hw),
      new THREE.Vector2(radius, -hw * 0.86),
      new THREE.Vector2(radius, -hw * 0.52),
      new THREE.Vector2(grooveR, -hw * 0.08),
      new THREE.Vector2(grooveR, hw * 0.08),
      new THREE.Vector2(radius, hw * 0.52),
      new THREE.Vector2(radius, hw * 0.86),
      new THREE.Vector2(radius * 0.88, hw),
      new THREE.Vector2(radius * 0.74, hw * 0.62),
      new THREE.Vector2(hubR, hw * 0.62),
      new THREE.Vector2(hubR, hw * 1.05),
      new THREE.Vector2(0.01, hw * 1.05)
    ]
    const g = new THREE.LatheGeometry(pts, 32)
    g.rotateX(Math.PI / 2)
    g.computeVertexNormals()
    return g
  }, [radius, thickness])

  useEffect(() => () => geo.dispose(), [geo])

  return (
    <group position={position}>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      {/* 4 dark radial spoke reliefs for authentic cast-brass look */}
      {[0, 1, 2, 3].map((i) => {
        const a = (i * Math.PI) / 2
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * radius * 0.5, Math.sin(a) * radius * 0.5, 0]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[radius * 0.12, radius * 0.12, thickness * 0.68, 12]} />
            <meshStandardMaterial color="#8f6818" metalness={0.82} roughness={0.34} />
          </mesh>
        )
      })}
    </group>
  )
}

/* ============================================================================
 * 1. 铁架台 (RetortStand3D)
 *    Base 20×13 cm, Mirror-Chrome Rod, Bosshead w/ Dual Brass Thumbscrews,
 *    Clamp Hook strictly aligned to clamp-hook port (x=+0.68, y=hookY, z=0)
 * ============================================================================ */

export const RetortStand3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const clampCm = Number(instance.params.clampHeightCm ?? 44)
  const rodHeightCm = Number(instance.params.rodHeight ?? 52)
  const rodH = Math.max(2.4, rodHeightCm * 0.1)
  const hookY = Math.max(1.2, Math.min(5.0, clampCm * 0.1 - 0.12))
  const clampY = hookY + 0.12

  return (
    <group>
      {/* 4 low anti-slip rubber pads flush at y = 0 */}
      <RubberFeet width={2.0} depth={1.3} radius={0.07} height={0.026} inset={0.16} />

      {/* Heavy cast-iron chamfered rectangular base (20cm × 1.8cm × 13cm) */}
      <ChamferedBox
        width={2.0}
        height={0.16}
        depth={1.3}
        bevel={0.028}
        position={[0, 0.104, 0]}
        {...MAT.castIron}
      />
      {/* Stepped cast upper deck rim & reinforcing diagonal ribs */}
      <ChamferedBox
        width={1.82}
        height={0.026}
        depth={1.12}
        bevel={0.012}
        position={[0, 0.19, 0]}
        color="#2d3748"
        metalness={0.5}
        roughness={0.58}
      />
      <mesh position={[0.14, 0.205, 0]} receiveShadow>
        <boxGeometry args={[1.38, 0.018, 0.12]} />
        <meshStandardMaterial {...MAT.castIron} />
      </mesh>
      <mesh position={[-0.68, 0.205, 0]} receiveShadow>
        <boxGeometry args={[0.12, 0.018, 0.96]} />
        <meshStandardMaterial {...MAT.castIron} />
      </mesh>

      {/* Cast reinforcing boss + machined washer + hex locknut at rod root (x = -0.68) */}
      <mesh position={[-0.68, 0.23, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.155, 0.19, 0.09, 24]} />
        <meshStandardMaterial {...MAT.castIron} />
      </mesh>
      <mesh position={[-0.68, 0.285, 0]} castShadow>
        <cylinderGeometry args={[0.115, 0.115, 0.02, 20]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>
      <mesh position={[-0.68, 0.328, 0]} castShadow>
        <cylinderGeometry args={[0.095, 0.095, 0.068, 6]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Tall mirror-chrome vertical rod (x = -0.68) */}
      <mesh position={[-0.68, 0.22 + rodH / 2, 0]} castShadow>
        <cylinderGeometry args={[0.052, 0.052, rodH, 24]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      {/* Top chamfered ferrule & black safety cap */}
      <mesh position={[-0.68, 0.22 + rodH + 0.018, 0]} castShadow>
        <cylinderGeometry args={[0.056, 0.052, 0.036, 18]} />
        <meshStandardMaterial {...MAT.bakelite} />
      </mesh>
      <mesh position={[-0.68, 0.22 + rodH + 0.036, 0]}>
        <sphereGeometry args={[0.056, 16, 12]} />
        <meshStandardMaterial {...MAT.bakelite} />
      </mesh>

      {/* Die-cast cross-bosshead block sliding to y = clampY */}
      <group position={[-0.68, clampY, 0]}>
        {/* Main cast bosshead housing */}
        <ChamferedBox
          width={0.28}
          height={0.27}
          depth={0.26}
          bevel={0.02}
          color="#1e293b"
          metalness={0.58}
          roughness={0.44}
        />
        {/* Vertical V-channel collar flanges */}
        <mesh position={[0, 0.15, 0]} castShadow>
          <cylinderGeometry args={[0.088, 0.095, 0.05, 16]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        <mesh position={[0, -0.15, 0]} castShadow>
          <cylinderGeometry args={[0.095, 0.088, 0.05, 16]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {/* Horizontal bore sleeve */}
        <mesh position={[0.145, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.068, 0.072, 0.08, 16]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {/* Knurled brass thumbscrew 1: locks vertical rod (-X side) */}
        <BrassThumbscrew
          position={[-0.12, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
          shaftLen={0.11}
          headRadius={0.056}
          headLen={0.075}
          withTomBar
        />
        {/* Knurled brass thumbscrew 2: locks horizontal arm (+Z side) */}
        <BrassThumbscrew
          position={[0.04, 0, 0.11]}
          rotation={[Math.PI / 2, 0, 0]}
          shaftLen={0.1}
          headRadius={0.052}
          headLen={0.07}
        />

        {/* Horizontal mirror-steel support arm extending from x=-0.18 to x=+1.36 (local x=+0.68) */}
        <mesh position={[0.63, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.036, 0.036, 1.48, 18]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        {/* End reinforcement ferrule collar at arm tip */}
        <mesh position={[1.34, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.052, 0.052, 0.06, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Bent downward steel shank & J-hook aligned to clamp-hook port at (1.36, -0.12, 0) */}
        <mesh position={[1.36, -0.024, 0]} castShadow>
          <cylinderGeometry args={[0.02, 0.02, 0.048, 12]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[1.36, -0.092, 0]} rotation={[0, 0, Math.PI * 0.5]} castShadow>
          <torusGeometry args={[0.046, 0.016, 12, 24, Math.PI * 1.42]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        {/* Rounded safety tip seamlessly capping open hook end */}
        <mesh position={[1.405, -0.103, 0]}>
          <sphereGeometry args={[0.017, 10, 10]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 2. 标准钩码 (HookedWeight3D)
 *    CNC-turned stepped slotted weight with real recessed radial slot,
 *    chamfered rims, engraved band grooves & top/bottom brass hooks
 * ============================================================================ */

const WEIGHT_DIMS: Record<string, { r: number; bodyH: number; totalH: number; bands: number }> = {
  '50': { r: 0.14, bodyH: 0.30, totalH: 0.52, bands: 1 },
  '100': { r: 0.165, bodyH: 0.36, totalH: 0.58, bands: 2 },
  '200': { r: 0.19, bodyH: 0.42, totalH: 0.64, bands: 3 },
  '500': { r: 0.22, bodyH: 0.50, totalH: 0.72, bands: 4 }
}

const WEIGHT_MATS: Record<string, { color: string; metalness: number; roughness: number }> = {
  chrome: { color: '#dde5ee', metalness: 0.94, roughness: 0.14 },
  brass: { color: '#d4a23a', metalness: 0.88, roughness: 0.22 },
  iron: { color: '#334155', metalness: 0.56, roughness: 0.52 }
}

export const HookedWeight3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const massKey = String(instance.params.massGrams ?? '50')
  const finishKey = String(instance.params.finish ?? 'chrome')
  const dims = WEIGHT_DIMS[massKey] ?? WEIGHT_DIMS['50']
  const mat = WEIGHT_MATS[finishKey] ?? WEIGHT_MATS.chrome

  // CNC-turned slotted cylindrical body with real recessed radial slot (+Z side)
  const slottedBodyGeo = useMemo(() => {
    const bevel = 0.012
    const R = dims.r - bevel
    const sw = R * 0.15
    const br = R * 0.26
    const aOuter = Math.asin(sw / R)
    const aInner = Math.asin(sw / br)

    const shape = new THREE.Shape()
    shape.moveTo(sw, Math.sqrt(R * R - sw * sw))
    shape.lineTo(sw, Math.sqrt(br * br - sw * sw))
    shape.absarc(0, 0, br, Math.PI / 2 - aInner, -Math.PI * 1.5 + aInner, true)
    shape.lineTo(-sw, Math.sqrt(R * R - sw * sw))
    shape.absarc(0, 0, R, Math.PI / 2 + aOuter, Math.PI * 2.5 - aOuter, false)
    shape.closePath()

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.08, dims.bodyH - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 26
    })
    g.rotateX(Math.PI / 2)
    g.center()
    g.computeVertexNormals()
    return g
  }, [dims.r, dims.bodyH])

  useEffect(() => () => slottedBodyGeo.dispose(), [slottedBodyGeo])

  const bodyCenterY = 0.1 + dims.bodyH / 2
  const topShoulderY = 0.1 + dims.bodyH
  const topHookCenterY = dims.totalH - 0.036

  // Engraved concentric band grooves indicating mass tier (1..4 bands)
  const bandOffsets = useMemo(() => {
    const out: number[] = []
    const step = 0.044
    const start = -((dims.bands - 1) * step) / 2
    for (let i = 0; i < dims.bands; i++) out.push(start + i * step)
    return out
  }, [dims.bands])

  return (
    <group>
      {/* Bottom brass connecting eye centered near hook-bottom port (y = 0.04) */}
      <mesh position={[0, 0.048, 0]} castShadow>
        <torusGeometry args={[0.04, 0.012, 10, 20]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      {/* Central machined brass core stem visible through the radial slot */}
      <mesh position={[0, bodyCenterY, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.022, dims.bodyH + 0.08, 14]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Bottom chamfered rim flange */}
      <mesh position={[0, 0.112, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[dims.r * 1.02, dims.r * 0.96, 0.024, 28]} />
        <meshStandardMaterial {...mat} />
      </mesh>

      {/* Main CNC-turned slotted weight body */}
      <mesh geometry={slottedBodyGeo} position={[0, bodyCenterY, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...mat} />
      </mesh>

      {/* Engraved circumferential machined band grooves (open around slot) */}
      {bandOffsets.map((dy, i) => (
        <mesh
          key={i}
          position={[0, bodyCenterY + dy, 0]}
          rotation={[Math.PI / 2, 0, Math.PI * 0.5 + 0.22]}
        >
          <torusGeometry args={[dims.r - 0.002, 0.0055, 8, 28, Math.PI * 2 - 0.44]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.5} />
        </mesh>
      ))}

      {/* Stepped top chamfer collar & machined brass neck nut */}
      <mesh position={[0, topShoulderY + 0.014, 0]} castShadow>
        <cylinderGeometry args={[dims.r * 0.5, dims.r * 0.88, 0.028, 24]} />
        <meshStandardMaterial {...mat} />
      </mesh>
      <mesh position={[0, topShoulderY + 0.04, 0]} castShadow>
        <cylinderGeometry args={[0.042, 0.052, 0.028, 16]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Top brass lifting hook / eye aligned to hook-top port (y = dims.totalH) */}
      <mesh position={[0, topHookCenterY, 0]} rotation={[0, 0, -Math.PI * 0.12]} castShadow>
        <torusGeometry args={[0.042, 0.013, 10, 22, Math.PI * 1.72]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0.036, topHookCenterY - 0.024, 0]}>
        <sphereGeometry args={[0.014, 10, 10]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
    </group>
  )
}

/* ============================================================================
 * 3. 轻质弹簧 (CoilSpring3D)
 *    Dynamic steel HelicalCoil3D stretching with simOutput?.totalLengthPx / stretchPx,
 *    with dead end-coils, index pointer & formed upper/lower wire hooks
 * ============================================================================ */

export const CoilSpring3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const restCm = Number(instance.params.lengthCm ?? instance.params.naturalLength ?? 12)
  const stretchPx = Number(simOutput?.stretchPx ?? 0)
  const totalLenPx =
    typeof simOutput?.totalLengthPx === 'number' && Number.isFinite(simOutput.totalLengthPx)
      ? simOutput.totalLengthPx
      : restCm * 10 + stretchPx
  const totalLenU = Math.max(0.55, totalLenPx * 0.01)

  const k = Number(instance.params.stiffness ?? 20)
  const wireRadius = Math.max(0.012, Math.min(0.02, 0.0115 + (k / 100) * 0.008))
  const coilRadius = 0.092
  const stemBottom = 0.14
  const stemTop = 0.14
  const coilLen = Math.max(0.24, totalLenU - stemBottom - stemTop)
  const coilCenterY = stemBottom + coilLen / 2

  return (
    <group>
      {/* Formed bottom open J-hook aligned cleanly to hook-bottom port (y = 0.04) */}
      <mesh position={[0, 0.056, 0]} rotation={[0, 0, Math.PI * 0.85]} castShadow>
        <torusGeometry args={[0.042, wireRadius * 0.92, 10, 22, Math.PI * 1.55]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      <mesh position={[0, 0.115, 0]} castShadow>
        <cylinderGeometry args={[wireRadius * 0.9, wireRadius * 0.9, 0.06, 10]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>

      {/* Bottom close-wound dead coil + tang bridge + crimson lab reading pointer */}
      <mesh position={[0, stemBottom, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[coilRadius, wireRadius, 8, 24]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>
      <mesh position={[coilRadius * 0.5, stemBottom, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[wireRadius * 0.85, wireRadius * 0.85, coilRadius, 8]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>
      {/* Precision triangular red reading pointer near lower hook */}
      <mesh position={[0.13, stemBottom - 0.01, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.022, 0.095, 4]} />
        <meshStandardMaterial color="#dc2626" metalness={0.35} roughness={0.32} />
      </mesh>

      {/* Dynamic helical steel spring coil */}
      <HelicalCoil3D
        turns={14}
        radius={coilRadius}
        length={coilLen}
        wireRadius={wireRadius}
        axis="y"
        position={[0, coilCenterY, 0]}
        color="#dbe3ee"
        metalness={0.94}
        roughness={0.16}
        tubularSegments={210}
        radialSegments={8}
      />

      {/* Top close-wound dead coil + tang bridge */}
      <mesh position={[0, totalLenU - stemTop, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[coilRadius, wireRadius, 8, 24]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>
      <mesh position={[coilRadius * 0.5, totalLenU - stemTop, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[wireRadius * 0.85, wireRadius * 0.85, coilRadius, 8]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>

      {/* Top vertical shank & closed suspension ring aligned to hook-top port (y = totalLenU) */}
      <mesh position={[0, totalLenU - stemTop + 0.036, 0]} castShadow>
        <cylinderGeometry args={[wireRadius * 0.92, wireRadius * 0.92, 0.072, 10]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      <mesh position={[0, totalLenU - 0.042, 0]} castShadow>
        <torusGeometry args={[0.046, wireRadius * 0.95, 10, 22]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
    </group>
  )
}

/* ============================================================================
 * 4. 弹簧测力计 (SpringScale3D)
 *    Clear cylindrical acrylic outer tube revealing internal steel HelicalCoil3D,
 *    anodized top cap + knurled brass zero-adjust screw, internal GraduatedTicks3D
 *    strip + sliding red indicator disk, steel pull rod & bottom S-hook
 * ============================================================================ */

export const SpringScale3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const maxForce = Math.max(0.5, Number(instance.params.maxForce ?? 5))
  const tension = Math.max(0, Math.min(maxForce, Number(simOutput?.tensionN ?? 0)))
  const stretchPxRaw = simOutput?.stretchPx
  const travelU =
    typeof stretchPxRaw === 'number' && Number.isFinite(stretchPxRaw)
      ? Math.max(0, Math.min(0.75, stretchPxRaw * 0.01))
      : (tension / maxForce) * 0.65

  // Range-coded anodized top cap color (2.5N emerald, 5N cobalt, 10N crimson)
  const capColor = maxForce <= 2.6 ? '#059669' : maxForce >= 9.5 ? '#dc2626' : '#2563eb'

  // Inside barrel group (offset by y = 0.24 + travelU):
  // Zero mark at by = 1.12, full-scale mark at by = 0.47 (span = 0.65u)
  // Indicator disk sits at by = 1.12 - travelU => apparatus-local y = 1.36 (constant rod length!)
  const springTopBy = 1.33
  const diskBy = 1.12 - travelU
  const internalSpringLen = Math.max(0.18, springTopBy - diskBy)
  const internalSpringCenterBy = diskBy + internalSpringLen / 2

  const flatOnBoard = Boolean(simOutput?.flatOnBoard)
  const pullYawWorldRad =
    typeof simOutput?.pullYawWorldRad === 'number' && Number.isFinite(simOutput.pullYawWorldRad)
      ? simOutput.pullYawWorldRad
      : 0
  // Cancel parent instance yaw so the flat scale's S-hook points strictly toward node O along pullYawWorldRad
  const flatYawLocalRad = pullYawWorldRad + (instance.rotation * Math.PI) / 180

  const content = (
    <>
      {/* Bottom stainless S-hook centered at hook-bottom port (y = 0.04) */}
      <mesh position={[0, 0.052, 0]} rotation={[0, 0, Math.PI * 0.85]} castShadow>
        <torusGeometry args={[0.042, 0.012, 10, 22, Math.PI * 1.5]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      <mesh position={[0.036, 0.035, 0]}>
        <sphereGeometry args={[0.013, 10, 10]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>

      {/* Rigid lower stainless pull-rod connecting bottom S-hook (0.08) to sliding red disk (1.36) */}
      <mesh position={[0, 0.72, 0]} castShadow>
        <cylinderGeometry args={[0.015, 0.015, 1.28, 12]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      {/* Lower shock-absorber rubber bumper bead above S-hook */}
      <mesh position={[0, 0.125, 0]}>
        <cylinderGeometry args={[0.034, 0.034, 0.026, 14]} />
        <meshStandardMaterial {...MAT.rubber} />
      </mesh>

      {/* Main transparent tubular dynamometer assembly (shifts +travelU in local coords so top stays fixed when hanging) */}
      <group position={[0, 0.24 + travelU, 0]}>
        {/* Anodized lower ferrule end-cap with center guide bushing */}
        <mesh position={[0, 0.025, 0]} castShadow>
          <cylinderGeometry args={[0.136, 0.13, 0.06, 24]} />
          <meshStandardMaterial color={capColor} metalness={0.55} roughness={0.3} />
        </mesh>
        <mesh position={[0, -0.015, 0]}>
          <cylinderGeometry args={[0.042, 0.048, 0.028, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>

        {/* Internal anodized aluminum graduated backing strip (sits behind spring inside clear tube) */}
        <mesh position={[0, 0.78, -0.055]}>
          <boxGeometry args={[0.175, 0.86, 0.014]} />
          <meshStandardMaterial color="#f1f5f9" metalness={0.35} roughness={0.42} />
        </mesh>
        {/* Range accent header band on internal aluminum strip */}
        <mesh position={[0, 1.18, -0.045]}>
          <boxGeometry args={[0.165, 0.05, 0.008]} />
          <meshStandardMaterial color={capColor} metalness={0.3} roughness={0.4} />
        </mesh>
        {/* Precision physical 3D graduated ticks (0 to maxForce over 0.65u span) */}
        <GraduatedTicks3D
          length={0.65}
          count={25}
          majorEvery={5}
          midEvery={0}
          tickLength={0.075}
          tickWidth={0.007}
          tickThickness={0.006}
          axis="y"
          spreadAxis="x"
          color="#1e293b"
          majorColor="#dc2626"
          position={[-0.01, 0.795, -0.044]}
        />

        {/* Real internal steel helical spring extending dynamically with tension */}
        <HelicalCoil3D
          turns={15}
          radius={0.058}
          length={internalSpringLen}
          wireRadius={0.0095}
          axis="y"
          position={[0, internalSpringCenterBy, 0.012]}
          color="#e2e8f0"
          metalness={0.94}
          roughness={0.14}
          tubularSegments={180}
          radialSegments={6}
        />

        {/* Sliding crimson anodized aluminum indicator disk + front pointer edge */}
        <group position={[0, diskBy, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.106, 0.106, 0.026, 22]} />
            <meshStandardMaterial color="#dc2626" metalness={0.32} roughness={0.28} />
          </mesh>
          {/* Bright brass center lock collar */}
          <mesh position={[0, 0.018, 0]}>
            <cylinderGeometry args={[0.032, 0.032, 0.018, 14]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Crisp pointer wedge hugging the graduated strip */}
          <mesh position={[0.045, 0, -0.032]}>
            <boxGeometry args={[0.095, 0.012, 0.025]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.2} />
          </mesh>
        </group>

        {/* Clear cylindrical acrylic outer tube revealing internal mechanism */}
        <mesh position={[0, 0.71, 0]}>
          <cylinderGeometry args={[0.132, 0.132, 1.32, 28, 1, true]} />
          <meshPhysicalMaterial
            {...MAT.clearAcrylic}
            opacity={0.22}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* Subtle twin longitudinal refraction specular strips on acrylic tube */}
        <mesh position={[-0.128, 0.71, 0.028]}>
          <boxGeometry args={[0.008, 1.28, 0.008]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.32} depthWrite={false} />
        </mesh>

        {/* Anodized top cap */}
        <mesh position={[0, 1.385, 0]} castShadow>
          <cylinderGeometry args={[0.136, 0.136, 0.09, 24]} />
          <meshStandardMaterial color={capColor} metalness={0.55} roughness={0.3} />
        </mesh>
        {/* Knurled brass zero-adjust thumbscrew collar */}
        <mesh position={[0, 1.455, 0]} castShadow>
          <cylinderGeometry args={[0.072, 0.076, 0.056, 18]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((k) => {
          const a = (k * Math.PI) / 3
          return (
            <mesh key={k} position={[Math.cos(a) * 0.073, 1.455, Math.sin(a) * 0.073]} rotation={[0, -a, 0]}>
              <boxGeometry args={[0.01, 0.048, 0.01]} />
              <meshStandardMaterial color="#a16207" metalness={0.85} roughness={0.3} />
            </mesh>
          )
        })}
        {/* Top suspension stem & chrome ring aligned to hook-top port (y = 1.80 + travelU) */}
        <mesh position={[0, 1.495, 0]}>
          <cylinderGeometry args={[0.022, 0.022, 0.04, 12]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 1.525, 0]} castShadow>
          <torusGeometry args={[0.052, 0.015, 12, 24]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      </group>
    </>
  )

  if (flatOnBoard) {
    return (
      <group rotation={[0, flatYawLocalRad, 0]}>
        {/* Slim dark magnetic base cradle seating barrel cleanly flush on the board at paper-top height (y = 0.215) */}
        <mesh position={[0, 0.042, -0.14 - travelU * 0.5]} castShadow receiveShadow>
          <boxGeometry args={[0.24, 0.084, 1.24]} />
          <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.55} />
        </mesh>
        <group position={[0, 0.215, 0]}>
          <group rotation={[-Math.PI / 2, 0, 0]}>
            <group position={[0, -0.85, 0]}>{content}</group>
          </group>
        </group>
      </group>
    )
  }

  return <group>{content}</group>
}

/* ============================================================================
 * 5. 斜面长木板 (InclinedTrack3D)
 *    Hinged hardwood/aluminum ramp tilting with angleDeg, raised twin side guide rails,
 *    adjustable support block, rubber end bumpers & top/end mini pulley bracket
 * ============================================================================ */

export const InclinedTrack3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const angleDeg = Number(instance.params.angleDeg ?? 10)
  const rad = (angleDeg * Math.PI) / 180
  const lenCm = Math.max(40, Math.min(100, Number(instance.params.lengthCm ?? 60)))
  const baseH = Math.max(0, Math.min(3.4, Number(instance.params.baseHeightCm ?? 0) * 0.1))
  const pulleyAngleRad = Number(simOutput?.pulleyAngleRad ?? 0)
  const len = lenCm * 0.1
  const halfLen = len / 2
  const supportX = -halfLen + 0.55
  const supportDist = halfLen - supportX
  const supportH = Math.sin(rad) * supportDist
  const totalSupportH = baseH + supportH
  const screwOffsets = [-len + 0.4, -len * 0.68, -len * 0.36, -0.6]

  return (
    <group>
      {/* Heavy hinged steel base shoe at right pivot (x = +halfLen) grounded at y = 0 */}
      <ChamferedBox
        width={0.44}
        height={0.055}
        depth={1.26}
        bevel={0.01}
        position={[halfLen, 0.028, 0]}
        {...MAT.castIron}
      />
      {/* Elevated twin riser columns at right pivot when baseHeightCm > 0 (clears hanging pulley weight!) */}
      {baseH > 0.02 && (
        <group position={[halfLen, 0, 0]}>
          {[-0.44, 0.44].map((rz, i) => (
            <mesh key={i} position={[0, 0.055 + baseH / 2, rz]} castShadow receiveShadow>
              <cylinderGeometry args={[0.048, 0.054, baseH, 16]} />
              <meshStandardMaterial {...MAT.darkSteel} />
            </mesh>
          ))}
          <mesh position={[0, 0.055 + baseH * 0.48, 0]} castShadow>
            <boxGeometry args={[0.08, 0.06, 0.92]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>
          <ChamferedBox
            width={0.34}
            height={0.042}
            depth={1.14}
            bevel={0.008}
            position={[0, baseH + 0.036, 0]}
            {...MAT.darkSteel}
          />
        </group>
      )}
      {/* Hinge clevis knuckles & brass axle pin */}
      {[-0.48, 0.48].map((hz, i) => (
        <mesh key={i} position={[halfLen, baseH + 0.075, hz]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.048, 0.14, 16]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
      ))}
      <mesh position={[halfLen, baseH + 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 1.24, 12]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Adjustable telescoping metal support stand under elevated left end */}
      {totalSupportH > 0.06 && (
        <group position={[supportX, 0, 0]}>
          {/* Cast-iron foot base */}
          <ChamferedBox
            width={0.42}
            height={0.06}
            depth={1.16}
            bevel={0.012}
            position={[0, 0.03, 0]}
            {...MAT.castIron}
          />
          {/* Twin telescoping chrome lift columns */}
          {[-0.36, 0.36].map((sz, i) => (
            <group key={i} position={[0, 0, sz]}>
              <mesh position={[0, Math.max(0.06, totalSupportH * 0.48), 0]} castShadow>
                <cylinderGeometry args={[0.044, 0.048, Math.max(0.08, totalSupportH * 0.94), 16]} />
                <meshStandardMaterial {...MAT.chrome} />
              </mesh>
              <mesh position={[0, Math.min(totalSupportH * 0.55, 0.42 + baseH * 0.45), 0]} castShadow>
                <cylinderGeometry args={[0.064, 0.064, 0.09, 16]} />
                <meshStandardMaterial {...MAT.darkSteel} />
              </mesh>
            </group>
          ))}
          {/* Brass height-lock thumbscrew on front column */}
          <BrassThumbscrew
            position={[0, Math.min(totalSupportH * 0.55, 0.42 + baseH * 0.45), 0.41]}
            rotation={[Math.PI / 2, 0, 0]}
            shaftLen={0.06}
            headRadius={0.04}
            headLen={0.055}
          />
          {/* Rubber-padded cross cradle supporting underside of ramp */}
          <mesh position={[0, Math.max(0.08, totalSupportH - 0.02), 0]} rotation={[0, 0, -rad]} castShadow>
            <boxGeometry args={[0.24, 0.05, 1.12]} />
            <meshStandardMaterial {...MAT.rubber} />
          </mesh>
        </group>
      )}

      {/* Hinged hardwood & brushed-aluminum ramp pivoting at right end (x = +halfLen, y = baseH + 0.08) */}
      <group position={[halfLen, baseH + 0.08, 0]} rotation={[0, 0, -rad]}>
        {/* Main varnished hardwood plank */}
        <ChamferedBox
          width={len}
          height={0.15}
          depth={1.18}
          bevel={0.016}
          position={[-halfLen, 0, 0]}
          color="#c49460"
          metalness={0.05}
          roughness={0.52}
        />
        {/* Central low-friction anodized aluminum running strip */}
        <mesh position={[-halfLen, 0.078, 0]} receiveShadow>
          <boxGeometry args={[len - 0.16, 0.01, 0.86]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>

        {/* Twin raised anodized aluminum side guide rails + mounting screws */}
        {[-0.555, 0.555].map((rz, idx) => (
          <group key={idx}>
            <mesh position={[-halfLen, 0.105, rz]} castShadow receiveShadow>
              <boxGeometry args={[len - 0.04, 0.072, 0.065]} />
              <meshStandardMaterial {...MAT.brushedAlum} />
            </mesh>
            {screwOffsets.map((sx, si) => (
              <SlottedScrew key={si} position={[sx, 0.144, rz]} radius={0.016} />
            ))}
          </group>
        ))}

        {/* Physical centimeter graduation bar along front rail */}
        <GraduatedTicks3D
          length={len - 0.6}
          count={Math.max(20, Math.round(lenCm - 6))}
          majorEvery={10}
          midEvery={5}
          tickLength={0.045}
          tickWidth={0.007}
          tickThickness={0.006}
          axis="x"
          spreadAxis="y"
          color="#1e293b"
          majorColor="#dc2626"
          position={[-halfLen, 0.085, 0.59]}
        />

        {/* Upper-end rubber stop bumper */}
        <mesh position={[-(len - 0.07), 0.115, 0]} castShadow>
          <boxGeometry args={[0.09, 0.09, 1.04]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
        {/* Lower-end split rubber bumper (with central string clearance slot) */}
        {[-0.32, 0.32].map((bz, i) => (
          <mesh key={i} position={[-0.08, 0.115, bz]} castShadow>
            <boxGeometry args={[0.09, 0.085, 0.4]} />
            <meshStandardMaterial {...MAT.rubber} />
          </mesh>
        ))}

        {/* End mini pulley bracket aligned to pulley-end port at local (+0.14, +0.08, 0) */}
        <group position={[0.14, 0.08, 0]}>
          {/* Twin steel mounting fork arms bolted to ramp tip */}
          {[-0.065, 0.065].map((fz, i) => (
            <mesh key={i} position={[-0.1, -0.02, fz]} castShadow>
              <boxGeometry args={[0.28, 0.085, 0.022]} />
              <meshStandardMaterial {...MAT.darkSteel} />
            </mesh>
          ))}
          {/* Stainless pulley axle + retaining nuts */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.02, 0.02, 0.175, 12]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          {/* Grooved brass mini pulley wheel (spins synchronously with taut drive string!) */}
          <group rotation={[0, 0, pulleyAngleRad]}>
            <GroovedBrassSheave radius={0.145} thickness={0.068} />
          </group>
        </group>
      </group>
    </group>
  )
}

/* ============================================================================
 * 6. 实验小车 (LabCart3D)
 *    Machined aluminum flatbed chassis with recessed weight tray, 4 spoked wheels
 *    with rubber tires & steel axles, front brass spring bumper & rear tow eyelet
 * ============================================================================ */

export const LabCart3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const massKg = Number(instance.params.massKg ?? 0.25)
  const wheelAngle = Number(simOutput?.wheelAngleRad ?? 0)
  const isTrackMounted = simOutput?.mountedOnType === 'inclined-track'
  const loadedWeightCount = Number(simOutput?.loadedWeightCount ?? 0)
  // Hide decorative internal ballast bars when real physical hooked-weights are placed inside the tray!
  const ballastCount = loadedWeightCount > 0 ? 0 : Math.max(0, Math.min(4, Math.round((massKg - 0.2) / 0.35)))

  return (
    <group>
      {/* Full-width stainless steel axles & underside bearing blocks */}
      {[-0.42, 0.42].map((ax, i) => (
        <group key={i} position={[ax, 0.11, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.018, 0.018, 0.72, 12]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          {[-0.24, 0.24].map((bz, bi) => (
            <mesh key={bi} position={[0, 0.035, bz]} castShadow>
              <boxGeometry args={[0.11, 0.09, 0.055]} />
              <meshStandardMaterial {...MAT.darkSteel} />
            </mesh>
          ))}
        </group>
      ))}

      {/* 4 realistic spoked wheels with rubber tires & brass hubs */}
      {[
        [-0.42, 0.11, 0.34],
        [0.42, 0.11, 0.34],
        [-0.42, 0.11, -0.34],
        [0.42, 0.11, -0.34]
      ].map(([wx, wy, wz], idx) => (
        <group key={idx} position={[wx, wy, wz]} rotation={[0, 0, wheelAngle]}>
          {/* Outer vulcanized rubber tire */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.11, 0.11, 0.052, 24]} />
            <meshStandardMaterial {...MAT.rubber} />
          </mesh>
          <mesh>
            <torusGeometry args={[0.096, 0.018, 8, 22]} />
            <meshStandardMaterial {...MAT.rubber} />
          </mesh>
          {/* Anodized aluminum wheel rim */}
          <mesh>
            <torusGeometry args={[0.076, 0.011, 8, 20]} />
            <meshStandardMaterial {...MAT.brushedAlum} />
          </mesh>
          {/* 6 radial machined spokes */}
          {[0, 1, 2].map((s) => (
            <mesh key={s} rotation={[0, 0, (s * Math.PI) / 3]}>
              <boxGeometry args={[0.145, 0.014, 0.022]} />
              <meshStandardMaterial {...MAT.steel} />
            </mesh>
          ))}
          {/* Center brass bearing hub cap */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.028, 0.028, 0.06, 14]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        </group>
      ))}

      {/* Machined anodized aluminum flatbed lower deck */}
      <ChamferedBox
        width={1.26}
        height={0.15}
        depth={0.62}
        bevel={0.018}
        position={[0, 0.23, 0]}
        color="#1d4ed8"
        metalness={0.55}
        roughness={0.28}
      />

      {/* Recessed weight tray perimeter walls (4 raised brushed-aluminum lips) */}
      <mesh position={[0, 0.34, 0.275]} castShadow receiveShadow>
        <boxGeometry args={[1.22, 0.075, 0.055]} />
        <meshStandardMaterial {...MAT.brushedAlum} />
      </mesh>
      <mesh position={[0, 0.34, -0.275]} castShadow receiveShadow>
        <boxGeometry args={[1.22, 0.075, 0.055]} />
        <meshStandardMaterial {...MAT.brushedAlum} />
      </mesh>
      <mesh position={[0.58, 0.34, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.065, 0.075, 0.5]} />
        <meshStandardMaterial {...MAT.brushedAlum} />
      </mesh>
      <mesh position={[-0.58, 0.34, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.065, 0.075, 0.5]} />
        <meshStandardMaterial {...MAT.brushedAlum} />
      </mesh>
      {/* Non-slip rubber mat floor inside recessed tray */}
      <mesh position={[0, 0.308, 0]} receiveShadow>
        <boxGeometry args={[1.08, 0.012, 0.48]} />
        <meshStandardMaterial {...MAT.rubber} />
      </mesh>
      {/* Corner tray screws */}
      {[
        [-0.56, 0.275],
        [0.56, 0.275],
        [-0.56, -0.275],
        [0.56, -0.275]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.382, sz]} radius={0.016} />
      ))}

      {/* Modular steel/brass ballast blocks reflecting configured massKg */}
      {Array.from({ length: ballastCount }).map((_, bi) => (
        <ChamferedBox
          key={bi}
          width={0.22}
          height={0.095}
          depth={0.42}
          bevel={0.01}
          position={[-0.38 + bi * 0.255, 0.362, 0]}
          {...(bi % 2 === 0 ? MAT.steel : MAT.brass)}
        />
      ))}

      {/* Front brass spring-bumper plunger & tow hook eyelet aligned to tow-front (x=+0.69, y=0.26) */}
      <group position={[0.63, 0.26, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.042, 0.046, 0.06, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <HelicalCoil3D
          turns={5}
          radius={0.032}
          length={0.075}
          wireRadius={0.006}
          axis="x"
          position={[0.04, 0, 0]}
          color="#cbd5e1"
          metalness={0.92}
          roughness={0.2}
          tubularSegments={64}
        />
        {/* Brass impact bumper cap & integrated tow eyelet at x = +0.69 */}
        <mesh position={[0.06, 0, 0]} castShadow>
          <torusGeometry args={[0.038, 0.011, 10, 18]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>

      {/* Rear tow eyelet & ticker-tape clamp screw aligned to tow-rear (x=-0.66, y=0.26) */}
      <group position={[-0.64, 0.26, 0]}>
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[0.055, 0.08, 0.14]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        <mesh position={[-0.02, 0, 0]} castShadow>
          <torusGeometry args={[0.035, 0.01, 10, 18]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <BrassThumbscrew
          position={[0, 0.04, 0]}
          shaftLen={0.04}
          headRadius={0.028}
          headLen={0.036}
        />
      </group>

      {/* Top optical light-blocking flag fin (for photogate triggering on inclined track) */}
      {isTrackMounted && (
        <group position={[0.18, 0.44, 0]}>
          <mesh position={[0, 0.04, 0]} castShadow>
            <boxGeometry args={[0.12, 0.14, 0.018]} />
            <meshStandardMaterial {...MAT.bakelite} />
          </mesh>
          <mesh position={[0, -0.04, 0]}>
            <boxGeometry args={[0.16, 0.03, 0.06]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        </group>
      )}
    </group>
  )
}

/* ============================================================================
 * 7. 气垫导轨 (AirTrack3D)
 *    Extruded hollow 90° triangular brushed-aluminum air rail with instanced
 *    twin rows of air-jet nozzle holes, 3-point brass-screw leveling feet,
 *    GraduatedTicks3D cm rail, elastic-band bumpers & blower intake port
 * ============================================================================ */

const AIR_TRACK_LEN = 10.0
const AIR_RAIL_BASE_Y = 0.34

export const AirTrack3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const airPumpOn = Boolean(instance.params.airPumpOn ?? true)
  const rad = (Number(instance.params.tiltDeg ?? 0) * Math.PI) / 180

  // Extruded hollow 90-degree triangular aluminum track profile along X (-5..+5)
  const railGeo = useMemo(() => {
    const halfW = 0.32
    const apexH = 0.305
    const shape = new THREE.Shape()
    shape.moveTo(-halfW, 0)
    shape.lineTo(halfW, 0)
    shape.lineTo(0.018, apexH)
    shape.lineTo(-0.018, apexH)
    shape.closePath()

    // Inner hollow plenum cavity
    const hole = new THREE.Path()
    hole.moveTo(-0.22, 0.042)
    hole.lineTo(0, 0.24)
    hole.lineTo(0.22, 0.042)
    hole.closePath()
    shape.holes.push(hole)

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: AIR_TRACK_LEN,
      bevelEnabled: false
    })
    g.translate(0, 0, -AIR_TRACK_LEN / 2)
    g.rotateY(Math.PI / 2)
    g.computeVertexNormals()
    return g
  }, [])

  // Instanced air-jet nozzle ports (4 rows × 36 holes = 144 crisp air jets)
  const nozzleGeo = useMemo(() => new THREE.CylinderGeometry(0.011, 0.011, 0.008, 8), [])
  const nozzleRef = useRef<THREE.InstancedMesh>(null)
  const nozzleCount = 36 * 4

  useEffect(() => {
    const mesh = nozzleRef.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    let idx = 0
    const rows: { y: number; z: number; rx: number }[] = [
      { y: AIR_RAIL_BASE_Y + 0.105, z: 0.214, rx: Math.PI / 4 },
      { y: AIR_RAIL_BASE_Y + 0.205, z: 0.114, rx: Math.PI / 4 },
      { y: AIR_RAIL_BASE_Y + 0.105, z: -0.214, rx: -Math.PI / 4 },
      { y: AIR_RAIL_BASE_Y + 0.205, z: -0.114, rx: -Math.PI / 4 }
    ]
    for (const row of rows) {
      for (let i = 0; i < 36; i++) {
        const x = -4.55 + (i / 35) * 9.1
        dummy.position.set(x, row.y, row.z)
        dummy.rotation.set(row.rx, 0, 0)
        dummy.updateMatrix()
        mesh.setMatrixAt(idx++, dummy.matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [])

  useEffect(
    () => () => {
      railGeo.dispose()
      nozzleGeo.dispose()
    },
    [railGeo, nozzleGeo]
  )

  const airJetsRef = useRef<(THREE.Mesh | null)[]>([])
  useFrame(({ clock }) => {
    if (!airPumpOn) return
    const t = clock.getElapsedTime()
    for (let i = 0; i < airJetsRef.current.length; i++) {
      const m = airJetsRef.current[i]
      if (!m) continue
      const phase = (t * 2.4 + i * 0.23) % 1
      m.position.y = AIR_RAIL_BASE_Y + 0.22 + phase * 0.14
      m.scale.setScalar(Math.sin(phase * Math.PI) * 0.9 + 0.1)
    }
  })

  return (
    <group rotation={[0, 0, rad]}>
      {/* Live rising micro air-cushion shimmer wisps when air blower is active */}
      {airPumpOn &&
        Array.from({ length: 14 }).map((_, i) => (
          <mesh
            key={`jet-${i}`}
            ref={(el) => {
              airJetsRef.current[i] = el
            }}
            position={[-3.9 + i * 0.6, AIR_RAIL_BASE_Y + 0.26, i % 2 === 0 ? 0.13 : -0.13]}
          >
            <sphereGeometry args={[0.022, 8, 8]} />
            <meshBasicMaterial color="#7dd3fc" transparent opacity={0.38} depthWrite={false} />
          </mesh>
        ))}
      {/* Left heavy leveling foot (dual wide-stance brass leveling screws) */}
      <group position={[-3.75, 0, 0]}>
        <ChamferedBox
          width={0.44}
          height={0.12}
          depth={1.06}
          bevel={0.015}
          position={[0, 0.16, 0]}
          {...MAT.castIron}
        />
        <mesh position={[0, 0.26, 0]} castShadow>
          <boxGeometry args={[0.36, 0.14, 0.64]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {[-0.42, 0.42].map((fz, fi) => (
          <group key={fi} position={[0, 0, fz]}>
            <mesh position={[0, 0.022, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.085, 0.044, 16]} />
              <meshStandardMaterial {...MAT.rubber} />
            </mesh>
            <BrassThumbscrew
              position={[0, 0.04, 0]}
              shaftLen={0.18}
              headRadius={0.064}
              headLen={0.055}
            />
          </group>
        ))}
      </group>

      {/* Right heavy single-pivot leveling foot */}
      <group position={[3.75, 0, 0]}>
        <ChamferedBox
          width={0.44}
          height={0.12}
          depth={0.84}
          bevel={0.015}
          position={[0, 0.16, 0]}
          {...MAT.castIron}
        />
        <mesh position={[0, 0.26, 0]} castShadow>
          <boxGeometry args={[0.36, 0.14, 0.64]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        <mesh position={[0, 0.022, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.1, 0.044, 16]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
        <BrassThumbscrew position={[0, 0.04, 0]} shaftLen={0.18} headRadius={0.068} headLen={0.055} />
      </group>

      {/* Underside extruded T-channel stiffening rail */}
      <mesh position={[0, 0.305, 0]} castShadow receiveShadow>
        <boxGeometry args={[AIR_TRACK_LEN - 0.1, 0.072, 0.68]} />
        <meshStandardMaterial {...MAT.darkSteel} />
      </mesh>

      {/* Main extruded hollow 90° brushed-aluminum triangular air rail */}
      <mesh geometry={railGeo} position={[0, AIR_RAIL_BASE_Y, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color={airPumpOn ? '#dde4ee' : '#b8c4d4'}
          metalness={0.84}
          roughness={0.24}
        />
      </mesh>

      {/* 144 instanced precision air-jet nozzle holes along both sloped faces */}
      <instancedMesh ref={nozzleRef} args={[nozzleGeo, undefined, nozzleCount]}>
        <meshStandardMaterial
          color={airPumpOn ? '#0284c7' : '#0f172a'}
          emissive={airPumpOn ? '#38bdf8' : '#000000'}
          emissiveIntensity={airPumpOn ? 0.45 : 0}
          roughness={0.6}
        />
      </instancedMesh>

      {/* Front brushed-aluminum centimeter graduation scale rail */}
      <mesh position={[0, 0.31, 0.352]} receiveShadow>
        <boxGeometry args={[9.6, 0.065, 0.018]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.35} roughness={0.4} />
      </mesh>
      <GraduatedTicks3D
        length={9.2}
        count={92}
        majorEvery={10}
        midEvery={5}
        tickLength={0.042}
        tickWidth={0.007}
        tickThickness={0.006}
        axis="x"
        spreadAxis="y"
        color="#1e293b"
        majorColor="#dc2626"
        position={[0, 0.282, 0.364]}
      />

      {/* Elastic-band end rebound bumpers at x = ±4.96 */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 4.96, AIR_RAIL_BASE_Y + 0.14, 0]}>
          {/* Triangular anodized end-plate sealing air plenum */}
          <mesh castShadow>
            <boxGeometry args={[0.07, 0.32, 0.66]} />
            <meshStandardMaterial {...MAT.chassisSlate} />
          </mesh>
          {/* Twin U-fork arms extending inward over track */}
          {[-0.22, 0.22].map((az, ai) => (
            <mesh key={ai} position={[-side * 0.14, 0.14, az]} castShadow>
              <boxGeometry args={[0.24, 0.04, 0.035]} />
              <meshStandardMaterial {...MAT.darkSteel} />
            </mesh>
          ))}
          {/* Stretched amber elastic rubber rebound band across fork tips */}
          <mesh position={[-side * 0.24, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.016, 0.016, 0.44, 10]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.62} />
          </mesh>
        </group>
      ))}

      {/* Blower hose intake manifold aligned to air-in port (-5.0, 0.30, 0) */}
      <group position={[-5.02, 0.3, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.105, 0.115, 0.18, 20]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Stepped ribbed air hose barb */}
        {[-0.12, -0.17, -0.22].map((bx, bi) => (
          <mesh key={bi} position={[bx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.088, 0.072, 0.04, 16]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        ))}
        {/* Dark pneumatic bore opening */}
        <mesh position={[-0.245, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.056, 0.056, 0.012, 16]} />
          <meshStandardMaterial color="#090d14" roughness={0.9} />
        </mesh>
        {/* Blower status LED indicator */}
        <mesh position={[0.04, 0.36, 0.18]}>
          <sphereGeometry args={[0.042, 12, 12]} />
          <meshStandardMaterial
            color={airPumpOn ? '#22c55e' : '#475569'}
            emissive={airPumpOn ? '#22c55e' : '#000000'}
            emissiveIntensity={airPumpOn ? 2.0 : 0}
          />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 8. 气垫滑块 (AirSlider3D)
 *    Inverted 90° V-saddle anodized aluminum glider matching AirTrack3D slope,
 *    top U-shaped optical light-blocking flag, side brass counterweight pins,
 *    and elastic end bumpers aligned to bumper-l / bumper-r ports (±0.56, 0.24, 0)
 * ============================================================================ */

export const AirSlider3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const massKg = Number(instance.params.massKg ?? 0.2)
  const flagWidthMm = Number(instance.params.flagWidthMm ?? 10)
  const flagW = Math.max(0.05, Math.min(0.32, flagWidthMm * 0.01))
  // Removable slotted brass balance weights on side pins (0..3 pairs)
  const weightPairs = Math.max(0, Math.min(3, Math.round((massKg - 0.15) / 0.25)))

  // Extruded 90-degree inverted V-saddle matching AirTrack3D 45° slopes
  const saddleGeo = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(-0.34, 0)
    shape.lineTo(-0.27, 0)
    shape.lineTo(0, 0.27)
    shape.lineTo(0.27, 0)
    shape.lineTo(0.34, 0)
    shape.lineTo(0.34, 0.065)
    shape.lineTo(0.06, 0.345)
    shape.lineTo(-0.06, 0.345)
    shape.lineTo(-0.34, 0.065)
    shape.closePath()

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: 1.06,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2
    })
    g.translate(0, 0, -0.53)
    g.rotateY(Math.PI / 2)
    g.computeVertexNormals()
    return g
  }, [])

  useEffect(() => () => saddleGeo.dispose(), [saddleGeo])

  return (
    <group>
      {/* Main inverted V-saddle gold-anodized aluminum body */}
      <mesh geometry={saddleGeo} position={[0, 0.01, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#e08e1b" metalness={0.76} roughness={0.25} />
      </mesh>

      {/* Machined top spine mounting block & brass lock screw */}
      <ChamferedBox
        width={0.44}
        height={0.06}
        depth={0.13}
        bevel={0.01}
        position={[0, 0.375, 0]}
        {...MAT.darkSteel}
      />
      <BrassThumbscrew
        position={[0.14, 0.375, 0.065]}
        rotation={[Math.PI / 2, 0, 0]}
        shaftLen={0.04}
        headRadius={0.026}
        headLen={0.035}
      />

      {/* Top U-shaped matte-black optical light-blocking flag (遮光片) */}
      <group position={[0, 0.405, 0]}>
        {/* U-flag horizontal base bar */}
        <mesh position={[0, 0.024, 0]} castShadow>
          <boxGeometry args={[Math.max(0.32, flagW + 0.16), 0.044, 0.032]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
        {/* Left vertical optical gate vane (width matches flagWidthMm!) */}
        <mesh position={[-Math.max(0.11, flagW * 0.55), 0.175, 0]} castShadow>
          <boxGeometry args={[flagW, 0.28, 0.022]} />
          <meshStandardMaterial color="#0b0f17" roughness={0.72} metalness={0.1} />
        </mesh>
        {/* Right vertical optical gate vane forming U-profile */}
        <mesh position={[Math.max(0.11, flagW * 0.55), 0.175, 0]} castShadow>
          <boxGeometry args={[flagW, 0.28, 0.022]} />
          <meshStandardMaterial color="#0b0f17" roughness={0.72} metalness={0.1} />
        </mesh>
        {/* Reflective white calibration strip on flag base */}
        <mesh position={[0, 0.024, 0.018]}>
          <boxGeometry args={[flagW, 0.018, 0.004]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.4} />
        </mesh>
      </group>

      {/* Side brass counterweight pins + removable balance discs on both flanks */}
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0.16, side * 0.22]} rotation={[side * (Math.PI / 4), 0, 0]}>
          {/* Threaded stainless mounting pin */}
          <mesh position={[0, 0, side * 0.085]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.016, 0.18, 12]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          {/* Knurled brass end retainer nut */}
          <mesh position={[0, 0, side * 0.17]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.028, 0.028, 0.025, 14]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Stacked brass counterweight discs */}
          {Array.from({ length: weightPairs }).map((_, wi) => (
            <mesh
              key={wi}
              position={[0, 0, side * (0.045 + wi * 0.036)]}
              rotation={[Math.PI / 2, 0, 0]}
              castShadow
            >
              <cylinderGeometry args={[0.068, 0.068, 0.028, 18]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
          ))}
        </group>
      ))}

      {/* End elastic bumpers aligned strictly to bumper-l (-0.56, 0.24, 0) & bumper-r (+0.56, 0.24, 0) */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.54, 0.24, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.028, 0.032, 0.08, 14]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Curved spring-steel leaf rebound bow at x = ±0.56 */}
          <mesh
            position={[side * 0.02, 0, 0]}
            rotation={[Math.PI / 2, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2]}
            castShadow
          >
            <torusGeometry args={[0.065, 0.01, 8, 18, Math.PI]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/* ============================================================================
 * 9. 打点计时器 (TickerTimer3D)
 *    Chamfered electromagnetic dot-timer with copper-wound HelicalCoil3D
 *    on laminated iron yoke, vibrating steel striker reed arm, circular purple
 *    carbon-paper disk on brass spindle, dual tape guide brackets & 2 AC binding posts
 * ============================================================================ */

export const TickerTimer3D: React.FC<Apparatus3DRenderProps> = ({ instance, onParamChange }) => {
  const mode = String(instance.params.mode ?? 'spark')
  const powerOn = Boolean(instance.params.powerOn ?? true)
  const freqHz = Number(instance.params.freqHz ?? 50)
  const simStatus = useLabStore((s) => s.simStatus)

  const reedRef = useRef<THREE.Group | null>(null)
  const diskRef = useRef<THREE.Mesh | null>(null)
  const sparkMatRef = useRef<THREE.MeshStandardMaterial | null>(null)
  const sparkHaloRef = useRef<THREE.Mesh | null>(null)

  // Live 50Hz electromagnetic vibration, rotating carbon paper disk & electric spark discharge pulse!
  useFrame(({ clock }, delta) => {
    const active = powerOn && simStatus === 'running'
    const t = clock.getElapsedTime()
    if (reedRef.current) {
      const vibFreq = Math.min(32, Math.max(14, freqHz * 0.48))
      reedRef.current.rotation.z = active
        ? -0.05 + Math.sin(t * Math.PI * 2 * vibFreq) * 0.065
        : powerOn
          ? -0.025
          : 0.02
    }
    if (diskRef.current && active) {
      diskRef.current.rotation.y += delta * 2.2
    }
    if (sparkMatRef.current) {
      if (active) {
        const pulse = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 18)), 6)
        sparkMatRef.current.emissiveIntensity = 1.2 + pulse * 5.5
      } else {
        sparkMatRef.current.emissiveIntensity = powerOn ? 0.9 : 0
      }
    }
    if (sparkHaloRef.current) {
      sparkHaloRef.current.visible = active && mode === 'spark'
      if (active) {
        const pulse = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 18)), 4)
        sparkHaloRef.current.scale.setScalar(0.6 + pulse * 1.1)
      }
    }
  })

  return (
    <group>
      <RubberFeet width={1.1} depth={0.74} radius={0.042} height={0.026} inset={0.11} />

      {/* Chamfered molded bakelite base chassis */}
      <ChamferedBox
        width={1.1}
        height={0.15}
        depth={0.74}
        bevel={0.02}
        position={[0, 0.1, 0]}
        {...MAT.bakelite}
      />
      {/* Brushed stainless top deck plate + corner slotted screws */}
      <mesh position={[0, 0.18, -0.02]} receiveShadow>
        <boxGeometry args={[1.02, 0.014, 0.62]} />
        <meshStandardMaterial {...MAT.chassisSlate} />
      </mesh>
      {[
        [-0.47, -0.29],
        [0.47, -0.29],
        [-0.47, 0.25],
        [0.47, 0.25]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.19, sz]} radius={0.016} />
      ))}

      {/* Laminated silicon-steel electromagnet U-yoke + copper-wound HelicalCoil3D */}
      <group position={[-0.24, 0.29, -0.04]}>
        {/* Stacked laminated iron core sheets */}
        {[-0.06, -0.03, 0, 0.03, 0.06].map((lz, i) => (
          <mesh key={i} position={[0, 0, lz]} castShadow>
            <boxGeometry args={[0.38, 0.21, 0.024]} />
            <meshStandardMaterial {...MAT.siliconSteel} />
          </mesh>
        ))}
        {/* Red phenolic coil bobbin cheeks */}
        {[-0.14, 0.14].map((fx, i) => (
          <mesh key={i} position={[fx, 0.01, 0]} castShadow>
            <boxGeometry args={[0.025, 0.22, 0.25]} />
            <meshStandardMaterial {...MAT.redBakelite} />
          </mesh>
        ))}
        {/* Dense copper-wound electromagnetic coil */}
        <HelicalCoil3D
          turns={14}
          radius={0.105}
          length={0.24}
          wireRadius={0.013}
          axis="x"
          position={[0, 0.01, 0]}
          color="#c86428"
          metalness={0.86}
          roughness={0.22}
          tubularSegments={160}
          radialSegments={6}
        />
      </group>

      {/* Vibrating blued-steel striker reed arm + rear brass clamping block */}
      <group position={[-0.44, 0.43, -0.04]}>
        {/* Rear brass clamp pillar */}
        <mesh position={[0, -0.06, 0]} castShadow>
          <boxGeometry args={[0.1, 0.14, 0.14]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <BrassThumbscrew position={[0, 0.01, 0]} shaftLen={0.04} headRadius={0.03} headLen={0.038} />
        {/* Cantilever vibrating spring-steel reed extending over coil to carbon disk (animated at 50Hz!) */}
        <group ref={reedRef} position={[0, 0.015, 0.02]}>
          <mesh position={[0.34, 0, 0]} castShadow>
            <boxGeometry args={[0.68, 0.014, 0.055]} />
            <meshStandardMaterial color="#3b5278" metalness={0.88} roughness={0.24} />
          </mesh>
          {/* Vertical brass striker stylus needle tip above carbon paper */}
          <mesh position={[0.65, -0.06, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.005, 0.11, 10]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        </group>
      </group>

      {/* Circular purple carbon-paper disk on brass spindle (x = +0.23) */}
      <group position={[0.23, 0.25, 0]}>
        {/* Anvil platform underneath tape */}
        <mesh position={[0, -0.035, 0]} receiveShadow>
          <cylinderGeometry args={[0.23, 0.23, 0.03, 24]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
        {/* Ivory paper tape strip running out to tape-out port (+0.56, 0.26, 0) */}
        <mesh position={[0.13, -0.004, 0]}>
          <boxGeometry args={[0.66, 0.007, 0.16]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.85} />
        </mesh>
        {/* Circular matte-purple carbon paper disk (rotates slowly while punching!) */}
        <mesh ref={diskRef} position={[0, 0.024, 0]} castShadow>
          <cylinderGeometry args={[0.205, 0.205, 0.012, 28]} />
          <meshStandardMaterial color="#4c1d95" roughness={0.62} metalness={0.14} />
        </mesh>
        {/* Central turned brass spindle & knurled retaining cap */}
        <mesh position={[0, 0.045, 0]} castShadow>
          <cylinderGeometry args={[0.03, 0.034, 0.07, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0, 0.088, 0]}>
          <cylinderGeometry args={[0.048, 0.048, 0.024, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>

      {/* Dual chrome paper-tape guide brackets (限位孔) framing y = 0.26 */}
      {[-0.02, 0.48].map((gx, gi) => (
        <group key={gi} position={[gx, 0.24, 0]}>
          {[-0.1, 0.1].map((gz, zi) => (
            <mesh key={zi} position={[0, 0, gz]} castShadow>
              <boxGeometry args={[0.045, 0.11, 0.024]} />
              <meshStandardMaterial {...MAT.chrome} />
            </mesh>
          ))}
          <mesh position={[0, 0.055, 0]} castShadow>
            <boxGeometry args={[0.045, 0.022, 0.224]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
        </group>
      ))}

      {/* Power toggle switch + active pulse indicator LED */}
      <ToggleSwitch3D
        position={[-0.4, 0.19, -0.24]}
        on={powerOn}
        scale={0.78}
        onToggle={() => onParamChange?.('powerOn', !powerOn)}
      />
      {mode === 'spark' && (
        <group position={[0.21, 0.34, 0.02]}>
          <mesh>
            <sphereGeometry args={[0.024, 12, 12]} />
            <meshStandardMaterial
              ref={sparkMatRef}
              color={powerOn ? '#f97316' : '#334155'}
              emissive={powerOn ? '#fb923c' : '#000000'}
              emissiveIntensity={powerOn ? 1.6 : 0}
            />
          </mesh>
          <mesh ref={sparkHaloRef} visible={false}>
            <sphereGeometry args={[0.075, 14, 14]} />
            <meshBasicMaterial color="#fde047" transparent opacity={0.45} depthWrite={false} />
          </mesh>
        </group>
      )}

      {/* 2 AC KnurledBindingPost terminals aligned to ac-1 (-0.40, 0.20, 0.36) & ac-2 (-0.12, 0.20, 0.36) */}
      <KnurledBindingPost position={[-0.4, 0.12, 0.36]} color="#eab308" scale={0.76} />
      <KnurledBindingPost position={[-0.12, 0.12, 0.36]} color="#1e293b" scale={0.76} />
    </group>
  )
}

/* ============================================================================
 * 10. 光电门计时器 (PhotogateTimer3D)
 *     U-shaped matte black optical fork gate with opposing IR emitter/receiver
 *     lenses at gate-beam (0, 0.70, 0), chrome stand post + heavy base,
 *     digital control unit with live SevenSegmentDisplay3D millisecond readout
 * ============================================================================ */

export const PhotogateTimer3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const mode = String(instance.params.mode ?? 'single')
  const mountedOnType = String(simOutput?.mountedOnType ?? '')
  const blocked = Boolean(simOutput?.blocked)
  const msVal = Math.max(0, Number(simOutput?.lastDeltaMs ?? instance.params.lastDeltaMs ?? 0))
  const readout = msVal >= 100 ? msVal.toFixed(1) : msVal.toFixed(2).padStart(5, '0')

  // Rail-mounted bridge configuration when docked on air-track or inclined-track (ZERO rail clipping!)
  if (mountedOnType === 'air-track' || mountedOnType === 'inclined-track') {
    const isIncline = mountedOnType === 'inclined-track'
    const armZ = isIncline ? 0.62 : 0.36
    const beamY = isIncline ? 0.48 : 0.56
    const archTopY = beamY + 0.24
    const consoleZ = armZ + 0.44

    return (
      <group>
        {/* Rail-straddling overhead U-fork arch clamping cleanly onto track side rails */}
        {[-armZ, armZ].map((az, idx) => (
          <group key={idx} position={[0, 0, az]}>
            <ChamferedBox
              width={0.2}
              height={0.14}
              depth={0.14}
              bevel={0.012}
              position={[0, 0.07, 0]}
              {...MAT.darkSteel}
            />
            {idx === 1 && (
              <BrassThumbscrew
                position={[0, 0.07, 0.095]}
                rotation={[Math.PI / 2, 0, 0]}
                shaftLen={0.05}
                headRadius={0.032}
                headLen={0.04}
              />
            )}
            <ChamferedBox
              width={0.15}
              height={archTopY}
              depth={0.11}
              bevel={0.014}
              position={[0, archTopY / 2 + 0.06, 0]}
              {...MAT.bakelite}
            />
            <group position={[0, beamY, idx === 0 ? 0.06 : -0.06]} rotation={[Math.PI / 2, 0, 0]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.042, 0.046, 0.036, 16]} />
                <meshStandardMaterial {...MAT.chrome} />
              </mesh>
              <mesh position={[0, idx === 0 ? 0.018 : -0.018, 0]}>
                <cylinderGeometry args={[0.03, 0.03, 0.012, 16]} />
                <meshPhysicalMaterial
                  {...MAT.opticalGlass}
                  color={idx === 0 ? '#991b1b' : '#312e81'}
                  opacity={0.78}
                />
              </mesh>
            </group>
            {idx === 1 && (
              <mesh position={[0, archTopY + 0.09, 0]}>
                <sphereGeometry args={[0.032, 12, 12]} />
                <meshStandardMaterial
                  color={blocked ? '#f59e0b' : '#22c55e'}
                  emissive={blocked ? '#f59e0b' : '#22c55e'}
                  emissiveIntensity={blocked ? 3.2 : 1.4}
                />
              </mesh>
            )}
          </group>
        ))}

        {/* Overhead gantry cross-bridge linking both arms above moving slider/cart */}
        <ChamferedBox
          width={0.16}
          height={0.095}
          depth={armZ * 2 + 0.14}
          bevel={0.014}
          position={[0, archTopY + 0.04, 0]}
          {...MAT.bakelite}
        />

        {/* Live IR optical beam slicing across the slider/cart path (flashes bright amber when blocked!) */}
        <mesh position={[0, beamY, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[blocked ? 0.016 : 0.0085, blocked ? 0.016 : 0.0085, armZ * 2 - 0.14, 10]} />
          <meshBasicMaterial
            color={blocked ? '#f59e0b' : '#ef4444'}
            transparent
            opacity={blocked ? 0.96 : 0.65}
          />
        </mesh>

        {/* Side-mounted slanted millisecond digital timer readout console clearly outside the track */}
        <group position={[0, 0.2, consoleZ]}>
          <mesh position={[0, -0.06, -0.22]}>
            <boxGeometry args={[0.1, 0.045, 0.42]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
          <group rotation={[-0.45, 0, 0]}>
            <ChamferedBox
              width={0.94}
              height={0.29}
              depth={0.15}
              bevel={0.016}
              color="#172030"
              metalness={0.35}
              roughness={0.38}
            />
            <SevenSegmentDisplay3D
              value={readout}
              position={[-0.04, 0, 0.078]}
              bezelWidth={0.68}
              bezelHeight={0.19}
              color={blocked ? '#f59e0b' : '#22c55e'}
            />
            <mesh position={[0.37, 0.055, 0.08]}>
              <sphereGeometry args={[0.022, 10, 10]} />
              <meshStandardMaterial
                color={blocked ? '#f59e0b' : mode === 'interval' ? '#38bdf8' : '#22c55e'}
                emissive={blocked ? '#f59e0b' : mode === 'interval' ? '#38bdf8' : '#22c55e'}
                emissiveIntensity={2.2}
              />
            </mesh>
          </group>
        </group>
      </group>
    )
  }

  return (
    <group>
      <RubberFeet width={1.16} depth={0.78} radius={0.042} height={0.025} inset={0.11} />

      {/* Heavy slate digital timer control unit base */}
      <ChamferedBox
        width={1.16}
        height={0.2}
        depth={0.78}
        bevel={0.02}
        position={[0, 0.125, 0]}
        {...MAT.chassisSlate}
      />
      {/* Angled front digital readout console hood */}
      <group position={[0, 0.18, 0.25]} rotation={[-0.48, 0, 0]}>
        <ChamferedBox
          width={0.94}
          height={0.29}
          depth={0.14}
          bevel={0.016}
          color="#172030"
          metalness={0.35}
          roughness={0.38}
        />
        <SevenSegmentDisplay3D
          value={readout}
          position={[-0.04, 0, 0.072]}
          bezelWidth={0.68}
          bezelHeight={0.19}
          color="#22c55e"
        />
        {/* Mode indicator LED + reset pushbutton */}
        <mesh position={[0.37, 0.055, 0.075]}>
          <sphereGeometry args={[0.02, 10, 10]} />
          <meshStandardMaterial
            color={mode === 'interval' ? '#38bdf8' : '#22c55e'}
            emissive={mode === 'interval' ? '#38bdf8' : '#22c55e'}
            emissiveIntensity={1.8}
          />
        </mesh>
        <mesh position={[0.37, -0.045, 0.078]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.028, 0.032, 0.026, 14]} />
          <meshStandardMaterial color="#dc2626" roughness={0.35} />
        </mesh>
      </group>

      {/* Chrome mounting post + clamping boss with brass thumbscrew */}
      <mesh position={[0, 0.255, -0.06]} castShadow>
        <cylinderGeometry args={[0.085, 0.095, 0.08, 18]} />
        <meshStandardMaterial {...MAT.darkSteel} />
      </mesh>
      <BrassThumbscrew
        position={[0.08, 0.255, -0.06]}
        rotation={[0, 0, -Math.PI / 2]}
        shaftLen={0.055}
        headRadius={0.032}
        headLen={0.04}
      />
      <mesh position={[0, 0.34, -0.06]} castShadow>
        <cylinderGeometry args={[0.042, 0.042, 0.16, 16]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>

      {/* U-shaped matte black optical fork gate centered at x=0, IR beam at y=0.70 */}
      <group position={[0, 0.4, 0]}>
        {/* Lower U-bridge spanning z = -0.28..+0.28 */}
        <ChamferedBox
          width={0.17}
          height={0.1}
          depth={0.68}
          bevel={0.015}
          position={[0, 0, 0]}
          {...MAT.bakelite}
        />
        {/* Twin vertical matte-black fork arms at z = ±0.28 rising to y = 0.94 */}
        {[-0.28, 0.28].map((az, idx) => (
          <group key={idx} position={[0, 0.27, az]}>
            <ChamferedBox
              width={0.16}
              height={0.54}
              depth={0.13}
              bevel={0.016}
              {...MAT.bakelite}
            />
            {/* Top indicator LED cap on receiver arm */}
            {idx === 1 && (
              <mesh position={[0, 0.285, 0]}>
                <sphereGeometry args={[0.024, 10, 10]} />
                <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.6} />
              </mesh>
            )}
            {/* Opposing IR emitter/receiver lens barrel at local y=+0.03 => world y=0.70 */}
            <group position={[0, 0.03, idx === 0 ? 0.065 : -0.065]} rotation={[Math.PI / 2, 0, 0]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.042, 0.046, 0.036, 16]} />
                <meshStandardMaterial {...MAT.chrome} />
              </mesh>
              <mesh position={[0, idx === 0 ? 0.018 : -0.018, 0]}>
                <cylinderGeometry args={[0.03, 0.03, 0.012, 16]} />
                <meshPhysicalMaterial
                  {...MAT.opticalGlass}
                  color={idx === 0 ? '#991b1b' : '#312e81'}
                  opacity={0.72}
                />
              </mesh>
            </group>
          </group>
        ))}

        {/* Fine visible IR optical alignment beam passing cleanly through gate-beam (0, 0.70, 0) */}
        <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.42, 10]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.62} />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 11. 平抛斜槽轨道 (ProjectileChute3D)
 *     Curved quarter-arc stainless dual-rail launch ramp tapering smoothly into
 *     a dead-level horizontal launch lip, sturdy support frame, sliding release
 *     gate & turned brass plumb-bob hanging directly beneath launch port (1.70, 0.70, 0)
 * ============================================================================ */

export const ProjectileChute3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const releaseHeightCm = Number(instance.params.releaseHeightCm ?? 20)

  // Smooth quarter-ellipse arc from (-1.55, 2.17) tangent-continuous into horizontal lip (0.65 -> 1.72, y=0.70)
  const { railLeftGeo, railRightGeo, crossTies } = useMemo(() => {
    const cx = 0.65
    const cy = 2.38
    const rx = 2.22
    const ry = 1.68
    const arcSamples = 28
    const startTheta = Math.PI * 1.035
    const endTheta = Math.PI * 1.5

    const centerPts: THREE.Vector3[] = []
    for (let i = 0; i <= arcSamples; i++) {
      const th = startTheta + (i / arcSamples) * (endTheta - startTheta)
      centerPts.push(new THREE.Vector3(cx + rx * Math.cos(th), cy + ry * Math.sin(th), 0))
    }
    // Smooth horizontal launch lip to x = +1.72 at y = 0.70
    for (let j = 1; j <= 8; j++) {
      centerPts.push(new THREE.Vector3(0.65 + (j / 8) * 1.07, 0.7, 0))
    }

    const leftPts = centerPts.map((p) => new THREE.Vector3(p.x, p.y, -0.095))
    const rightPts = centerPts.map((p) => new THREE.Vector3(p.x, p.y, 0.095))
    const leftCurve = new THREE.CatmullRomCurve3(leftPts)
    const rightCurve = new THREE.CatmullRomCurve3(rightPts)

    const ties: { x: number; y: number; rotZ: number }[] = []
    const tieCount = 9
    for (let k = 0; k < tieCount; k++) {
      const idx = Math.min(centerPts.length - 2, Math.round((k / (tieCount - 1)) * (centerPts.length - 2)))
      const p = centerPts[idx]
      const next = centerPts[idx + 1]
      const angle = Math.atan2(next.y - p.y, next.x - p.x)
      ties.push({ x: p.x, y: p.y - 0.025, rotZ: angle })
    }

    return {
      railLeftGeo: new THREE.TubeGeometry(leftCurve, 64, 0.024, 10, false),
      railRightGeo: new THREE.TubeGeometry(rightCurve, 64, 0.024, 10, false),
      crossTies: ties
    }
  }, [])

  useEffect(
    () => () => {
      railLeftGeo.dispose()
      railRightGeo.dispose()
    },
    [railLeftGeo, railRightGeo]
  )

  // Compute sliding release gate position along curved arc from releaseHeightCm (5..24 cm)
  const clampedH = Math.max(5, Math.min(24, releaseHeightCm))
  const gateTargetY = 0.74 + ((clampedH - 5) / 19) * 1.4
  const sinVal = Math.max(-0.995, Math.min(-0.12, (gateTargetY - 2.38) / 1.68))
  const gateTheta = Math.PI - Math.asin(sinVal)
  const gateX = 0.65 + 2.22 * Math.cos(gateTheta)
  const gateY = 2.38 + 1.68 * Math.sin(gateTheta)
  const gateSlopeAngle = Math.atan2(1.68 * Math.cos(gateTheta), -2.22 * Math.sin(gateTheta))

  return (
    <group>
      <RubberFeet width={3.6} depth={1.0} radius={0.055} height={0.026} inset={0.14} />

      {/* Heavy cast-iron baseplate with brass leveling thumbscrews */}
      <ChamferedBox
        width={3.6}
        height={0.14}
        depth={1.0}
        bevel={0.02}
        position={[0, 0.096, 0]}
        {...MAT.castIron}
      />
      {[
        [-1.62, 0.36],
        [1.62, 0.36],
        [-1.62, -0.36],
        [1.62, -0.36]
      ].map(([lx, lz], i) => (
        <BrassThumbscrew key={i} position={[lx, 0.16, lz]} shaftLen={0.04} headRadius={0.036} headLen={0.04} />
      ))}

      {/* Sturdy twin-post steel support frame */}
      {/* Rear tall slotted support tower */}
      <ChamferedBox
        width={0.16}
        height={2.15}
        depth={0.32}
        bevel={0.015}
        position={[-1.42, 1.24, 0]}
        {...MAT.chassisSlate}
      />
      {/* Mid angled truss strut */}
      <mesh position={[-0.78, 0.72, 0]} rotation={[0, 0, -0.78]} castShadow>
        <boxGeometry args={[1.45, 0.075, 0.22]} />
        <meshStandardMaterial {...MAT.darkSteel} />
      </mesh>
      {/* Front pedestal supporting horizontal launch lip */}
      <ChamferedBox
        width={0.22}
        height={0.54}
        depth={0.3}
        bevel={0.015}
        position={[1.18, 0.43, 0]}
        {...MAT.chassisSlate}
      />
      {/* Spirit-level glass bubble vial mounted on front pedestal */}
      <mesh position={[1.18, 0.64, 0.17]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.02, 0.02, 0.18, 12]} />
        <meshPhysicalMaterial {...MAT.opticalGlass} color="#bbf7d0" opacity={0.62} />
      </mesh>

      {/* Curved quarter-arc stainless dual guide rails + horizontal launch lip */}
      <mesh geometry={railLeftGeo} castShadow receiveShadow>
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      <mesh geometry={railRightGeo} castShadow receiveShadow>
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      {/* Machined cross-ties joining twin rails underneath */}
      {crossTies.map((t, i) => (
        <mesh key={i} position={[t.x, t.y, 0]} rotation={[0, 0, t.rotZ]} castShadow>
          <boxGeometry args={[0.06, 0.032, 0.24]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
      ))}
      {/* Horizontal lip end frame collar at launch port (1.70, 0.70, 0) */}
      <mesh position={[1.68, 0.67, 0]} castShadow>
        <boxGeometry args={[0.08, 0.036, 0.25]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Sliding anodized-red release gate clamp riding along arc */}
      <group position={[gateX, gateY, 0]} rotation={[0, 0, gateSlopeAngle]}>
        <mesh position={[0, 0.04, 0]} castShadow>
          <boxGeometry args={[0.07, 0.16, 0.28]} />
          <meshStandardMaterial color="#b91c1c" metalness={0.42} roughness={0.32} />
        </mesh>
        <BrassThumbscrew
          position={[0, 0.05, 0.14]}
          rotation={[Math.PI / 2, 0, 0]}
          shaftLen={0.04}
          headRadius={0.028}
          headLen={0.036}
        />
      </group>

      {/* Turned brass plumb-bob hanging directly beneath horizontal launch lip (x = +1.70) */}
      <group position={[1.7, 0, 0]}>
        {/* Fine vertical plumb thread */}
        <mesh position={[0, 0.44, 0]}>
          <cylinderGeometry args={[0.005, 0.005, 0.44, 8]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.7} />
        </mesh>
        {/* Lathe-turned conical brass plumb-bob pointing cleanly to tabletop */}
        <mesh position={[0, 0.22, 0]} castShadow>
          <cylinderGeometry args={[0.052, 0.052, 0.04, 18]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0, 0.14, 0]} rotation={[Math.PI, 0, 0]} castShadow>
          <coneGeometry args={[0.052, 0.125, 18]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 12. 碰撞小球 (CollisionBall3D)
 *     Precision polished sphere reflecting material (steel/brass/glass/acrylic/rubber)
 *     with threaded brass top eyelet collar aligned to hook-top port (0, 0.28, 0)
 * ============================================================================ */

export const CollisionBall3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const material = String(instance.params.material ?? 'steel')
  const r = Math.max(0.075, (Number(instance.params.diameterCm ?? 2.5) / 2) * 0.1)

  return (
    <group>
      {/* Precision sphere resting flush at y = 0 */}
      <mesh position={[0, r, 0]} castShadow receiveShadow>
        <sphereGeometry args={[r, 32, 32]} />
        {material === 'glass' ? (
          <meshPhysicalMaterial
            {...MAT.opticalGlass}
            color="#dbeafe"
            opacity={0.56}
            roughness={0.03}
            clearcoat={1}
          />
        ) : material === 'acrylic' ? (
          <meshPhysicalMaterial
            {...MAT.clearAcrylic}
            color="#e0f2fe"
            opacity={0.48}
            roughness={0.06}
            clearcoat={0.95}
          />
        ) : material === 'brass' ? (
          <meshStandardMaterial {...MAT.brass} roughness={0.16} />
        ) : material === 'rubber' ? (
          <meshStandardMaterial color="#252c38" metalness={0.05} roughness={0.82} />
        ) : (
          <meshStandardMaterial color="#e8eef5" metalness={0.96} roughness={0.08} />
        )}
      </mesh>

      {/* Stepped threaded brass top eyelet collar aligned to dynamic hook-top port */}
      <mesh position={[0, r * 2 - 0.004, 0]} castShadow>
        <cylinderGeometry args={[0.03, 0.044, 0.022, 16]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0, r * 2 + 0.012, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 0.018, 12]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0, r * 2 + 0.028, 0]} castShadow>
        <torusGeometry args={[0.024, 0.008, 10, 18]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
    </group>
  )
}

/* ============================================================================
 * 13. 定/动滑轮 (PulleyBlock3D)
 *     Machined U-shaped anodized aluminum yoke, grooved brass sheave wheel on
 *     stainless axle pin, swivel top hook (0, 0.86, 0) & lower clevis hook (0, 0.04, 0)
 * ============================================================================ */

export const PulleyBlock3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const kind = String(instance.params.kind ?? 'fixed')
  const yokeColor = kind === 'movable' ? '#1d4ed8' : '#334155'

  return (
    <group>
      {/* Grooved brass sheave wheel centered at (0, 0.45, 0) */}
      <GroovedBrassSheave radius={0.24} thickness={0.092} position={[0, 0.45, 0]} />

      {/* Stainless steel axle pin + brass retaining end-caps */}
      <mesh position={[0, 0.45, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.028, 0.028, 0.23, 16]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      {[-0.118, 0.118].map((ez, i) => (
        <mesh key={i} position={[0, 0.45, ez]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.042, 0.042, 0.016, 14]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      ))}

      {/* Machined U-shaped anodized aluminum yoke cheeks (front & back) */}
      {[-0.082, 0.082].map((yz, i) => (
        <group key={i} position={[0, 0.45, yz]}>
          <ChamferedBox
            width={0.14}
            height={0.58}
            depth={0.028}
            bevel={0.008}
            color={yokeColor}
            metalness={0.62}
            roughness={0.32}
          />
          {/* Rounded axle boss */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.068, 0.068, 0.032, 18]} />
            <meshStandardMaterial color={yokeColor} metalness={0.65} roughness={0.3} />
          </mesh>
        </group>
      ))}
      {/* Top & bottom yoke cross-bridges uniting both cheeks */}
      <ChamferedBox
        width={0.15}
        height={0.048}
        depth={0.195}
        bevel={0.008}
        position={[0, 0.745, 0]}
        color={yokeColor}
        metalness={0.62}
        roughness={0.32}
      />
      <ChamferedBox
        width={0.15}
        height={0.048}
        depth={0.195}
        bevel={0.008}
        position={[0, 0.155, 0]}
        color={yokeColor}
        metalness={0.62}
        roughness={0.32}
      />

      {/* Swivel top hook aligned to hook-top port (0, 0.86, 0) */}
      <mesh position={[0, 0.785, 0]} castShadow>
        <cylinderGeometry args={[0.036, 0.042, 0.032, 16]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0, 0.835, 0]} rotation={[0, 0, -Math.PI * 0.1]} castShadow>
        <torusGeometry args={[0.042, 0.013, 10, 22, Math.PI * 1.68]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>

      {/* Lower clevis bracket & suspension hook aligned to hook-bottom port (0, 0.04, 0) */}
      <mesh position={[0, 0.112, 0]} castShadow>
        <cylinderGeometry args={[0.034, 0.028, 0.04, 14]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0, 0.052, 0]} rotation={[0, 0, Math.PI * 0.85]} castShadow>
        <torusGeometry args={[0.04, 0.012, 10, 22, Math.PI * 1.58]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
    </group>
  )
}

/* ============================================================================
 * 14. 单摆摆球 (PendulumBob3D)
 *     Dense turned brass/steel bob sphere with conical neck collar & top
 *     suspension eyelet, taut braided thread & top ring at hook-top (0, lenU, 0)
 * ============================================================================ */

export const PendulumBob3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const lengthCm = Math.max(8, Number(instance.params.lengthCm ?? 30))
  const lenU = lengthCm * 0.1
  const massGrams = Number(instance.params.massGrams ?? 50)
  const amplitudeDeg = Number(instance.params.amplitudeDeg ?? 5)
  const bobR = Math.max(0.115, Math.min(0.16, 0.11 + ((massGrams - 20) / 180) * 0.048))
  const bobTopY = bobR * 2
  const eyeY = bobTopY + 0.048
  const topRingY = lenU - 0.032
  const threadLen = Math.max(0.15, topRingY - eyeY - 0.01)

  const swingRef = useRef<THREE.Group | null>(null)
  const oscRef = useRef<PendulumOscState>({ angleRad: 0, omegaRadS: 0 })
  const swingingRef = useRef(false)
  const draggingRef = useRef(false)
  const dragStartAngleRef = useRef(0)
  const [hovered, setHovered] = useState(false)

  // Step real nonlinear pendulum physics smoothly whenever released after user drag or tap
  useFrame((_state, delta) => {
    if (!draggingRef.current && swingingRef.current) {
      const { state, settled } = stepPendulumOscillation(oscRef.current, lengthCm, delta)
      oscRef.current = state
      if (settled) swingingRef.current = false
    }
    if (swingRef.current) {
      swingRef.current.rotation.z = oscRef.current.angleRad
    }
  })

  const handleBobDown = usePartDrag({
    onStart: () => {
      draggingRef.current = true
      swingingRef.current = false
      dragStartAngleRef.current = oscRef.current.angleRad
      oscRef.current.omegaRadS = 0
      onCommitHistory?.()
    },
    onDrag: (dxPx) => {
      const maxRad = (75 * Math.PI) / 180
      const nextAngle = Math.max(-maxRad, Math.min(maxRad, dragStartAngleRef.current + dxPx * 0.0075))
      oscRef.current = { angleRad: nextAngle, omegaRadS: 0 }
      const deg = Math.round((Math.abs(nextAngle) * 180) / Math.PI)
      onParamChange?.('amplitudeDeg', deg, false)
    },
    onTap: () => {
      // Single tap gives the bob a gentle classroom release swing (or catches it if already swinging)
      if (swingingRef.current) {
        swingingRef.current = false
        oscRef.current = { angleRad: 0, omegaRadS: 0 }
      } else {
        const launchDeg = Math.max(12, Math.min(45, amplitudeDeg || 20))
        oscRef.current = { angleRad: (launchDeg * Math.PI) / 180, omegaRadS: 0 }
        swingingRef.current = true
      }
    },
    onEnd: (moved) => {
      draggingRef.current = false
      if (moved && Math.abs(oscRef.current.angleRad) > 0.03) {
        oscRef.current.omegaRadS = 0
        swingingRef.current = true
      }
    },
    onPartDragChange
  })

  return (
    <group>
      {/* Fixed top suspension ring aligned cleanly to hook-top (0, lenU, 0) */}
      <mesh position={[0, topRingY, 0]} castShadow>
        <torusGeometry args={[0.038, 0.011, 10, 20]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>

      {/* Swinging pendulum assembly pivoting freely around hook-top (0, topRingY, 0) */}
      <group ref={swingRef} position={[0, topRingY, 0]}>
        {/* Top brass crimp sleeve */}
        <mesh position={[0, -0.038, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.024, 12]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>

        {/* Fine inextensible braided pendulum cord */}
        <mesh position={[0, eyeY + 0.01 + threadLen / 2 - topRingY, 0]}>
          <cylinderGeometry args={[0.007, 0.007, threadLen, 8]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.75} />
        </mesh>

        {/* Conical turned brass neck collar & bob suspension eyelet */}
        <mesh position={[0, eyeY - topRingY, 0]} castShadow>
          <torusGeometry args={[0.022, 0.007, 10, 18]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0, bobTopY + 0.012 - topRingY, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.048, 0.034, 18]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>

        {/* Dense lathe-turned brass/steel bob sphere (directly draggable with mouse or finger!) */}
        <group position={[0, bobR - topRingY, 0]}>
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[bobR, 32, 32]} />
            <meshStandardMaterial
              {...(massGrams >= 100 ? MAT.brass : MAT.chrome)}
              emissive={hovered ? '#38bdf8' : '#000000'}
              emissiveIntensity={hovered ? 0.25 : 0}
            />
          </mesh>
          {/* Fine machined equatorial lathe seam ring */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[bobR - 0.001, 0.004, 8, 28]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Subtle cyan touch/drag ring when hovered */}
          {hovered && (
            <mesh>
              <torusGeometry args={[bobR * 1.24, 0.01, 10, 28]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} />
            </mesh>
          )}
          {/* Generous fingertip/mouse drag hitbox on bob sphere */}
          <mesh
            onPointerOver={(e) => {
              e.stopPropagation()
              setHovered(true)
              document.body.style.cursor = 'grab'
            }}
            onPointerOut={(e) => {
              e.stopPropagation()
              setHovered(false)
              document.body.style.cursor = ''
            }}
            onPointerDown={handleBobDown}
          >
            <sphereGeometry args={[bobR * 1.9, 14, 14]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/* ============================================================================
 * 15. 向心力演示器 (CentripetalDemo3D)
 *     Dual-tower centripetal force demonstrator: chamfered cast base with
 *     hand-crank flywheel & stepped belt-drive tower pulleys, twin vertical
 *     rotating towers with sliding brass masses & adjustable radius arms,
 *     central spring-loaded graduated force-indicator barrels (GraduatedTicks3D)
 * ============================================================================ */

export const CentripetalDemo3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const massGrams = Number(instance.params.massGrams ?? 50)
  const radiusCm = Number(instance.params.radiusCm ?? 10)
  const omegaRadS = Number(instance.params.omegaRadS ?? 6)
  const simStatus = useLabStore((s) => s.simStatus)

  const towerRefs = useRef<(THREE.Group | null)[]>([null, null])
  const gaugeSleeveRefs = useRef<(THREE.Group | null)[]>([null, null])
  const crankRef = useRef<THREE.Group | null>(null)
  const beltBeadsRef = useRef<(THREE.Mesh | null)[]>([])
  const spinFracRef = useRef(0)

  // Read physical centripetal force from isolated mechanics engine (zero inline formula)
  const forceN = calcCentripetalForce(massGrams, radiusCm, omegaRadS)
  const gaugeRatio = Math.max(0.05, Math.min(1, forceN / 3.5))

  useFrame((_s, rawDelta) => {
    const delta = Math.min(0.05, rawDelta)
    const targetFrac = simStatus === 'running' ? 1 : 0
    spinFracRef.current += (targetFrac - spinFracRef.current) * Math.min(1, delta * 3.5)
    const liveOmega = omegaRadS * spinFracRef.current

    if (liveOmega > 0.02) {
      if (towerRefs.current[0]) towerRefs.current[0].rotation.y += liveOmega * delta
      if (towerRefs.current[1]) towerRefs.current[1].rotation.y += liveOmega * 0.72 * delta
      if (crankRef.current) crankRef.current.rotation.x += liveOmega * 0.85 * delta
    }
    // Smoothly lift graduated force indicator sleeves proportional to instantaneous ω²!
    const liveScale = spinFracRef.current * spinFracRef.current
    if (gaugeSleeveRefs.current[0]) {
      gaugeSleeveRefs.current[0].position.y = gaugeRatio * 0.24 * (0.25 + 0.75 * liveScale)
    }
    if (gaugeSleeveRefs.current[1]) {
      gaugeSleeveRefs.current[1].position.y = Math.min(1, gaugeRatio * 0.72) * 0.24 * (0.25 + 0.75 * liveScale)
    }
    // Animate rubber V-belt drive ribs cycling between the twin stepped pulleys
    for (let i = 0; i < beltBeadsRef.current.length; i++) {
      const m = beltBeadsRef.current[i]
      if (!m) continue
      const dir = i < 4 ? 1 : -1
      let x = m.position.x + dir * liveOmega * 0.16 * delta
      if (x > 0.78) x = -0.78
      if (x < -0.78) x = 0.78
      m.position.x = x
    }
  })

  const massOffset = Math.max(0.18, Math.min(0.46, 0.14 + (radiusCm / 20) * 0.32))
  const ballR = Math.max(0.062, Math.min(0.105, 0.058 + (massGrams / 200) * 0.044))

  return (
    <group>
      <RubberFeet width={3.0} depth={1.46} radius={0.055} height={0.026} inset={0.14} />

      {/* Chamfered cast-iron laboratory base */}
      <ChamferedBox
        width={3.0}
        height={0.16}
        depth={1.46}
        bevel={0.022}
        position={[0, 0.105, 0]}
        {...MAT.castIron}
      />
      {/* Corner base fastening screws */}
      {[
        [-1.36, 0.58],
        [1.36, 0.58],
        [-1.36, -0.58],
        [1.36, -0.58]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.19, sz]} radius={0.02} />
      ))}

      {/* Endless black rubber V-belt linking the left & right 3-tier tower pulleys + moving belt ribs */}
      {[-0.27, 0.27].map((bz, bi) => (
        <mesh key={bi} position={[0, 0.36, bz]} castShadow>
          <boxGeometry args={[1.64, 0.036, 0.024]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
      ))}
      {Array.from({ length: 8 }).map((_, i) => (
        <mesh
          key={`belt-rib-${i}`}
          ref={(el) => {
            beltBeadsRef.current[i] = el
          }}
          position={[-0.6 + (i % 4) * 0.4, 0.36, i < 4 ? 0.275 : -0.275]}
        >
          <boxGeometry args={[0.045, 0.044, 0.032]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.5} />
        </mesh>
      ))}
      {[-0.82, 0.82].map((px, pi) => (
        <mesh key={pi} position={[px, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.275, 0.018, 8, 28]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
      ))}

      {/* Twin vertical rotating centripetal towers (left & right at x = ±0.82) */}
      {[-0.82, 0.82].map((tx, idx) => {
        // Right tower shows reference scale comparison (half speed tier visual contrast)
        const towerGauge = idx === 0 ? gaugeRatio : Math.min(1, gaugeRatio * 0.72)
        const springLen = Math.max(0.16, 0.36 - towerGauge * 0.15)
        return (
          <group key={idx} position={[tx, 0.185, 0]}>
            {/* Bearing pedestal collar */}
            <mesh position={[0, 0.04, 0]} castShadow>
              <cylinderGeometry args={[0.2, 0.24, 0.08, 20]} />
              <meshStandardMaterial {...MAT.darkSteel} />
            </mesh>

            {/* 3-tier stepped aluminum transmission tower pulley (变速塔轮) */}
            <mesh position={[0, 0.13, 0]} castShadow>
              <cylinderGeometry args={[0.35, 0.35, 0.08, 28]} />
              <meshStandardMaterial {...MAT.brushedAlum} />
            </mesh>
            <mesh position={[0, 0.22, 0]} castShadow>
              <cylinderGeometry args={[0.27, 0.27, 0.08, 28]} />
              <meshStandardMaterial {...MAT.brushedAlum} />
            </mesh>
            <mesh position={[0, 0.31, 0]} castShadow>
              <cylinderGeometry args={[0.19, 0.19, 0.08, 28]} />
              <meshStandardMaterial {...MAT.brushedAlum} />
            </mesh>

            {/* Vertical stainless spindle */}
            <mesh position={[0, 0.78, 0]} castShadow>
              <cylinderGeometry args={[0.048, 0.048, 1.48, 18]} />
              <meshStandardMaterial {...MAT.chrome} />
            </mesh>

            {/* Horizontal anodized-blue slotted radius arm with twin chrome guide rails (spins live!) */}
            <group
              ref={(el) => {
                towerRefs.current[idx] = el
              }}
              position={[0, 0.9, 0]}
            >
              <ChamferedBox
                width={1.18}
                height={0.11}
                depth={0.22}
                bevel={0.014}
                color="#1d4ed8"
                metalness={0.52}
                roughness={0.32}
              />
              {/* End stoppers */}
              {[-0.57, 0.57].map((ex, ei) => (
                <mesh key={ei} position={[ex, 0.08, 0]} castShadow>
                  <boxGeometry args={[0.045, 0.16, 0.2]} />
                  <meshStandardMaterial {...MAT.darkSteel} />
                </mesh>
              ))}
              {/* Twin parallel stainless slider rails */}
              {[-0.075, 0.075].map((rz, ri) => (
                <mesh key={ri} position={[0, 0.11, rz]} rotation={[0, 0, Math.PI / 2]} castShadow>
                  <cylinderGeometry args={[0.014, 0.014, 1.12, 10]} />
                  <meshStandardMaterial {...MAT.chrome} />
                </mesh>
              ))}
              {/* Sliding brass/steel test sphere positioned at configurable radiusCm */}
              <group position={[idx === 0 ? -massOffset : massOffset, 0.11, 0]}>
                <mesh castShadow receiveShadow>
                  <sphereGeometry args={[ballR, 24, 24]} />
                  <meshStandardMaterial {...(idx === 0 ? MAT.brass : MAT.chrome)} />
                </mesh>
                {/* Hinged baffle lever transferring outward force into central spring barrel */}
                <mesh position={[idx === 0 ? ballR + 0.03 : -(ballR + 0.03), 0, 0]}>
                  <boxGeometry args={[0.032, 0.14, 0.14]} />
                  <meshStandardMaterial {...MAT.steel} />
                </mesh>
              </group>
            </group>

            {/* Central spring-loaded graduated force-indicator barrel atop tower */}
            <group position={[0, 1.38, 0]}>
              {/* Internal helical steel compression spring */}
              <HelicalCoil3D
                turns={10}
                radius={0.056}
                length={springLen}
                wireRadius={0.0085}
                axis="y"
                position={[0, -0.16 + springLen / 2, 0]}
                color="#cbd5e1"
                metalness={0.92}
                roughness={0.18}
                tubularSegments={120}
                radialSegments={6}
              />
              {/* Rising graduated yellow-white force indicator plunger sleeve (lifts smoothly with ω²!) */}
              <group
                ref={(el) => {
                  gaugeSleeveRefs.current[idx] = el
                }}
              >
                <mesh position={[0, 0.06, 0]} castShadow>
                  <cylinderGeometry args={[0.064, 0.064, 0.42, 20]} />
                  <meshStandardMaterial color="#facc15" roughness={0.35} metalness={0.15} />
                </mesh>
                {/* Crimson reference ring at top of indicator */}
                <mesh position={[0, 0.26, 0]}>
                  <cylinderGeometry args={[0.068, 0.068, 0.025, 20]} />
                  <meshStandardMaterial color="#dc2626" roughness={0.3} />
                </mesh>
              </group>
              {/* Graduated scale ticks along front of barrel */}
              <GraduatedTicks3D
                length={0.38}
                count={15}
                majorEvery={5}
                midEvery={0}
                tickLength={0.048}
                tickWidth={0.007}
                tickThickness={0.006}
                axis="y"
                spreadAxis="x"
                color="#0f172a"
                majorColor="#dc2626"
                position={[0.01, 0.04, 0.095]}
              />
              {/* Clear acrylic outer force-gauge barrel */}
              <mesh position={[0, 0.04, 0]}>
                <cylinderGeometry args={[0.092, 0.092, 0.5, 24, 1, true]} />
                <meshPhysicalMaterial
                  {...MAT.clearAcrylic}
                  opacity={0.26}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                />
              </mesh>
              {/* Top & bottom anodized aluminum barrel rings */}
              {[-0.21, 0.29].map((ry, ri) => (
                <mesh key={ri} position={[0, ry, 0]}>
                  <cylinderGeometry args={[0.098, 0.098, 0.036, 22]} />
                  <meshStandardMaterial {...MAT.darkSteel} />
                </mesh>
              ))}
            </group>
          </group>
        )
      })}

      {/* Hand-crank flywheel & bevel drive handle aligned to crank port (1.35, 0.70, 0) */}
      <group position={[1.32, 0.44, 0]}>
        {/* Cast bevel gearbox pedestal */}
        <ChamferedBox
          width={0.28}
          height={0.5}
          depth={0.34}
          bevel={0.018}
          position={[0, 0, 0]}
          {...MAT.chassisSlate}
        />
        {/* Rotating hand-crank flywheel + radial crank arm + red grip */}
        <group ref={crankRef} position={[0.16, 0.08, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.26, 0.26, 0.045, 28]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.245, 0.025, 10, 26]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          <mesh position={[0.03, 0.1, 0]} castShadow>
            <boxGeometry args={[0.036, 0.24, 0.055]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          <mesh position={[0.11, 0.18, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.042, 0.038, 0.17, 16]} />
            <meshStandardMaterial {...MAT.redBakelite} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/* ============================================================================
 * 16. 频闪照相机 (StrobeCamera3D)
 *     Matte black high-speed lab camera on mini tripod, stepped multi-element
 *     optical lens barrel with coated glass lens & knurled focus ring aligned
 *     to lens port (0, 0.96, -0.42), top xenon strobe flash w/ Fresnel lens
 * ============================================================================ */

export const StrobeCamera3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const freqHz = Number(instance.params.freqHz ?? 20)
  const enabled = Boolean(instance.params.enabled ?? true)
  const dialAngle = ((freqHz - 5) / 45) * Math.PI * 1.4 - Math.PI * 0.7

  return (
    <group>
      {/* Mini studio tripod with 3 splayed aluminum legs, rubber tips & spreader */}
      <group>
        {/* Central machined tripod crown hub */}
        <mesh position={[0, 0.42, 0]} castShadow>
          <cylinderGeometry args={[0.095, 0.11, 0.09, 18]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {[0, 1, 2].map((leg) => {
          const a = (leg * Math.PI * 2) / 3 + Math.PI / 6
          const footR = 0.42
          const fx = Math.cos(a) * footR
          const fz = Math.sin(a) * footR
          return (
            <group key={leg}>
              {/* Splayed brushed-aluminum tubular leg */}
              <group position={[fx * 0.5, 0.215, fz * 0.5]} rotation={[0, -a, 0]}>
                <mesh rotation={[0, 0, Math.PI / 4]} castShadow>
                  <cylinderGeometry args={[0.022, 0.028, 0.59, 12]} />
                  <meshStandardMaterial {...MAT.brushedAlum} />
                </mesh>
                {/* Knurled brass mid-leg lock collar */}
                <mesh rotation={[0, 0, Math.PI / 4]}>
                  <cylinderGeometry args={[0.032, 0.032, 0.05, 14]} />
                  <meshStandardMaterial {...MAT.brass} />
                </mesh>
              </group>
              {/* Rubber tripod foot tip resting flush at y = 0 */}
              <mesh position={[fx, 0.024, fz]} castShadow>
                <sphereGeometry args={[0.032, 12, 12]} />
                <meshStandardMaterial {...MAT.rubber} />
              </mesh>
              {/* Inner center spreader brace strut */}
              <mesh position={[fx * 0.26, 0.2, fz * 0.26]} rotation={[0, -a, Math.PI / 2]}>
                <cylinderGeometry args={[0.011, 0.011, 0.22, 8]} />
                <meshStandardMaterial {...MAT.darkSteel} />
              </mesh>
            </group>
          )
        })}

        {/* Chrome center elevator column + pan/tilt head */}
        <mesh position={[0, 0.54, 0]} castShadow>
          <cylinderGeometry args={[0.044, 0.044, 0.36, 16]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <ChamferedBox
          width={0.28}
          height={0.08}
          depth={0.24}
          bevel={0.012}
          position={[0, 0.68, 0]}
          {...MAT.darkSteel}
        />
        <BrassThumbscrew
          position={[0.14, 0.68, 0]}
          rotation={[0, 0, -Math.PI / 2]}
          shaftLen={0.07}
          headRadius={0.034}
          headLen={0.042}
        />
      </group>

      {/* Matte black magnesium-alloy high-speed camera body centered at (0, 0.96, 0) */}
      <group position={[0, 0.96, 0]}>
        <ChamferedBox
          width={0.9}
          height={0.5}
          depth={0.46}
          bevel={0.026}
          {...MAT.bakelite}
        />
        {/* Textured ergonomic right handgrip */}
        <ChamferedBox
          width={0.18}
          height={0.46}
          depth={0.5}
          bevel={0.022}
          position={[0.37, -0.01, -0.03]}
          {...MAT.rubber}
        />
        {/* Frequency control rotary dial & red tally status LED on top deck */}
        <RotaryKnob3D
          position={[0.25, 0.25, 0.04]}
          radius={0.075}
          height={0.065}
          angleRad={dialAngle}
          ticks={7}
        />
        <mesh position={[-0.32, 0.16, -0.235]}>
          <sphereGeometry args={[0.024, 12, 12]} />
          <meshStandardMaterial
            color={enabled ? '#ef4444' : '#334155'}
            emissive={enabled ? '#ef4444' : '#000000'}
            emissiveIntensity={enabled ? 2.2 : 0}
          />
        </mesh>

        {/* Rear live Hz readout display facing +Z */}
        <SevenSegmentDisplay3D
          value={`${freqHz}H`}
          position={[-0.08, -0.02, 0.235]}
          bezelWidth={0.44}
          bezelHeight={0.18}
          color="#38bdf8"
        />

        {/* Stepped multi-element optical lens barrel pointing -Z to lens port (0, 0.96, -0.42) */}
        <group position={[0, 0, -0.23]} rotation={[Math.PI / 2, 0, 0]}>
          {/* Bayonet mount flange */}
          <mesh position={[0, -0.02, 0]} castShadow>
            <cylinderGeometry args={[0.215, 0.225, 0.045, 28]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          {/* Main anodized barrel */}
          <mesh position={[0, -0.095, 0]} castShadow>
            <cylinderGeometry args={[0.195, 0.205, 0.13, 28]} />
            <meshStandardMaterial color="#18202c" metalness={0.55} roughness={0.34} />
          </mesh>
          {/* Knurled focus ring ribs */}
          {Array.from({ length: 16 }).map((_, k) => {
            const a = (k * Math.PI * 2) / 16
            return (
              <mesh key={k} position={[Math.cos(a) * 0.202, -0.1, Math.sin(a) * 0.202]} rotation={[0, -a, 0]}>
                <boxGeometry args={[0.012, 0.085, 0.012]} />
                <meshStandardMaterial {...MAT.rubber} />
              </mesh>
            )
          })}
          {/* Fine anodized red optical accent ring + outer lens hood */}
          <mesh position={[0, -0.158, 0]}>
            <cylinderGeometry args={[0.198, 0.198, 0.014, 28]} />
            <meshStandardMaterial color="#dc2626" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.195, 0]} castShadow>
            <cylinderGeometry args={[0.186, 0.194, 0.068, 28, 1, true]} />
            <meshStandardMaterial color="#0f172a" roughness={0.45} side={THREE.DoubleSide} />
          </mesh>
          {/* Recessed coated convex optical glass front element bulging outward to lens port z = -0.42 */}
          <mesh position={[0, -0.03, 0]}>
            <sphereGeometry args={[0.165, 24, 16, 0, Math.PI * 2, Math.PI - Math.PI * 0.36, Math.PI * 0.36]} />
            <meshPhysicalMaterial
              {...MAT.opticalGlass}
              color="#93c5fd"
              opacity={0.62}
              roughness={0.03}
              clearcoat={1}
            />
          </mesh>
          {/* Deep dark optical aperture baffle behind glass */}
          <mesh position={[0, -0.155, 0]}>
            <cylinderGeometry args={[0.145, 0.145, 0.01, 24]} />
            <meshStandardMaterial color="#030712" roughness={0.9} />
          </mesh>
        </group>

        {/* Top xenon strobe flash unit with curved reflector & translucent ribbed Fresnel lens */}
        <group position={[0, 0.36, -0.02]}>
          {/* Hot-shoe neck */}
          <mesh position={[0, -0.09, 0]} castShadow>
            <boxGeometry args={[0.2, 0.07, 0.18]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
          {/* Matte-black xenon flash housing */}
          <ChamferedBox
            width={0.54}
            height={0.21}
            depth={0.34}
            bevel={0.018}
            {...MAT.bakelite}
          />
          {/* Internal chrome parabolic reflector & glowing xenon flash tube */}
          <mesh position={[0, 0, -0.13]}>
            <boxGeometry args={[0.42, 0.13, 0.04]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          <mesh position={[0, 0, -0.155]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 0.36, 12]} />
            <meshStandardMaterial
              color="#f8fafc"
              emissive={enabled ? '#e0f2fe' : '#000000'}
              emissiveIntensity={enabled ? 2.4 : 0}
            />
          </mesh>
          {/* Translucent ribbed Fresnel flash lens facing -Z */}
          <mesh position={[0, 0, -0.175]}>
            <boxGeometry args={[0.45, 0.155, 0.018]} />
            <meshPhysicalMaterial
              {...MAT.clearAcrylic}
              color={enabled ? '#f0f9ff' : '#cbd5e1'}
              opacity={enabled ? 0.56 : 0.34}
              emissive={enabled ? '#bae6fd' : '#000000'}
              emissiveIntensity={enabled ? 0.55 : 0}
            />
          </mesh>
          {/* Vertical Fresnel prism ribs */}
          {[-0.16, -0.08, 0, 0.08, 0.16].map((fx, fi) => (
            <mesh key={fi} position={[fx, 0, -0.186]}>
              <boxGeometry args={[0.01, 0.15, 0.008]} />
              <meshStandardMaterial color="#e2e8f0" transparent opacity={0.45} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  )
}

/* ============================================================================
 * 17. 力的合成图板 (RubberBandBoard3D)
 *     Chamfered wooden force-synthesis board with pinned ivory paper sheet,
 *     4 corner metal binder clips, top brass fixing pin & dual translucent latex
 *     rubber bands coupled to chrome pull rings at ring-a / ring-b (±0.50, 0.22, 0.60)
 * ============================================================================ */

export const RubberBandBoard3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const angleBetweenDeg = Number(simOutput?.coupledAngleDeg ?? instance.params.angleBetweenDeg ?? 60)
  const f1N = Number(simOutput?.coupledF1N ?? instance.params.f1N ?? 2.0)
  const f2N = Number(simOutput?.coupledF2N ?? instance.params.f2N ?? 2.0)
  const scaleALocal = simOutput?.scaleALocalXY as { x: number; y: number } | undefined
  const scaleBLocal = simOutput?.scaleBLocalXY as { x: number; y: number } | undefined
  const isCoupled = Boolean(scaleALocal)
  const simStatus = useLabStore((s) => s.simStatus)
  const vecGroupRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (!vecGroupRef.current) return
    const pulse = simStatus === 'running' ? 1 + 0.045 * Math.sin(clock.getElapsedTime() * 4.5) : 1
    vecGroupRef.current.scale.set(1, 1, pulse)
  })

  // Parallelogram vector coordinates on white drawing paper (scale: 0.24u per Newton, clamped neatly to paper)
  const vScale = 0.24
  let v1x = 0
  let v1z = 0
  let v2x = 0
  let v2z = 0
  if (scaleALocal) {
    const l1 = Math.max(1, Math.hypot(scaleALocal.x, scaleALocal.y))
    const len1 = Math.min(0.92, f1N * vScale)
    v1x = (scaleALocal.x / l1) * len1
    v1z = (scaleALocal.y / l1) * len1
    if (scaleBLocal && f2N > 0.05) {
      const l2 = Math.max(1, Math.hypot(scaleBLocal.x, scaleBLocal.y))
      const len2 = Math.min(0.92, f2N * vScale)
      v2x = (scaleBLocal.x / l2) * len2
      v2z = (scaleBLocal.y / l2) * len2
    }
  } else {
    const halfAngle = (Math.max(15, Math.min(150, angleBetweenDeg)) * Math.PI) / 360
    v1x = -Math.sin(halfAngle) * f1N * 0.22
    v1z = Math.cos(halfAngle) * f1N * 0.22
    v2x = Math.sin(halfAngle) * f2N * 0.22
    v2z = Math.cos(halfAngle) * f2N * 0.22
  }
  const rx = v1x + v2x
  const rz = v1z + v2z
  const resLen = Math.hypot(rx, rz)
  const resYaw = Math.atan2(rx, rz)
  const f1Len = Math.hypot(v1x, v1z)
  const f2Len = Math.hypot(v2x, v2z)
  const hasF2 = f2Len > 0.04

  // When live spring scales are coupled, anchor node O strictly at board center (0, 0) matching mounting.ts!
  const halfRad = (Math.max(25, Math.min(145, angleBetweenDeg)) * Math.PI) / 360
  const dz = Math.min(0.82, Math.max(0.16, 0.5 / Math.tan(halfRad)))
  const nodeZ = isCoupled ? 0 : Math.max(-0.22, Math.min(0.44, 0.6 - dz))
  const pinZ = -0.82
  const bandY = 0.205

  // Main upper rubber band span from pinZ to nodeZ
  const stemLen = Math.max(0.2, nodeZ - pinZ)
  const stemCenterZ = (pinZ + nodeZ) / 2

  // Left & right pull spans from (0, nodeZ) to (±0.50, 0.60)
  const pullDx = 0.5
  const pullDz = 0.6 - nodeZ
  const pullLen = Math.hypot(pullDx, pullDz)
  const pullYaw = Math.atan2(pullDx, pullDz)

  return (
    <group>
      <RubberFeet width={3.2} depth={2.4} radius={0.055} height={0.024} inset={0.14} />

      {/* Chamfered hardwood force-synthesis board (32 × 24 × 1.6 cm) */}
      <ChamferedBox
        width={3.2}
        height={0.16}
        depth={2.4}
        bevel={0.022}
        position={[0, 0.104, 0]}
        color="#c69560"
        metalness={0.04}
        roughness={0.56}
      />

      {/* Pinned ivory drawing paper sheet */}
      <mesh position={[0, 0.188, 0]} receiveShadow>
        <boxGeometry args={[2.86, 0.012, 2.04]} />
        <meshStandardMaterial color="#fbfaf5" roughness={0.88} metalness={0.01} />
      </mesh>

      {/* Node O reference crosshairs & circle embossed flush on paper */}
      <group position={[0, 0.196, nodeZ]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.048, 0.06, 24]} />
          <meshStandardMaterial color="#dc2626" roughness={0.5} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.16, 0.004, 0.009]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
        <mesh>
          <boxGeometry args={[0.009, 0.004, 0.16]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
      </group>

      {/* 4 corner metal spring binder clips clamping paper sheet to wooden board */}
      {[
        [-1.4, -0.98, Math.PI * 0.25],
        [1.4, -0.98, -Math.PI * 0.25],
        [-1.4, 0.98, Math.PI * 0.75],
        [1.4, 0.98, -Math.PI * 0.75]
      ].map(([cx, cz, ry], ci) => (
        <group key={ci} position={[cx, 0.205, cz]} rotation={[0, ry, 0]}>
          {/* Folded matte-black spring-steel clip body */}
          <mesh castShadow>
            <boxGeometry args={[0.16, 0.036, 0.12]} />
            <meshStandardMaterial {...MAT.bakelite} />
          </mesh>
          {/* Twin folded chrome wire clip handles */}
          <mesh position={[0, 0.02, -0.075]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.048, 0.007, 8, 16, Math.PI]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
        </group>
      ))}

      {/* Top lathe-turned brass fixing thumbtack pin at (0, 0.21, -0.82) */}
      <group position={[0, 0.195, pinZ]}>
        <mesh position={[0, 0.02, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 0.045, 14]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0.048, 0]} castShadow>
          <cylinderGeometry args={[0.068, 0.074, 0.024, 20]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <sphereGeometry args={[0.042, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>

      {/* Twin-strand translucent amber latex rubber band from brass pin to node O */}
      {[-0.016, 0.016].map((rx, ri) => (
        <mesh key={ri} position={[rx, bandY, stemCenterZ]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.013, 0.013, stemLen, 10]} />
          <meshPhysicalMaterial
            color="#f59e0b"
            transparent
            opacity={0.78}
            roughness={0.38}
            metalness={0.02}
            clearcoat={0.35}
          />
        </mesh>
      ))}
      {/* Brass knot ferrule at node O uniting rubber band & dual pull loops */}
      <mesh position={[0, bandY, nodeZ]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.026, 14]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Live Glowing 3D Force Parallelogram Diagram (F₁, F₂ & Resultant F) embossed above node O */}
      <group ref={vecGroupRef} position={[0, 0.214, nodeZ]}>
        {/* Component vector F₁ (cobalt blue arrow) */}
        {f1Len > 0.04 && (
          <>
            <mesh
              position={[v1x / 2, 0, v1z / 2]}
              rotation={[Math.PI / 2, 0, -Math.atan2(v1x, v1z)]}
            >
              <cylinderGeometry args={[0.015, 0.015, f1Len, 10]} />
              <meshStandardMaterial color="#2563eb" emissive="#2563eb" emissiveIntensity={0.5} />
            </mesh>
            <mesh position={[v1x, 0, v1z]} rotation={[Math.PI / 2, 0, -Math.atan2(v1x, v1z)]}>
              <coneGeometry args={[0.034, 0.085, 12]} />
              <meshStandardMaterial color="#2563eb" emissive="#2563eb" emissiveIntensity={0.55} />
            </mesh>
          </>
        )}
        {/* Component vector F₂ (emerald green arrow) & Parallelogram completion edges */}
        {hasF2 && (
          <>
            <mesh
              position={[v2x / 2, 0, v2z / 2]}
              rotation={[Math.PI / 2, 0, -Math.atan2(v2x, v2z)]}
            >
              <cylinderGeometry args={[0.015, 0.015, f2Len, 10]} />
              <meshStandardMaterial color="#059669" emissive="#059669" emissiveIntensity={0.5} />
            </mesh>
            <mesh position={[v2x, 0, v2z]} rotation={[Math.PI / 2, 0, -Math.atan2(v2x, v2z)]}>
              <coneGeometry args={[0.034, 0.085, 12]} />
              <meshStandardMaterial color="#059669" emissive="#059669" emissiveIntensity={0.55} />
            </mesh>
            {/* Parallelogram completion edges */}
            <mesh
              position={[v1x + v2x / 2, -0.004, v1z + v2z / 2]}
              rotation={[Math.PI / 2, 0, -Math.atan2(v2x, v2z)]}
            >
              <cylinderGeometry args={[0.008, 0.008, f2Len, 8]} />
              <meshBasicMaterial color="#64748b" transparent opacity={0.78} />
            </mesh>
            <mesh
              position={[v2x + v1x / 2, -0.004, v2z + v1z / 2]}
              rotation={[Math.PI / 2, 0, -Math.atan2(v1x, v1z)]}
            >
              <cylinderGeometry args={[0.008, 0.008, f1Len, 8]} />
              <meshBasicMaterial color="#64748b" transparent opacity={0.78} />
            </mesh>
          </>
        )}
        {/* Resultant diagonal F_合 (vivid crimson arrow) */}
        {resLen > 0.04 && (
          <>
            <mesh position={[rx / 2, 0.005, rz / 2]} rotation={[Math.PI / 2, 0, -resYaw]}>
              <cylinderGeometry args={[0.019, 0.019, Math.max(0.08, resLen), 12]} />
              <meshStandardMaterial color="#dc2626" emissive="#ef4444" emissiveIntensity={0.75} />
            </mesh>
            <mesh position={[rx, 0.005, rz]} rotation={[Math.PI / 2, 0, -resYaw]}>
              <coneGeometry args={[0.046, 0.115, 12]} />
              <meshStandardMaterial color="#dc2626" emissive="#ef4444" emissiveIntensity={0.8} />
            </mesh>
          </>
        )}
      </group>

      {/* Standalone preview pull rings (hidden when real live Spring Scales are coupled via taut cords) */}
      {!isCoupled &&
        [-1, 1].map((side) => (
          <group key={side}>
            <mesh
              position={[(side * pullDx) / 2, bandY, nodeZ + pullDz / 2]}
              rotation={[Math.PI / 2, 0, -side * pullYaw]}
              castShadow
            >
              <cylinderGeometry args={[0.011, 0.011, pullLen, 10]} />
              <meshPhysicalMaterial
                color="#fbbf24"
                transparent
                opacity={0.8}
                roughness={0.4}
                metalness={0.02}
              />
            </mesh>
            {/* Chrome pull ring anchored strictly at ring-a / ring-b port (±0.50, 0.22, 0.60) */}
            <mesh position={[side * 0.5, 0.215, 0.6]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <torusGeometry args={[0.055, 0.013, 10, 22]} />
              <meshStandardMaterial {...MAT.chrome} />
            </mesh>
          </group>
        ))}
    </group>
  )
}

/* ============================================================================
 * 18. 打点计时器纸带 (PaperTape3D)
 *     1.8cm wide cream laboratory paper ribbon dynamically spanning from the
 *     ticker timer anvil to the cart rear clamp, showing real 3D punched 50Hz
 *     carbon/spark ink dots and textbook 5-interval crimson counting points!
 * ============================================================================ */

export const PaperTape3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const defaultLenCm = Math.max(12, Math.min(80, Number(instance.params.lengthCm ?? 32)))
  const detached = Boolean(instance.params.detached ?? false)
  const liveDots = Array.isArray(simOutput?.dotsCm) ? (simOutput!.dotsCm as number[]) : []
  const savedDots = useMemo(
    () => parsePaperTapeDotsCsv(instance.params.recordedDotsCsv),
    [instance.params.recordedDotsCsv]
  )
  const dotsCm = liveDots.length > 0 ? liveDots : savedDots
  const maxDotCm = dotsCm.length > 0 ? dotsCm[dotsCm.length - 1] : 0
  const spanCm = detached
    ? Math.max(20, maxDotCm + 5, defaultLenCm)
    : Math.max(6, Number(simOutput?.tapeSpanCm ?? defaultLenCm))
  const spanU = spanCm * 0.1
  const halfU = spanU / 2

  return (
    <group>
      {/* Generous invisible selection hitbox so tapping/clicking thin paper tape on track never misses */}
      <mesh position={[0, 0.035, 0]}>
        <boxGeometry args={[spanU, 0.075, 0.34]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Cream matte lab ticker-paper ribbon (1.8 cm wide) */}
      <mesh position={[0, 0.006, 0]} receiveShadow castShadow>
        <boxGeometry args={[spanU, 0.009, 0.18]} />
        <meshStandardMaterial color="#fef9ec" roughness={0.86} metalness={0.02} />
      </mesh>

      {/* Subtle printed centerline reference guide */}
      <mesh position={[0, 0.0112, 0]}>
        <boxGeometry args={[spanU - 0.04, 0.001, 0.006]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.9} />
      </mesh>

      {/* Rolled paper supply curl trailing behind the ticker-timer entrance (-X end) when threaded */}
      {!detached && (
        <group position={[-halfU - 0.06, 0.048, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.048, 0.048, 0.182, 20, 1, true]} />
            <meshStandardMaterial color="#f5eedc" roughness={0.86} side={THREE.DoubleSide} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.026, 0.026, 0.184, 16]} />
            <meshStandardMaterial color="#e2d9c3" roughness={0.9} />
          </mesh>
        </group>
      )}

      {/* Brass cart-clamp tab at the leading (+X) end */}
      <mesh position={[halfU - 0.02, 0.014, 0]}>
        <boxGeometry args={[0.045, 0.014, 0.186]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Real 3D punched 50Hz carbon/spark ink dots (left-to-right when detached beside ruler; anvil-aligned when threaded) */}
      {dotsCm.map((dCm, idx) => {
        const localX = detached
          ? -halfU + 0.2 + dCm * 0.1
          : -halfU + 0.06 + (maxDotCm - dCm) * 0.1
        if (localX > halfU - 0.04 || localX < -halfU + 0.03) return null
        const isCountingPoint = idx % 5 === 0
        return (
          <group key={idx} position={[localX, 0.012, 0]}>
            <mesh>
              <cylinderGeometry
                args={[isCountingPoint ? 0.016 : 0.0105, isCountingPoint ? 0.016 : 0.0105, 0.004, 10]}
              />
              <meshStandardMaterial
                color={isCountingPoint ? '#dc2626' : '#312e81'}
                roughness={0.5}
              />
            </mesh>
            {isCountingPoint && (
              <mesh position={[0, 0.001, 0]}>
                <boxGeometry args={[0.008, 0.003, 0.14]} />
                <meshStandardMaterial color="#ef4444" roughness={0.5} />
              </mesh>
            )}
          </group>
        )
      })}
    </group>
  )
}
