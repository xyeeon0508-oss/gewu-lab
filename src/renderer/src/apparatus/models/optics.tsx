import React, { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Apparatus3DRenderProps } from '@renderer/core/types'
import { wavelengthToHex } from '@renderer/engines/optics/spectrum'
import {
  ChamferedBox,
  GraduatedTicks3D,
  MAT,
  OpticalHolder3D,
  RotaryKnob3D,
  RubberFeet,
  SlottedScrew,
  ToggleSwitch3D,
  usePartDrag
} from './shared/HardwareParts'

/** Unified optical bench beam axis height: 3.6 cm = 36 px = 0.36 Three.js units */
const OPTICAL_Z = 0.36

/* ============================================================================
 * Shared Precision Lens Cell Ring (Knurled Anodized Barrel + Retaining Collar)
 * ============================================================================ */

const LensCellRing: React.FC<{
  innerRadius?: number
  outerRadius?: number
  depth?: number
  centerY?: number
  accentColor?: string
}> = ({ innerRadius = 0.25, outerRadius = 0.274, depth = 0.088, centerY = OPTICAL_Z, accentColor = '#d4a23a' }) => {
  const knurlCount = Math.min(48, Math.max(18, Math.round(outerRadius * 105)))
  return (
    <group position={[0, centerY, 0]}>
      {/* Main machined black anodized cylindrical cell barrel */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[outerRadius, outerRadius, depth, 40, 1, true]} />
        <meshStandardMaterial color="#181f2a" metalness={0.72} roughness={0.28} side={THREE.DoubleSide} />
      </mesh>
      {/* Front & rear machined stepped bezel faces */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[(side * depth) / 2, 0, 0]} rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
          <ringGeometry args={[innerRadius, outerRadius, 40]} />
          <meshStandardMaterial color="#1e293b" metalness={0.76} roughness={0.26} />
        </mesh>
      ))}
      {/* Inner recessed matte anti-reflection retaining sleeve */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[innerRadius, innerRadius, depth * 0.92, 36, 1, true]} />
        <meshStandardMaterial color="#0b0f17" metalness={0.2} roughness={0.85} side={THREE.BackSide} />
      </mesh>
      {/* Front threaded identification / brass retaining ring */}
      <mesh position={[depth * 0.505, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[innerRadius + 0.008, 0.006, 10, 40]} />
        <meshStandardMaterial color={accentColor} metalness={0.86} roughness={0.22} />
      </mesh>
      {/* Rear brushed lip ring */}
      <mesh position={[-depth * 0.505, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[outerRadius - 0.004, 0.006, 8, 40]} />
        <meshStandardMaterial {...MAT.darkSteel} />
      </mesh>
      {/* Knurled outer grip ribs */}
      {Array.from({ length: knurlCount }).map((_, i) => {
        const a = (i / knurlCount) * Math.PI * 2
        return (
          <mesh
            key={i}
            position={[0, Math.sin(a) * (outerRadius + 0.002), Math.cos(a) * (outerRadius + 0.002)]}
            rotation={[a, 0, 0]}
          >
            <boxGeometry args={[depth * 0.62, 0.008, 0.007]} />
            <meshStandardMaterial color="#273244" metalness={0.68} roughness={0.34} />
          </mesh>
        )
      })}
      {/* Bottom threaded mounting boss connecting cleanly to OpticalHolder3D post */}
      <mesh position={[0, -(outerRadius + 0.008), 0]} castShadow>
        <cylinderGeometry args={[0.036, 0.032, 0.044, 16]} />
        <meshStandardMaterial {...MAT.darkSteel} />
      </mesh>
    </group>
  )
}

/** Grounded optical stand whose chrome post automatically adapts to any element bottom height */
const AdaptiveOpticalStand: React.FC<{
  bottomY: number
  baseWidth?: number
  baseDepth?: number
}> = ({ bottomY, baseWidth = 0.56, baseDepth = 0.88 }) => {
  const scale = 0.64
  const postHeightUnscaled = Math.max(0.06, (bottomY - 0.068) / scale)
  return (
    <group scale={scale}>
      <OpticalHolder3D height={postHeightUnscaled} baseWidth={baseWidth} baseDepth={baseDepth} />
    </group>
  )
}

/* ============================================================================
 * 1. 半导体激光器 (LaserPointer3D) — Aperture exactly at [0.72, 0.36, 0]
 * ============================================================================ */

export const LaserPointer3D: React.FC<Apparatus3DRenderProps> = ({ instance, onParamChange }) => {
  const wl = Number(instance.params.wavelengthNm ?? 650)
  const on = Boolean(instance.params.beamOn ?? true)
  const color = wavelengthToHex(wl)

  return (
    <group>
      <RubberFeet width={0.94} depth={0.56} radius={0.038} height={0.022} inset={0.09} />

      {/* Weighted machined base plate */}
      <ChamferedBox
        width={0.94}
        height={0.088}
        depth={0.56}
        bevel={0.014}
        position={[0, 0.064, 0]}
        color="#1d2533"
        metalness={0.52}
        roughness={0.38}
      />

      {/* Base corner hex/slotted bolts */}
      {[
        [-0.38, -0.2],
        [0.38, -0.2],
        [-0.38, 0.2],
        [0.38, 0.2]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.112, sz]} radius={0.018} />
      ))}

      {/* Power toggle switch with live LED on side of base deck — tap directly to turn beam on/off */}
      <ToggleSwitch3D
        position={[-0.24, 0.108, 0.16]}
        rotation={[0, -Math.PI / 2, 0]}
        on={on}
        scale={0.65}
        onToggle={() => onParamChange?.('beamOn', !on, true)}
      />

      {/* Heavy dual-pillar optical cradle with brass elevation thumbscrews */}
      {[-0.26, 0.26].map((px, idx) => (
        <group key={idx} position={[px, 0, 0]}>
          {/* Lower pedestal flange */}
          <mesh position={[0, 0.135, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.078, 0.056, 18]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
          {/* Vertical stainless elevation column */}
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.034, 0.034, 0.14, 16]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          {/* Split U-cradle clamp block around barrel */}
          <mesh position={[0, OPTICAL_Z - 0.06, 0]} castShadow>
            <boxGeometry args={[0.11, 0.12, 0.22]} />
            <meshStandardMaterial color="#253042" metalness={0.62} roughness={0.32} />
          </mesh>
          {/* Upper retaining ring strap */}
          <mesh position={[0, OPTICAL_Z, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[0.098, 0.016, 10, 24]} />
            <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.28} />
          </mesh>
          {/* Knurled brass elevation & clamp thumbscrews */}
          <mesh position={[0, 0.21, 0.066]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.026, 0.026, 0.075, 14]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          <mesh position={[0, OPTICAL_Z + 0.118, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.032, 14]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        </group>
      ))}

      {/* Precision black anodized cylindrical laser barrel centered at OPTICAL_Z */}
      <mesh position={[0.04, OPTICAL_Z, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.084, 0.084, 1.14, 28]} />
        <meshStandardMaterial color="#111827" metalness={0.72} roughness={0.26} />
      </mesh>

      {/* Rear machined tailcap + strain relief collar */}
      <mesh position={[-0.555, OPTICAL_Z, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.078, 0.084, 0.06, 22]} />
        <meshStandardMaterial {...MAT.darkSteel} />
      </mesh>
      <mesh position={[-0.598, OPTICAL_Z, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.042, 0.045, 14]} />
        <meshStandardMaterial {...MAT.rubber} />
      </mesh>

      {/* Machined aluminum cooling fin rings along mid-barrel */}
      {[-0.12, -0.06, 0, 0.06, 0.12].map((fx, i) => (
        <mesh key={i} position={[fx, OPTICAL_Z, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.098, 0.098, 0.02, 28]} />
          <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.24} />
        </mesh>
      ))}

      {/* Wavelength laser-warning accent band */}
      <mesh position={[0.45, OPTICAL_Z, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.087, 0.087, 0.032, 24]} />
        <meshStandardMaterial color="#eab308" metalness={0.45} roughness={0.35} />
      </mesh>

      {/* Machined brass front aperture collar + stepped focusing bezel */}
      <mesh position={[0.635, OPTICAL_Z, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.074, 0.086, 0.075, 24]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0.692, OPTICAL_Z, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.056, 0.072, 0.046, 24]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Dark recessed aperture cavity */}
      <mesh position={[0.712, OPTICAL_Z, 0]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[0.042, 20]} />
        <meshStandardMaterial color="#090d14" roughness={0.9} />
      </mesh>

      {/* Internal recessed optical collimator lens */}
      <mesh position={[0.715, OPTICAL_Z, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.036, 0.036, 0.008, 20]} />
        <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.5} />
      </mesh>

      {/* Glowing semiconductor diode beam emission core at exact port [0.72, 0.36, 0] */}
      <mesh position={[0.72, OPTICAL_Z, 0]}>
        <sphereGeometry args={[on ? 0.03 : 0.018, 16, 16]} />
        <meshStandardMaterial
          color={on ? color : '#334155'}
          emissive={on ? color : '#000000'}
          emissiveIntensity={on ? 3.4 : 0}
          roughness={0.2}
        />
      </mesh>
    </group>
  )
}

/* ============================================================================
 * 2. 矩形玻璃砖 (GlassBlock3D) — Exact 1.00 × 0.56 × 0.52 for raytracer.ts
 * ============================================================================ */

export const GlassBlock3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const n = Number(instance.params.refractiveIndex ?? 1.52)
  const w = Math.max(0.4, Number(instance.params.widthCm ?? 10) * 0.1)
  const d = Math.max(0.2, Number(instance.params.depthCm ?? 5.2) * 0.1)
  const h = Math.max(0.42, Number(instance.params.heightCm ?? 5.6) * 0.1)

  const blockGeo = useMemo(() => {
    const b = Math.min(0.01, w * 0.04, d * 0.04, h * 0.04)
    const hw = w / 2 - b
    const hd = d / 2 - b
    const r = Math.min(0.006, hw * 0.2, hd * 0.2)

    const shape = new THREE.Shape()
    shape.moveTo(-hw + r, -hd)
    shape.lineTo(hw - r, -hd)
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r)
    shape.lineTo(hw, hd - r)
    shape.quadraticCurveTo(hw, hd, hw - r, hd)
    shape.lineTo(-hw + r, hd)
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r)
    shape.lineTo(-hw, -hd + r)
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd)

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: h - b * 2,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 3,
      curveSegments: 4
    })
    g.rotateX(Math.PI / 2)
    g.translate(0, h - b, 0)
    g.computeVertexNormals()
    return g
  }, [w, d, h])

  useEffect(() => () => blockGeo.dispose(), [blockGeo])

  const hx = w / 2 - 0.005
  const hz = d / 2 - 0.005

  return (
    <group>
      {/* Clear optical crown/flint glass beveled solid body matching exact cm params */}
      <mesh geometry={blockGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#e0f2fe"
          transparent
          opacity={0.34}
          roughness={0.03}
          metalness={0.04}
          ior={n}
          clearcoat={1}
          clearcoatRoughness={0.03}
        />
      </mesh>

      {/* Ground frosted bottom handling face (sits flush at y = 0.008) */}
      <mesh position={[0, 0.008, 0]}>
        <boxGeometry args={[Math.max(0.1, w - 0.028), 0.014, Math.max(0.1, d - 0.028)]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.44} roughness={0.62} metalness={0.02} />
      </mesh>

      {/* Subtle frosted top handling face */}
      <mesh position={[0, h - 0.007, 0]}>
        <boxGeometry args={[Math.max(0.1, w - 0.028), 0.01, Math.max(0.1, d - 0.028)]} />
        <meshStandardMaterial color="#e0f2fe" transparent opacity={0.36} roughness={0.55} />
      </mesh>

      {/* Crisp translucent optical-edge highlight strips so block silhouette reads clearly in dark room */}
      {[0.016, h - 0.012].map((ey, yi) => (
        <group key={yi} position={[0, ey, 0]}>
          {[-hz, hz].map((ez, zi) => (
            <mesh key={`x-${zi}`} position={[0, 0, ez]}>
              <boxGeometry args={[Math.max(0.1, w - 0.012), 0.006, 0.006]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={0.55} />
            </mesh>
          ))}
          {[-hx, hx].map((ex, xi) => (
            <mesh key={`z-${xi}`} position={[ex, 0, 0]}>
              <boxGeometry args={[0.006, 0.006, Math.max(0.1, d - 0.012)]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={0.55} />
            </mesh>
          ))}
        </group>
      ))}
      {[
        [-hx, -hz],
        [hx, -hz],
        [-hx, hz],
        [hx, hz]
      ].map(([cx, cz], i) => (
        <mesh key={i} position={[cx, h / 2, cz]}>
          <boxGeometry args={[0.006, Math.max(0.1, h - 0.028), 0.006]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={0.45} />
        </mesh>
      ))}
    </group>
  )
}

/* ============================================================================
 * 3. 等边三棱镜 (GlassPrism3D) — Adjustable side length & height matching raytracer.ts
 * ============================================================================ */

export const GlassPrism3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const n = Number(instance.params.refractiveIndex ?? 1.62)
  const outerR =
    instance.params.sideCm !== undefined
      ? Math.max(0.18, (Number(instance.params.sideCm) / Math.sqrt(3)) * 0.1)
      : 0.38
  const glassH = Math.max(0.42, Number(instance.params.heightCm ?? 6.0) * 0.1)
  const baseY = 0.064

  const prismGeo = useMemo(() => {
    const b = Math.min(0.01, outerR * 0.03)
    const innerR = outerR - b * 2

    const shape = new THREE.Shape()
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 3
      const vx = Math.cos(a) * innerR
      const vy = Math.sin(a) * innerR
      if (k === 0) shape.moveTo(vx, vy)
      else shape.lineTo(vx, vy)
    }
    shape.closePath()

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: glassH - b * 2,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 3
    })
    g.rotateX(Math.PI / 2)
    g.translate(0, baseY + glassH - b, 0)
    g.computeVertexNormals()
    return g
  }, [outerR, glassH])

  useEffect(() => () => prismGeo.dispose(), [prismGeo])

  const vertices = useMemo(
    () =>
      [0, 1, 2].map((k) => {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / 3
        return { x: Math.cos(a) * outerR, z: Math.sin(a) * outerR, a }
      }),
    [outerR]
  )

  const stageR = outerR + 0.045

  return (
    <group>
      {/* 3 brass leveling feet (120° spaced) */}
      {[0, 1, 2].map((k) => {
        const a = Math.PI / 6 + (k * Math.PI * 2) / 3
        const fx = Math.cos(a) * (outerR * 0.9)
        const fz = Math.sin(a) * (outerR * 0.9)
        return (
          <group key={k} position={[fx, 0, fz]}>
            <mesh position={[0, 0.005, 0]}>
              <cylinderGeometry args={[0.044, 0.048, 0.01, 14]} />
              <meshStandardMaterial {...MAT.rubber} />
            </mesh>
            <mesh position={[0, 0.02, 0]} castShadow>
              <cylinderGeometry args={[0.036, 0.042, 0.02, 16]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
          </group>
        )
      })}

      {/* Slim rotatable dark-anodized circular prism stage plate */}
      <mesh position={[0, 0.044, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[stageR, stageR + 0.015, 0.04, 36]} />
        <meshStandardMaterial color="#1b2330" metalness={0.62} roughness={0.34} />
      </mesh>
      {/* Brushed aluminum bevel collar ring */}
      <mesh position={[0, 0.064, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[stageR - 0.01, 0.008, 8, 36]} />
        <meshStandardMaterial {...MAT.brushedAlum} />
      </mesh>

      {/* 3 low-profile brass corner positioning stops (well below OPTICAL_Z = 0.36) */}
      {vertices.map((v, idx) => (
        <mesh key={idx} position={[v.x * 1.05, 0.078, v.z * 1.05]} castShadow>
          <cylinderGeometry args={[0.015, 0.018, 0.028, 12]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      ))}

      {/* Precision equilateral flint-glass prism */}
      <mesh geometry={prismGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#dbeafe"
          transparent
          opacity={0.4}
          roughness={0.03}
          metalness={0.05}
          ior={n}
          clearcoat={1}
          clearcoatRoughness={0.03}
        />
      </mesh>

      {/* Crisp vertical edge highlight ribs along the 3 prism apices */}
      {vertices.map((v, idx) => (
        <mesh key={`rib-${idx}`} position={[v.x * 0.99, baseY + glassH / 2, v.z * 0.99]}>
          <cylinderGeometry args={[0.004, 0.004, Math.max(0.1, glassH - 0.015), 8]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={0.5} />
        </mesh>
      ))}
    </group>
  )
}

/* ============================================================================
 * 4. 凸透镜座 (ConvexLens3D) — Adjustable diameter & curvature LatheGeometry
 * ============================================================================ */

export const ConvexLens3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const diameterCm = Math.max(3, Number(instance.params.diameterCm ?? 5))
  const focalCm = Math.max(5, Math.min(30, Number(instance.params.focalLengthCm ?? 15)))
  const rLens = (diameterCm / 2) * 0.1
  const outerR = rLens + 0.024
  const centerY = Math.max(OPTICAL_Z, outerR + 0.085)
  const edgeThick = Math.max(0.016, rLens * 0.075)
  const sagRatio = 0.24 + ((30 - focalCm) / 25) * 0.18
  const centerThick = Math.min(rLens * 0.62, edgeThick + rLens * sagRatio)
  const cellDepth = Math.max(0.082, edgeThick + 0.068)

  const lensGeo = useMemo(() => {
    const sagMax = (centerThick - edgeThick) / 2
    const rCurv = (rLens * rLens + sagMax * sagMax) / (2 * sagMax)
    const steps = 20
    const pts: THREE.Vector2[] = []

    // Rear spherical surface (pole to rim)
    for (let i = 0; i <= steps; i++) {
      const r = (i / steps) * rLens
      const sag = Math.sqrt(Math.max(0, rCurv * rCurv - r * r)) - (rCurv - sagMax)
      pts.push(new THREE.Vector2(r, -(edgeThick / 2 + sag)))
    }
    // Front spherical surface (rim back to pole)
    for (let i = steps; i >= 0; i--) {
      const r = (i / steps) * rLens
      const sag = Math.sqrt(Math.max(0, rCurv * rCurv - r * r)) - (rCurv - sagMax)
      pts.push(new THREE.Vector2(r, edgeThick / 2 + sag))
    }

    const g = new THREE.LatheGeometry(pts, 44)
    g.computeVertexNormals()
    return g
  }, [rLens, centerThick, edgeThick])

  useEffect(() => () => lensGeo.dispose(), [lensGeo])

  return (
    <group>
      {/* Adaptive grounded optical stand: widens gently for large demonstration lenses */}
      <AdaptiveOpticalStand
        bottomY={centerY - outerR}
        baseWidth={Math.max(0.56, cellDepth * 5.2)}
        baseDepth={Math.max(0.88, outerR * 2.4)}
      />

      {/* Machined black anodized retaining cell ring with knurled outer grip */}
      <LensCellRing
        innerRadius={rLens - 0.002}
        outerRadius={outerR}
        depth={cellDepth}
        centerY={centerY}
        accentColor="#d4a23a"
      />

      {/* True biconvex spherical optical glass lens (revolved along X optical axis) */}
      <mesh geometry={lensGeo} position={[0, centerY, 0]} rotation={[0, 0, Math.PI / 2]}>
        <meshPhysicalMaterial
          color="#e0f2fe"
          transparent
          opacity={0.44}
          roughness={0.025}
          metalness={0.04}
          ior={1.52}
          clearcoat={1}
          clearcoatRoughness={0.025}
        />
      </mesh>
    </group>
  )
}

/* ============================================================================
 * 5. 平行/复色光源 (ParallelLightSource3D) — Vented Ray-Box + Parabolic Mirror
 * ============================================================================ */

export const ParallelLightSource3D: React.FC<Apparatus3DRenderProps> = ({ instance, onParamChange }) => {
  const on = Boolean(instance.params.powerOn ?? true)
  const mode = String(instance.params.mode ?? 'white')
  const beams = Math.max(1, Math.min(5, Math.round(Number(instance.params.beams ?? 3))))

  const beamColor = mode === 'red' ? '#ef4444' : mode === 'green' ? '#22c55e' : '#fef3c7'
  const emissiveColor = mode === 'red' ? '#dc2626' : mode === 'green' ? '#16a34a' : '#fde047'

  // True parabolic aluminum reflector dish facing +X inside upper vented chamber
  const reflectorGeo = useMemo(() => {
    const pts: THREE.Vector2[] = []
    const steps = 14
    const maxR = 0.145
    const depth = 0.15
    // Outer back wall (pole to rim) -> outward normals pointing -Y / +r
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = t * maxR
      pts.push(new THREE.Vector2(r, t * t * depth - 0.012))
    }
    // Inner parabolic reflective cup (rim back to pole) -> outward normals facing into cup
    for (let i = steps; i >= 0; i--) {
      const t = i / steps
      const r = t * maxR
      pts.push(new THREE.Vector2(r, t * t * depth))
    }
    const g = new THREE.LatheGeometry(pts, 28)
    g.computeVertexNormals()
    return g
  }, [])

  useEffect(() => () => reflectorGeo.dispose(), [reflectorGeo])

  const slitOffsets = useMemo(() => {
    if (beams === 1) return [0]
    const span = 0.34
    return Array.from({ length: beams }, (_, i) => -span / 2 + (i / (beams - 1)) * span)
  }, [beams])

  return (
    <group>
      <RubberFeet width={1.06} depth={0.66} radius={0.04} height={0.025} inset={0.1} />

      {/* Lower solid black anodized chassis base */}
      <ChamferedBox
        width={1.06}
        height={0.18}
        depth={0.66}
        bevel={0.016}
        position={[0, 0.115, 0]}
        color="#1a212e"
        metalness={0.54}
        roughness={0.36}
      />

      {/* Side and rear enclosure walls framing recessed vented lamp chamber */}
      <ChamferedBox
        width={1.06}
        height={0.38}
        depth={0.07}
        bevel={0.01}
        position={[0, 0.39, -0.295]}
        color="#1e2736"
        metalness={0.58}
        roughness={0.34}
      />
      <ChamferedBox
        width={1.06}
        height={0.38}
        depth={0.07}
        bevel={0.01}
        position={[0, 0.39, 0.295]}
        color="#1e2736"
        metalness={0.58}
        roughness={0.34}
      />
      <ChamferedBox
        width={0.1}
        height={0.38}
        depth={0.64}
        bevel={0.01}
        position={[-0.48, 0.39, 0]}
        color="#1b2330"
        metalness={0.58}
        roughness={0.34}
      />

      {/* Dark matte interior baffle floor */}
      <mesh position={[0, 0.21, 0]}>
        <boxGeometry args={[0.88, 0.012, 0.52]} />
        <meshStandardMaterial color="#0b0f17" roughness={0.88} />
      </mesh>

      {/* Internal parabolic reflector mirror + halogen lamp bulb (visible through upper louvers!) */}
      <group position={[-0.36, OPTICAL_Z, 0]}>
        <mesh geometry={reflectorGeo} rotation={[0, 0, -Math.PI / 2]}>
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        {/* Ceramic halogen socket base */}
        <mesh position={[0.04, -0.09, 0]}>
          <cylinderGeometry args={[0.032, 0.038, 0.09, 14]} />
          <meshStandardMaterial {...MAT.ceramic} />
        </mesh>
        {/* Glowing tungsten filament core */}
        <mesh position={[0.08, 0, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.068, 12]} />
          <meshStandardMaterial
            color={on ? beamColor : '#64748b'}
            emissive={on ? emissiveColor : '#000000'}
            emissiveIntensity={on ? 3.2 : 0}
          />
        </mesh>
        {/* Clear quartz halogen bulb envelope */}
        <mesh position={[0.08, 0, 0]}>
          <capsuleGeometry args={[0.036, 0.055, 8, 16]} />
          <meshPhysicalMaterial
            {...MAT.opticalGlass}
            color={on ? beamColor : '#e2e8f0'}
            emissive={on ? emissiveColor : '#000000'}
            emissiveIntensity={on ? 0.5 : 0}
            opacity={0.42}
          />
        </mesh>
      </group>

      {/* Internal collimating cylindrical glass condenser lens */}
      <mesh position={[0.34, OPTICAL_Z, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.16, 0.16, 0.04, 24]} />
        <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.42} />
      </mesh>

      {/* Upper cooling louver grille bars revealing internal halogen lamp & reflector */}
      <mesh position={[-0.44, 0.585, 0]} castShadow>
        <boxGeometry args={[0.16, 0.024, 0.64]} />
        <meshStandardMaterial color="#18202c" metalness={0.62} roughness={0.34} />
      </mesh>
      <mesh position={[0.42, 0.585, 0]} castShadow>
        <boxGeometry args={[0.2, 0.024, 0.64]} />
        <meshStandardMaterial color="#18202c" metalness={0.62} roughness={0.34} />
      </mesh>
      {[-0.28, -0.18, -0.08, 0.02, 0.12, 0.22].map((lx, i) => (
        <mesh key={i} position={[lx, 0.588, 0]} rotation={[0, 0, 0.34]} castShadow>
          <boxGeometry args={[0.044, 0.012, 0.56]} />
          <meshStandardMaterial color="#273345" metalness={0.68} roughness={0.32} />
        </mesh>
      ))}

      {/* Top focus adjustment rotary dial & side power toggle switch */}
      <RotaryKnob3D
        position={[0.41, 0.598, 0]}
        radius={0.058}
        height={0.055}
        ticks={5}
        onTap={() => onParamChange?.('beams', beams >= 5 ? 1 : beams + 2, true)}
      />
      <ToggleSwitch3D
        position={[-0.26, 0.15, 0.338]}
        rotation={[Math.PI / 2, 0, 0]}
        on={on}
        scale={0.68}
        onToggle={() => onParamChange?.('powerOn', !on, true)}
      />

      {/* Side panel fasteners */}
      {[-0.42, 0.42].map((sx, i) => (
        <React.Fragment key={i}>
          <SlottedScrew position={[sx, 0.5, 0.332]} rotation={[Math.PI / 2, 0, 0]} radius={0.016} />
          <SlottedScrew position={[sx, 0.5, -0.332]} rotation={[-Math.PI / 2, 0, 0]} radius={0.016} />
        </React.Fragment>
      ))}

      {/* Front brushed-aluminum mask guide rails at x = +0.54 */}
      {[-0.27, 0.27].map((gz, i) => (
        <mesh key={i} position={[0.535, OPTICAL_Z, gz]} castShadow>
          <boxGeometry args={[0.046, 0.4, 0.045]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
      ))}

      {/* Sliding front black anodized slit-mask plate (centered at y = 0.36) */}
      <mesh position={[0.552, OPTICAL_Z, 0]} castShadow>
        <boxGeometry args={[0.018, 0.38, 0.5]} />
        <meshStandardMaterial color="#111827" metalness={0.65} roughness={0.35} />
      </mesh>
      {/* Brass top pull tab for swapping slit masks */}
      <mesh position={[0.552, 0.578, 0]} castShadow>
        <boxGeometry args={[0.022, 0.056, 0.14]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Active 1..5 parallel glowing light emission slits centered at [0.562, 0.36, z] */}
      {slitOffsets.map((sz, idx) => (
        <mesh key={idx} position={[0.563, OPTICAL_Z, sz]}>
          <boxGeometry args={[0.008, 0.28, beams >= 4 ? 0.022 : 0.032]} />
          <meshStandardMaterial
            color={on ? beamColor : '#1e293b'}
            emissive={on ? emissiveColor : '#000000'}
            emissiveIntensity={on ? 2.6 : 0}
            roughness={0.22}
          />
        </mesh>
      ))}
    </group>
  )
}

/* ============================================================================
 * 6. 点光源/F光源 (PointLightSource3D) — Glowing 3D "F" Aperture at y = 0.36
 * ============================================================================ */

export const PointLightSource3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const on = Boolean(instance.params.powerOn ?? true)
  const shape = String(instance.params.shape ?? 'f-led')

  if (shape === 'candle') {
    return (
      <group>
        <group scale={0.68}>
          <OpticalHolder3D height={0.14} baseWidth={0.58} baseDepth={0.66} />
        </group>
        {/* Brass candle saucer cup */}
        <mesh position={[0, 0.185, 0]} castShadow>
          <cylinderGeometry args={[0.11, 0.08, 0.032, 22]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* White wax candle cylinder */}
        <mesh position={[0, 0.255, 0]} castShadow>
          <cylinderGeometry args={[0.044, 0.048, 0.12, 18]} />
          <meshStandardMaterial color="#f8f5ee" roughness={0.58} metalness={0.02} />
        </mesh>
        {/* Cotton wick */}
        <mesh position={[0, 0.325, 0]}>
          <cylinderGeometry args={[0.004, 0.005, 0.024, 8]} />
          <meshStandardMaterial color="#1f2937" roughness={0.9} />
        </mesh>
        {/* 2-layer 3D glowing flame centered at OPTICAL_Z = 0.36 */}
        {on && (
          <group position={[0, OPTICAL_Z, 0]}>
            <mesh scale={[0.75, 1.55, 0.75]}>
              <sphereGeometry args={[0.032, 14, 14]} />
              <meshStandardMaterial color="#fde047" emissive="#f59e0b" emissiveIntensity={3.0} transparent opacity={0.92} />
            </mesh>
            <mesh position={[0, -0.012, 0]} scale={[0.55, 1.0, 0.55]}>
              <sphereGeometry args={[0.022, 12, 12]} />
              <meshStandardMaterial color="#ffffff" emissive="#fef08a" emissiveIntensity={3.5} />
            </mesh>
          </group>
        )}
      </group>
    )
  }

  return (
    <group>
      {/* Precision OpticalHolder3D base + stainless post */}
      <group scale={0.7}>
        <OpticalHolder3D height={0.14} baseWidth={0.58} baseDepth={0.66} />
      </group>

      {/* Anodized aluminum LED "F"-object illuminator box centered at OPTICAL_Z = 0.36 */}
      <ChamferedBox
        width={0.25}
        height={0.36}
        depth={0.34}
        bevel={0.016}
        position={[0, OPTICAL_Z, 0]}
        color="#1d2534"
        metalness={0.6}
        roughness={0.34}
      />

      {/* Top heat-sink cooling ribs + mini toggle switch */}
      {[-0.07, -0.025, 0.02, 0.065].map((rx, i) => (
        <mesh key={i} position={[rx, 0.548, -0.04]} castShadow>
          <boxGeometry args={[0.016, 0.018, 0.22]} />
          <meshStandardMaterial color="#334155" metalness={0.74} roughness={0.3} />
        </mesh>
      ))}
      <ToggleSwitch3D position={[0, 0.542, 0.095]} rotation={[0, Math.PI / 2, 0]} on={on} scale={0.55} />

      {/* Front machined dark bezel frame + 4 corner screws (clear of box front x = 0.125) */}
      <group position={[0.126, OPTICAL_Z, 0]}>
        {[
          [-0.135, 0.128],
          [0.135, 0.128],
          [-0.135, -0.128],
          [0.135, -0.128]
        ].map(([sz, sy], i) => (
          <SlottedScrew key={i} position={[0.003, sy, sz]} rotation={[0, 0, -Math.PI / 2]} radius={0.013} />
        ))}

        {/* Recessed dark circular mask surround */}
        <mesh position={[0.004, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <ringGeometry args={[0.105, 0.124, 32]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
        {/* Recessed matte front diffuser backing disk */}
        <mesh position={[0.002, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.105, 32]} />
          <meshStandardMaterial
            color={on ? '#1e293b' : '#0f172a'}
            emissive={on ? '#451a03' : '#000000'}
            emissiveIntensity={on ? 0.35 : 0}
            roughness={0.78}
          />
        </mesh>

        {shape === 'point' ? (
          /* Pinpoint collimator LED bead centered at y = 0.36 */
          <mesh position={[0.008, 0, 0]}>
            <sphereGeometry args={[0.024, 16, 16]} />
            <meshStandardMaterial
              color={on ? '#fef08a' : '#475569'}
              emissive={on ? '#facc15' : '#000000'}
              emissiveIntensity={on ? 3.2 : 0}
            />
          </mesh>
        ) : (
          /* Actual glowing 3D asymmetric "F" aperture (3 crisp emissive 3D bars centered at y = 0.36) */
          <group position={[0.008, 0, 0]}>
            {/* Vertical spine of "F" */}
            <mesh position={[0, 0, -0.036]}>
              <boxGeometry args={[0.012, 0.146, 0.022]} />
              <meshStandardMaterial
                color={on ? '#fef9c3' : '#475569'}
                emissive={on ? '#facc15' : '#000000'}
                emissiveIntensity={on ? 2.8 : 0}
                roughness={0.18}
              />
            </mesh>
            {/* Upper horizontal arm of "F" */}
            <mesh position={[0, 0.062, 0.012]}>
              <boxGeometry args={[0.012, 0.022, 0.098]} />
              <meshStandardMaterial
                color={on ? '#fef9c3' : '#475569'}
                emissive={on ? '#facc15' : '#000000'}
                emissiveIntensity={on ? 2.8 : 0}
                roughness={0.18}
              />
            </mesh>
            {/* Shorter middle horizontal arm of "F" */}
            <mesh position={[0, 0.004, 0.002]}>
              <boxGeometry args={[0.012, 0.02, 0.074]} />
              <meshStandardMaterial
                color={on ? '#fef9c3' : '#475569'}
                emissive={on ? '#facc15' : '#000000'}
                emissiveIntensity={on ? 2.8 : 0}
                roughness={0.18}
              />
            </mesh>
          </group>
        )}
      </group>
    </group>
  )
}

/* ============================================================================
 * 7. 半圆形玻璃砖 (SemicircleGlass3D) — Exact R = 0.45 on Graduated Azimuth Plate
 * ============================================================================ */

export const SemicircleGlass3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const n = Number(instance.params.refractiveIndex ?? 1.52)
  const outerR = Math.max(0.25, (Number(instance.params.diameterCm ?? 9) / 2) * 0.1)
  const glassH = Math.max(0.42, Number(instance.params.heightCm ?? 5.2) * 0.1)
  const baseY = 0.048

  const semiGeo = useMemo(() => {
    const b = 0.008
    const innerR = outerR - b
    // Start/end angle chosen so flat bottom chord sits at y = +b; bevel expands it outward to exact z = 0
    const aStart = Math.asin(b / innerR)
    const aEnd = Math.PI - aStart

    const shape = new THREE.Shape()
    shape.absarc(0, 0, innerR, aStart, aEnd, false)
    shape.closePath()

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: glassH - b * 2,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 2,
      curveSegments: 36
    })
    g.rotateX(Math.PI / 2)
    g.translate(0, baseY + glassH - b, 0)
    g.computeVertexNormals()
    return g
  }, [outerR, glassH])

  useEffect(() => () => semiGeo.dispose(), [semiGeo])

  const stageR = outerR + 0.085

  return (
    <group>
      {/* 3 low rubber leveling pads flush at y = 0 */}
      {[0, 1, 2].map((k) => {
        const a = (k * Math.PI * 2) / 3
        const fr = outerR * 0.96
        return (
          <mesh key={k} position={[Math.cos(a) * fr, 0.005, Math.sin(a) * fr]}>
            <cylinderGeometry args={[0.036, 0.04, 0.01, 12]} />
            <meshStandardMaterial {...MAT.rubber} />
          </mesh>
        )
      })}

      {/* Slim dark-anodized circular goniometer azimuth stage plate */}
      <mesh position={[0, 0.028, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[stageR, stageR + 0.015, 0.038, 48]} />
        <meshStandardMaterial color="#1a2230" metalness={0.58} roughness={0.36} />
      </mesh>
      {/* Brushed outer azimuth ring */}
      <mesh position={[0, 0.0475, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[outerR + 0.012, stageR - 0.001, 48]} />
        <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.3} />
      </mesh>

      {/* 36 radial 3D degree tick bars around azimuth ring (every 10°, major every 30°) */}
      {Array.from({ length: 36 }).map((_, i) => {
        const deg = i * 10
        const a = (deg * Math.PI) / 180
        const isAxis = deg % 90 === 0
        const isMajor = deg % 30 === 0
        const len = isAxis ? 0.062 : isMajor ? 0.048 : 0.03
        const rMid = stageR - 0.01 - len / 2
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * rMid, 0.049, Math.sin(a) * rMid]}
            rotation={[0, -a, 0]}
          >
            <boxGeometry args={[len, 0.004, isAxis ? 0.011 : isMajor ? 0.008 : 0.005]} />
            <meshStandardMaterial color={isAxis ? '#f59e0b' : isMajor ? '#f8fafc' : '#94a3b8'} roughness={0.4} />
          </mesh>
        )
      })}

      {/* Diameter line (z = 0) & optical normal line (x = 0) flush on stage */}
      <mesh position={[0, 0.048, 0]}>
        <boxGeometry args={[outerR * 2.04, 0.003, 0.006]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      <mesh position={[0, 0.048, 0]}>
        <boxGeometry args={[0.006, 0.003, outerR * 2.04]} />
        <meshStandardMaterial color="#f59e0b" />
      </mesh>

      {/* Precision semicircular optical glass half-cylinder */}
      <mesh geometry={semiGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#dbeafe"
          transparent
          opacity={0.4}
          roughness={0.03}
          metalness={0.05}
          ior={n}
          clearcoat={1}
          clearcoatRoughness={0.03}
        />
      </mesh>

      {/* Subtle flat-face corner highlights for dark-room visibility */}
      {[-(outerR - 0.005), outerR - 0.005].map((ex, i) => (
        <mesh key={i} position={[ex, baseY + glassH / 2, 0.004]}>
          <boxGeometry args={[0.006, Math.max(0.1, glassH - 0.015), 0.006]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={0.5} />
        </mesh>
      ))}
    </group>
  )
}

/* ============================================================================
 * 8. 平面镜座 (PlaneMirror3D) — Adjustable width & height Aluminized Mirror
 * ============================================================================ */

export const PlaneMirror3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const mirrorW = Math.max(0.4, Number(instance.params.widthCm ?? 9) * 0.1)
  const mirrorH = Math.max(0.35, Number(instance.params.heightCm ?? 4.2) * 0.1)
  const centerY = Math.max(OPTICAL_Z, mirrorH / 2 + 0.095)
  const frameT = 0.024
  const innerW = Math.max(0.1, mirrorW - frameT * 2)
  const innerH = Math.max(0.1, mirrorH - frameT * 2)

  return (
    <group>
      <AdaptiveOpticalStand
        bottomY={centerY - mirrorH / 2}
        baseWidth={Math.max(0.68, mirrorW * 0.95)}
        baseDepth={0.48}
      />

      {/* Vertical optical mirror assembly */}
      <group position={[0, centerY, 0]}>
        {/* Dark anodized aluminum rear protective backing plate */}
        <ChamferedBox
          width={mirrorW}
          height={mirrorH}
          depth={0.042}
          bevel={0.008}
          position={[0, 0, -0.019]}
          color="#1e2736"
          metalness={0.62}
          roughness={0.36}
        />

        {/* Perimeter beveled front aluminum frame rails */}
        <mesh position={[0, mirrorH / 2 - frameT / 2, 0.012]} castShadow>
          <boxGeometry args={[mirrorW, frameT, 0.048]} />
          <meshStandardMaterial color="#18202c" metalness={0.68} roughness={0.3} />
        </mesh>
        <mesh position={[0, -mirrorH / 2 + frameT / 2, 0.012]} castShadow>
          <boxGeometry args={[mirrorW, frameT, 0.048]} />
          <meshStandardMaterial color="#18202c" metalness={0.68} roughness={0.3} />
        </mesh>
        <mesh position={[-mirrorW / 2 + frameT / 2, 0, 0.012]} castShadow>
          <boxGeometry args={[frameT, innerH, 0.048]} />
          <meshStandardMaterial color="#18202c" metalness={0.68} roughness={0.3} />
        </mesh>
        <mesh position={[mirrorW / 2 - frameT / 2, 0, 0.012]} castShadow>
          <boxGeometry args={[frameT, innerH, 0.048]} />
          <meshStandardMaterial color="#18202c" metalness={0.68} roughness={0.3} />
        </mesh>

        {/* First-surface aluminized reflective mirror plane */}
        <mesh position={[0, 0, 0.018]} receiveShadow>
          <boxGeometry args={[innerW + 0.004, innerH + 0.002, 0.02]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.98} roughness={0.04} />
        </mesh>
        {/* Ultra-thin clear protective glass sheen on reflective front */}
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[innerW, innerH]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.14} />
        </mesh>

        {/* Rear mounting boss & corner retaining screws */}
        <mesh position={[0, -mirrorH * 0.19, -0.042]}>
          <boxGeometry args={[0.14, 0.14, 0.022]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {[
          [-mirrorW / 2 + 0.06, mirrorH / 2 - 0.05],
          [mirrorW / 2 - 0.06, mirrorH / 2 - 0.05],
          [-mirrorW / 2 + 0.06, -mirrorH / 2 + 0.05],
          [mirrorW / 2 - 0.06, -mirrorH / 2 + 0.05]
        ].map(([sx, sy], i) => (
          <SlottedScrew key={i} position={[sx, sy, -0.041]} rotation={[-Math.PI / 2, 0, 0]} radius={0.014} />
        ))}
      </group>
    </group>
  )
}

/* ============================================================================
 * 9. 凹透镜座 (ConcaveLens3D) — Adjustable diameter & curvature LatheGeometry
 * ============================================================================ */

export const ConcaveLens3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const diameterCm = Math.max(3, Number(instance.params.diameterCm ?? 5))
  const fAbs = Math.max(5, Math.min(30, Math.abs(Number(instance.params.focalLengthCm ?? -15))))
  const rLens = (diameterCm / 2) * 0.1
  const outerR = rLens + 0.024
  const centerY = Math.max(OPTICAL_Z, outerR + 0.085)
  const centerThick = Math.max(0.015, rLens * 0.065)
  const sagRatio = 0.25 + ((30 - fAbs) / 25) * 0.16
  const edgeThick = Math.min(rLens * 0.58, centerThick + rLens * sagRatio)
  const cellDepth = Math.max(0.096, edgeThick + 0.014)

  const lensGeo = useMemo(() => {
    const sagMax = (edgeThick - centerThick) / 2
    const rCurv = (rLens * rLens + sagMax * sagMax) / (2 * sagMax)
    const steps = 20
    const pts: THREE.Vector2[] = []

    // Rear concave spherical depression (center pole to thick rim)
    for (let i = 0; i <= steps; i++) {
      const r = (i / steps) * rLens
      const sag = Math.sqrt(Math.max(0, rCurv * rCurv - r * r)) - (rCurv - sagMax)
      pts.push(new THREE.Vector2(r, -(edgeThick / 2 - sag)))
    }
    // Front concave spherical depression (thick rim back to thin center pole)
    for (let i = steps; i >= 0; i--) {
      const r = (i / steps) * rLens
      const sag = Math.sqrt(Math.max(0, rCurv * rCurv - r * r)) - (rCurv - sagMax)
      pts.push(new THREE.Vector2(r, edgeThick / 2 - sag))
    }

    const g = new THREE.LatheGeometry(pts, 44)
    g.computeVertexNormals()
    return g
  }, [rLens, centerThick, edgeThick])

  useEffect(() => () => lensGeo.dispose(), [lensGeo])

  return (
    <group>
      <AdaptiveOpticalStand
        bottomY={centerY - outerR}
        baseWidth={Math.max(0.56, cellDepth * 5.2)}
        baseDepth={Math.max(0.88, outerR * 2.4)}
      />

      {/* Machined black anodized retaining cell ring with teal ID collar */}
      <LensCellRing
        innerRadius={rLens - 0.002}
        outerRadius={outerR}
        depth={cellDepth}
        centerY={centerY}
        accentColor="#14b8a6"
      />

      {/* True biconcave optical glass lens (thin center, thick concave rim) */}
      <mesh geometry={lensGeo} position={[0, centerY, 0]} rotation={[0, 0, Math.PI / 2]}>
        <meshPhysicalMaterial
          color="#ccfbf1"
          transparent
          opacity={0.44}
          roughness={0.025}
          metalness={0.04}
          ior={1.52}
          clearcoat={1}
          clearcoatRoughness={0.025}
        />
      </mesh>
    </group>
  )
}

/* ============================================================================
 * 10. 光具座导轨 (OpticalBench3D) — Adjustable length Extruded Dovetail Rail
 * ============================================================================ */

export const OpticalBench3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const lenCm = Math.max(50, Math.min(150, Number(instance.params.lengthCm ?? 100)))
  const len = lenCm * 0.1
  const halfLen = len / 2

  const railGeo = useMemo(() => {
    const shape = new THREE.Shape()
    // Cross-section in (x_s = -Z, y_s = Y), extruded `len` units along X
    shape.moveTo(-0.22, 0.14)
    shape.lineTo(0.22, 0.14)
    shape.lineTo(0.22, 0.175)
    shape.lineTo(0.265, 0.21)
    shape.lineTo(0.195, 0.285)
    shape.lineTo(0.095, 0.285)
    shape.lineTo(0.095, 0.245)
    shape.lineTo(-0.095, 0.245)
    shape.lineTo(-0.095, 0.285)
    shape.lineTo(-0.195, 0.285)
    shape.lineTo(-0.265, 0.21)
    shape.lineTo(-0.22, 0.175)
    shape.closePath()

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: len,
      bevelEnabled: false
    })
    g.rotateY(Math.PI / 2)
    g.translate(-halfLen, 0, 0)
    g.computeVertexNormals()
    return g
  }, [len, halfLen])

  useEffect(() => () => railGeo.dispose(), [railGeo])

  const bevelTilt = Math.atan2(0.075, 0.07)
  const footX = Math.max(1.2, halfLen - 0.48)

  return (
    <group>
      {/* Extruded brushed-aluminum dovetail optical rail */}
      <mesh geometry={railGeo} castShadow receiveShadow>
        <meshStandardMaterial {...MAT.brushedAlum} />
      </mesh>

      {/* Dark recessed center guide channel liner */}
      <mesh position={[0, 0.247, 0]} receiveShadow>
        <boxGeometry args={[len - 0.02, 0.006, 0.184]} />
        <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.4} />
      </mesh>

      {/* Full-length steel graduated centimeter rule inlaid along the front dovetail bevel */}
      <group position={[0, 0.249, 0.232]} rotation={[bevelTilt, 0, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[len - 0.12, 0.005, 0.082]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.82} roughness={0.26} />
        </mesh>
        <GraduatedTicks3D
          length={len - 0.4}
          count={Math.max(20, Math.round(lenCm - 4))}
          majorEvery={10}
          midEvery={5}
          tickLength={0.052}
          tickWidth={0.008}
          tickThickness={0.004}
          axis="x"
          spreadAxis="z"
          color="#1e293b"
          majorColor="#dc2626"
          position={[0, 0.004, -0.026]}
        />
      </group>

      {/* Machined dark anodized rail end-stop bumper caps */}
      {[-(halfLen + 0.02), halfLen + 0.02].map((ex, i) => (
        <group key={i} position={[ex, 0.212, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.04, 0.155, 0.54]} />
            <meshStandardMaterial color="#18202c" metalness={0.65} roughness={0.34} />
          </mesh>
          <SlottedScrew
            position={[ex < 0 ? -0.022 : 0.022, 0.02, -0.14]}
            rotation={[0, 0, ex < 0 ? Math.PI / 2 : -Math.PI / 2]}
            radius={0.016}
          />
          <SlottedScrew
            position={[ex < 0 ? -0.022 : 0.022, 0.02, 0.14]}
            rotation={[0, 0, ex < 0 ? Math.PI / 2 : -Math.PI / 2]}
            radius={0.016}
          />
        </group>
      ))}

      {/* Heavy cast-iron end A-frame feet with brass leveling thumbscrews */}
      {[-footX, footX].map((fx, idx) => (
        <group key={idx} position={[fx, 0, 0]}>
          {/* Lower cast-iron crossbar beam */}
          <mesh position={[0, 0.058, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.22, 0.068, 0.84]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>
          {/* Twin angled A-frame strut legs rising to rail saddle */}
          <mesh position={[0, 0.105, -0.25]} rotation={[0.45, 0, 0]} castShadow>
            <boxGeometry args={[0.18, 0.14, 0.1]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>
          <mesh position={[0, 0.105, 0.25]} rotation={[-0.45, 0, 0]} castShadow>
            <boxGeometry args={[0.18, 0.14, 0.1]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>
          {/* Upper saddle block cradling the rail */}
          <mesh position={[0, 0.135, 0]} castShadow>
            <boxGeometry args={[0.28, 0.056, 0.52]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>
          {/* Brass leveling thumbscrews + rubber feet pads at front & rear tips */}
          {[-0.36, 0.36].map((fz, j) => (
            <group key={j} position={[0, 0, fz]}>
              <mesh position={[0, 0.012, 0]}>
                <cylinderGeometry args={[0.056, 0.062, 0.024, 16]} />
                <meshStandardMaterial {...MAT.rubber} />
              </mesh>
              <mesh position={[0, 0.056, 0]} castShadow>
                <cylinderGeometry args={[0.024, 0.024, 0.088, 12]} />
                <meshStandardMaterial {...MAT.brass} />
              </mesh>
              <mesh position={[0, 0.11, 0]} castShadow>
                <cylinderGeometry args={[0.052, 0.052, 0.028, 18]} />
                <meshStandardMaterial {...MAT.brass} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}

/* ============================================================================
 * 11. 白色光屏座 (LightScreen3D) — Adjustable Ceramic Screen + 3D Crosshair
 * ============================================================================ */

export const LightScreen3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const showCrosshair = Boolean(instance.params.showCrosshair ?? true)
  const screenW = Math.max(0.4, Number(instance.params.widthCm ?? 8) * 0.1)
  const screenH = Math.max(0.4, Number(instance.params.heightCm ?? 5) * 0.1)
  const centerY = Math.max(OPTICAL_Z, screenH / 2 + 0.095)
  const frameT = 0.026
  const interferenceActive = Boolean(simOutput?.interferenceActive)
  const interferenceWl = Number(simOutput?.interferenceWavelengthNm ?? 632)
  const fringeMm = Math.max(0.4, Number(simOutput?.interferenceFringeMm ?? 1.5))
  const fringeHex = useMemo(() => wavelengthToHex(interferenceWl), [interferenceWl])
  // shortcut: visual fringe pitch magnified ~2.1x for classroom readability, upgrade to exact zoomable eyepiece view later
  const visualSpacingU = Math.max(0.036, Math.min(0.16, fringeMm * 0.032))
  const maxOrder = Math.min(7, Math.floor((screenW * 0.43) / visualSpacingU))

  const tickCount = Math.max(2, Math.floor((screenW - 0.18) / 0.1))
  const tickOffsets = useMemo(() => {
    const arr: number[] = []
    for (let k = 1; k <= tickCount; k++) {
      const v = k * 0.05
      if (v < screenW / 2 - 0.07) {
        arr.push(-v, v)
      }
    }
    return arr
  }, [screenW, tickCount])

  return (
    <group>
      <AdaptiveOpticalStand
        bottomY={centerY - screenH / 2}
        baseWidth={0.52}
        baseDepth={Math.max(0.84, screenW * 0.95)}
      />

      {/* Beveled black anodized projection screen frame */}
      <group position={[0, centerY, 0]}>
        {/* Outer frame perimeter rails (top, bottom, left, right) */}
        <mesh position={[0, screenH / 2 - frameT / 2, 0]} castShadow>
          <boxGeometry args={[0.052, frameT, screenW]} />
          <meshStandardMaterial color="#18202c" metalness={0.62} roughness={0.34} />
        </mesh>
        <mesh position={[0, -screenH / 2 + frameT / 2, 0]} castShadow>
          <boxGeometry args={[0.052, frameT, screenW]} />
          <meshStandardMaterial color="#18202c" metalness={0.62} roughness={0.34} />
        </mesh>
        <mesh position={[0, 0, -screenW / 2 + frameT / 2]} castShadow>
          <boxGeometry args={[0.052, Math.max(0.05, screenH - frameT * 2), frameT]} />
          <meshStandardMaterial color="#18202c" metalness={0.62} roughness={0.34} />
        </mesh>
        <mesh position={[0, 0, screenW / 2 - frameT / 2]} castShadow>
          <boxGeometry args={[0.052, Math.max(0.05, screenH - frameT * 2), frameT]} />
          <meshStandardMaterial color="#18202c" metalness={0.62} roughness={0.34} />
        </mesh>

        {/* Matte white ceramic/acrylic projection plate (double-sided for beams from ±X) */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.028, Math.max(0.06, screenH - frameT * 1.8), Math.max(0.06, screenW - frameT * 1.8)]} />
          <meshStandardMaterial color={interferenceActive ? '#18181b' : '#f8fafc'} metalness={0.02} roughness={0.86} />
        </mesh>

        {/* Live 3D Double-Slit Interference Bright/Dark Fringes on both screen faces */}
        {interferenceActive &&
          [-1, 1].map((side) => (
            <group key={`fringe-${side}`} position={[side * 0.0175, 0, 0]}>
              {Array.from({ length: maxOrder * 2 + 1 }, (_, i) => i - maxOrder).map((k) => {
                const zPos = k * visualSpacingU
                const intensity = Math.exp(-(k * k) / 14)
                const barW = Math.max(0.012, visualSpacingU * 0.44)
                return (
                  <mesh key={k} position={[0, 0, zPos]}>
                    <boxGeometry args={[0.0025, Math.max(0.12, screenH - frameT * 2.6), barW]} />
                    <meshBasicMaterial color={fringeHex} transparent opacity={Math.min(0.96, 0.25 + intensity * 0.72)} />
                  </mesh>
                )
              })}
            </group>
          ))}

        {/* Live Glowing Ray-Hit Spots painted directly onto screen where laser/parallel/lens beams land! */}
        {!interferenceActive &&
          Array.isArray(simOutput?.screenHits) &&
          (simOutput.screenHits as Array<{ localY: number; color: string; intensity: number }>).map(
            (hit, hi) => {
              const hz = Math.max(-screenW * 0.44, Math.min(screenW * 0.44, hit.localY * 0.01))
              return [-1, 1].map((side) => (
                <group
                  key={`hit-${hi}-${side}`}
                  position={[side * 0.0185, 0, hz]}
                  rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
                >
                  <mesh>
                    <circleGeometry args={[0.022, 16]} />
                    <meshBasicMaterial
                      color="#ffffff"
                      transparent
                      opacity={Math.min(0.96, 0.35 + hit.intensity * 0.65)}
                    />
                  </mesh>
                  <mesh position={[0, 0, -0.0005]}>
                    <circleGeometry args={[0.056, 18]} />
                    <meshBasicMaterial
                      color={hit.color}
                      transparent
                      opacity={Math.min(0.62, 0.15 + hit.intensity * 0.48)}
                      depthWrite={false}
                    />
                  </mesh>
                </group>
              ))
            }
          )}

        {/* Corner bezel fasteners */}
        {[-1, 1].map((side) =>
          [
            [-screenW / 2 + 0.015, screenH / 2 - 0.015],
            [screenW / 2 - 0.015, screenH / 2 - 0.015],
            [-screenW / 2 + 0.015, -screenH / 2 + 0.015],
            [screenW / 2 - 0.015, -screenH / 2 + 0.015]
          ].map(([sz, sy], idx) => (
            <SlottedScrew
              key={`${side}-${idx}`}
              position={[side * 0.027, sy, sz]}
              rotation={[0, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2]}
              radius={0.011}
            />
          ))
        )}

        {/* Fine 3D cross-hair reticle lines & central target ring on both screen faces */}
        {showCrosshair &&
          [-1, 1].map((side) => (
            <group key={side} position={[side * 0.016, 0, 0]}>
              {/* Horizontal axis hair */}
              <mesh>
                <boxGeometry args={[0.002, 0.004, Math.max(0.1, screenW - 0.12)]} />
                <meshStandardMaterial color="#64748b" roughness={0.6} />
              </mesh>
              {/* Vertical axis hair */}
              <mesh>
                <boxGeometry args={[0.002, Math.max(0.1, screenH - 0.1), 0.004]} />
                <meshStandardMaterial color="#64748b" roughness={0.6} />
              </mesh>
              {/* Central optical axis bullseye ring */}
              <mesh rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
                <ringGeometry args={[0.036, 0.041, 28]} />
                <meshStandardMaterial color="#0284c7" roughness={0.5} />
              </mesh>
              {/* Fine graduation tick notches along horizontal reticle */}
              {tickOffsets.map((tz, ti) => (
                <mesh key={ti} position={[0, 0, tz]}>
                  <boxGeometry args={[0.002, Math.round(Math.abs(tz) * 20) % 2 === 0 ? 0.028 : 0.016, 0.003]} />
                  <meshStandardMaterial color="#475569" roughness={0.6} />
                </mesh>
              ))}
            </group>
          ))}
      </group>
    </group>
  )
}

/* ============================================================================
 * 12. 双缝/单缝挡板 (SlitPlate3D) — Adjustable Aperture Diameter + Slit Plate
 * ============================================================================ */

export const SlitPlate3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const mode = String(instance.params.mode ?? 'double')
  const slitSepMm = Number(instance.params.slitSepMm ?? 0.25)
  const diameterCm = Math.max(3.5, Math.min(12, Number(instance.params.diameterCm ?? 5)))
  const rPlate = (diameterCm / 2) * 0.1
  const outerR = rPlate + 0.024
  const centerY = Math.max(OPTICAL_Z, outerR + 0.085)
  const slitH = Math.min(rPlate * 1.15, 0.42)
  // Quantize spacing smoothly to avoid excessive geometry rebuilds while sliding
  const sepBucket = Math.round(Math.max(0.1, Math.min(1.0, slitSepMm)) * 20) / 20
  const halfSep = Math.min(rPlate * 0.45, 0.022 + ((sepBucket - 0.1) / 0.9) * 0.034)

  const diaphragmGeo = useMemo(() => {
    const shape = new THREE.Shape()
    shape.absarc(0, 0, rPlate, 0, Math.PI * 2, false)

    const addRectHole = (cx: number, cy: number, w: number, h: number) => {
      const hole = new THREE.Path()
      hole.moveTo(cx - w / 2, cy - h / 2)
      hole.lineTo(cx - w / 2, cy + h / 2)
      hole.lineTo(cx + w / 2, cy + h / 2)
      hole.lineTo(cx + w / 2, cy - h / 2)
      hole.closePath()
      shape.holes.push(hole)
    }

    if (mode === 'single') {
      addRectHole(0, 0, 0.024, slitH)
    } else {
      const slitW = 0.016
      addRectHole(-halfSep, 0, slitW, slitH)
      addRectHole(halfSep, 0, slitW, slitH)
    }

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: 0.022,
      bevelEnabled: false,
      curveSegments: 36
    })
    g.translate(0, 0, -0.011)
    g.rotateY(Math.PI / 2)
    g.computeVertexNormals()
    return g
  }, [mode, halfSep, rPlate, slitH])

  useEffect(() => () => diaphragmGeo.dispose(), [diaphragmGeo])

  return (
    <group>
      <AdaptiveOpticalStand
        bottomY={centerY - outerR}
        baseWidth={0.52}
        baseDepth={Math.max(0.86, outerR * 2.4)}
      />

      {/* Machined black anodized circular retaining ring */}
      <LensCellRing
        innerRadius={rPlate - 0.002}
        outerRadius={outerR}
        depth={0.068}
        centerY={centerY}
        accentColor="#94a3b8"
      />

      {/* Circular matte-black anodized diaphragm plate with REAL open physical slit hole(s) */}
      <mesh geometry={diaphragmGeo} position={[0, centerY, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#0f172a" metalness={0.42} roughness={0.62} />
      </mesh>

      {/* Fine brushed chrome alignment reference rails flanking the slit aperture */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.013, centerY, 0]}>
          <mesh position={[0, slitH / 2 + 0.015, 0]}>
            <boxGeometry args={[0.003, 0.008, Math.min(rPlate * 0.85, 0.16)]} />
            <meshStandardMaterial {...MAT.brushedAlum} />
          </mesh>
          <mesh position={[0, -(slitH / 2 + 0.015), 0]}>
            <boxGeometry args={[0.003, 0.008, Math.min(rPlate * 0.85, 0.16)]} />
            <meshStandardMaterial {...MAT.brushedAlum} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/* ============================================================================
 * 13. 干涉测量头 (MicrometerEyepiece3D) — Viewing Barrel + Rotating Vernier Drum
 * ============================================================================ */

export const MicrometerEyepiece3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const drumMm = Number(instance.params.drumReadingMm ?? instance.params.drumMm ?? 12.45)
  const clampedMm = Math.max(0, Math.min(25, drumMm))
  // 1 full revolution = 0.5 mm on standard lab micrometer head
  const drumAngle = ((clampedMm % 0.5) / 0.5) * Math.PI * 2
  const axialTravel = (clampedMm / 25 - 0.5) * 0.065
  const reticleShiftZ = (clampedMm / 25 - 0.5) * 0.05

  // Flared ergonomic rubber eyecup built via LatheGeometry
  const eyecupGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.072, 0),
      new THREE.Vector2(0.088, 0),
      new THREE.Vector2(0.095, 0.04),
      new THREE.Vector2(0.128, 0.105),
      new THREE.Vector2(0.114, 0.11),
      new THREE.Vector2(0.082, 0.048),
      new THREE.Vector2(0.072, 0.012),
      new THREE.Vector2(0.072, 0)
    ]
    const g = new THREE.LatheGeometry(pts, 28)
    g.computeVertexNormals()
    return g
  }, [])

  useEffect(() => () => eyecupGeo.dispose(), [eyecupGeo])

  return (
    <group>
      {/* Precision OpticalHolder3D stand centered under reticle carriage */}
      <group scale={0.78}>
        <OpticalHolder3D height={0.18} baseWidth={0.72} baseDepth={0.68} />
      </group>

      {/* Main horizontal optical viewing assembly centered at OPTICAL_Z = 0.36 */}
      <group position={[0, OPTICAL_Z, 0]}>
        {/* Front black anodized objective entrance tube (-X faces slits at x = -0.54) */}
        <mesh position={[-0.35, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.118, 0.128, 0.36, 26]} />
          <meshStandardMaterial color="#151c27" metalness={0.68} roughness={0.3} />
        </mesh>
        {/* Front machined brass objective bezel collar */}
        <mesh position={[-0.525, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.122, 0.126, 0.036, 26]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Front optical entrance glass window at exact port x = -0.54 */}
        <mesh position={[-0.54, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.102, 0.102, 0.008, 24]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.44} />
        </mesh>

        {/* Central machined reticle carriage housing */}
        <ChamferedBox
          width={0.34}
          height={0.26}
          depth={0.28}
          bevel={0.014}
          position={[0, 0, 0]}
          color="#1e2736"
          metalness={0.6}
          roughness={0.34}
        />
        {/* Corner carriage screws */}
        {[
          [-0.12, -0.09],
          [0.12, -0.09],
          [-0.12, 0.09],
          [0.12, 0.09]
        ].map(([sx, sy], i) => (
          <SlottedScrew key={i} position={[sx, sy, -0.142]} rotation={[-Math.PI / 2, 0, 0]} radius={0.013} />
        ))}
        {/* Top clear inspection window revealing shifting brass reticle ring */}
        <mesh position={[0, 0.132, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.16, 0.14]} />
          <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.26} />
        </mesh>

        {/* Rear brass & anodized eyepiece drawtube (+X side) */}
        <mesh position={[0.25, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.096, 0.106, 0.18, 24]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0.37, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.092, 0.098, 0.09, 24]} />
          <meshStandardMaterial color="#18202c" metalness={0.7} roughness={0.32} />
        </mesh>

        {/* Flared soft rubber eyecup at +X */}
        <mesh geometry={eyecupGeo} position={[0.41, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>

        {/* Recessed ocular glass lens + visible internal brass reticle ring & crosshair */}
        <mesh position={[0.435, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.072, 0.072, 0.01, 22]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.48} />
        </mesh>
        <group position={[0.442, 0, reticleShiftZ]}>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.056, 0.005, 8, 24]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.003, 0.105, 0.003]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh>
            <boxGeometry args={[0.003, 0.003, 0.105]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        </group>

        {/* Side-mounted precision micrometer spindle + graduated fixed sleeve (+Z) */}
        <group position={[0, 0, 0.14]}>
          {/* Mounting collar flange */}
          <mesh position={[0, 0, 0.018]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.074, 0.082, 0.036, 20]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
          {/* Fixed chrome graduated sleeve */}
          <mesh position={[0, 0, 0.095]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.048, 0.048, 0.14, 20]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          {/* Axial millimeter ticks along top of fixed micrometer sleeve */}
          <GraduatedTicks3D
            length={0.11}
            count={10}
            majorEvery={5}
            midEvery={0}
            tickLength={0.022}
            tickWidth={0.004}
            tickThickness={0.003}
            axis="z"
            spreadAxis="x"
            color="#0f172a"
            majorColor="#dc2626"
            position={[-0.011, 0.049, 0.095]}
          />

          {/* Rotating & translating knurled micrometer thimble drum */}
          <group position={[0, 0, 0.175 + axialTravel]} rotation={[0, 0, -drumAngle]}>
            {/* Tapered chrome vernier skirt */}
            <mesh position={[0, 0, -0.02]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.072, 0.056, 0.042, 24]} />
              <meshStandardMaterial {...MAT.chrome} />
            </mesh>
            {/* 20 radial 3D graduation pips around thimble skirt */}
            {Array.from({ length: 20 }).map((_, i) => {
              const a = (i / 20) * Math.PI * 2
              const isMajor = i % 5 === 0
              const r = 0.066
              return (
                <mesh
                  key={i}
                  position={[Math.cos(a) * r, Math.sin(a) * r, -0.02]}
                  rotation={[0, 0, a]}
                >
                  <boxGeometry args={[0.005, isMajor ? 0.006 : 0.004, isMajor ? 0.034 : 0.02]} />
                  <meshStandardMaterial color={isMajor ? '#dc2626' : '#0f172a'} />
                </mesh>
              )
            })}
            {/* Machined knurled brass grip barrel */}
            <mesh position={[0, 0, 0.052]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.074, 0.074, 0.104, 24]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
            {/* 12 axial knurl flutes around brass handwheel */}
            {Array.from({ length: 12 }).map((_, i) => {
              const a = (i / 12) * Math.PI * 2
              return (
                <mesh
                  key={i}
                  position={[Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.052]}
                  rotation={[0, 0, a]}
                >
                  <boxGeometry args={[0.008, 0.008, 0.088]} />
                  <meshStandardMaterial color="#b48327" metalness={0.86} roughness={0.28} />
                </mesh>
              )
            })}
            {/* Fine chrome ratchet end knob */}
            <mesh position={[0, 0, 0.126]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.038, 0.044, 0.046, 16]} />
              <meshStandardMaterial {...MAT.chrome} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}

/* ============================================================================
 * 14. 偏振片座 (Polarizer3D) — Graduated Degree Ring + Rotating Analyzer & Lever
 * ============================================================================ */

export const Polarizer3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const angleDeg = Number(instance.params.axisAngleDeg ?? instance.params.angleDeg ?? 0)
  const diameterCm = Math.max(3.5, Math.min(12, Number(instance.params.diameterCm ?? 5)))
  const ringScale = diameterCm / 4.48
  const outerR = 0.224 * ringScale
  const centerY = Math.max(OPTICAL_Z, outerR + 0.085)
  const angleRad = (angleDeg * Math.PI) / 180
  const startAngleRef = useRef(angleDeg)

  const handleRotateDown = usePartDrag({
    onStart: () => {
      startAngleRef.current = angleDeg
      onCommitHistory?.()
    },
    onDrag: (dx, dy) => {
      const next = ((Math.round(startAngleRef.current + (dx - dy) * 0.9) % 360) + 360) % 360
      onParamChange?.('axisAngleDeg', next, false)
    },
    onTap: () => {
      onParamChange?.('axisAngleDeg', (Math.round(angleDeg) + 15) % 360, true)
    },
    onPartDragChange
  })

  const gridLines = useMemo(() => {
    const r = 0.17
    return [-0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12].map((offset) => ({
      offset,
      len: Math.max(0.04, 2 * Math.sqrt(Math.max(0, r * r - offset * offset)) - 0.01)
    }))
  }, [])

  return (
    <group>
      <AdaptiveOpticalStand
        bottomY={centerY - outerR}
        baseWidth={0.52}
        baseDepth={Math.max(0.88, outerR * 2.4)}
      />

      {/* Fixed graduated anodized outer degree ring scaled uniformly around optical center */}
      <group position={[0, centerY, 0]} scale={[1, ringScale, ringScale]}>
        {/* Outer cylindrical stator shell */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[0.224, 0.224, 0.068, 40, 1, true]} />
          <meshStandardMaterial color="#1f1b38" metalness={0.62} roughness={0.32} side={THREE.DoubleSide} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.034, 0, 0]} rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
            <ringGeometry args={[0.186, 0.224, 40]} />
            <meshStandardMaterial color="#272247" metalness={0.58} roughness={0.34} />
          </mesh>
        ))}

        {/* Bottom mounting lug docking cleanly into post */}
        <mesh position={[0, -0.23, 0]} castShadow>
          <cylinderGeometry args={[0.034, 0.03, 0.04, 14]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>

        {/* Fixed top 0° chrome reference fiducial notch */}
        <mesh position={[0.038, 0.224, 0]}>
          <boxGeometry args={[0.012, 0.022, 0.012]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>

        {/* 36 physical 3D radial degree pips on front & rear stator bezel */}
        {Array.from({ length: 36 }).map((_, i) => {
          const deg = i * 10
          const a = (deg * Math.PI) / 180
          const isAxis = deg % 90 === 0
          const isMajor = deg % 30 === 0
          const len = isAxis ? 0.03 : isMajor ? 0.024 : 0.014
          const rMid = 0.222 - len / 2
          return (
            <React.Fragment key={i}>
              {[-1, 1].map((side) => (
                <mesh
                  key={side}
                  position={[side * 0.037, Math.cos(a) * rMid, Math.sin(a) * rMid]}
                  rotation={[a, 0, 0]}
                >
                  <boxGeometry args={[0.004, len, isAxis ? 0.008 : 0.005]} />
                  <meshStandardMaterial color={isAxis ? '#f59e0b' : isMajor ? '#f8fafc' : '#94a3b8'} />
                </mesh>
              ))}
            </React.Fragment>
          )
        })}

        {/* Rotating inner analyzer ring + smoky-blue Polaroid disk + parallel grid + finger lever */}
        <group
          rotation={[angleRad, 0, 0]}
          onPointerOver={(e) => {
            e.stopPropagation()
            document.body.style.cursor = 'grab'
          }}
          onPointerOut={(e) => {
            e.stopPropagation()
            document.body.style.cursor = ''
          }}
          onPointerDown={handleRotateDown}
        >
          {/* Inner brass/violet analyzer bezel */}
          <mesh rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[0.18, 0.013, 12, 36]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>

          {/* Smoky-blue Polaroid polarizing glass disk */}
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.175, 0.175, 0.016, 32]} />
            <meshPhysicalMaterial
              color="#1e3a5f"
              transparent
              opacity={0.5}
              roughness={0.07}
              metalness={0.08}
              clearcoat={0.92}
              clearcoatRoughness={0.06}
            />
          </mesh>

          {/* Subtle parallel polarization transmission-axis grid lines across the disk */}
          {gridLines.map((gl, idx) => (
            <mesh key={idx} position={[0, 0, gl.offset]}>
              <boxGeometry args={[0.019, gl.len, 0.0035]} />
              <meshBasicMaterial color="#93c5fd" transparent opacity={idx === 3 ? 0.55 : 0.34} />
            </mesh>
          ))}

          {/* Opposing axis alignment pointer notches on rotating inner ring */}
          {[-0.18, 0.18].map((py, idx) => (
            <mesh key={idx} position={[0.032, py, 0]}>
              <boxGeometry args={[0.014, 0.022, 0.01]} />
              <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.25} />
            </mesh>
          ))}

          {/* Rotating machined brass L-crank finger lever (axially clears stator & post across all 360°) */}
          <group position={[0, 0.18, 0]}>
            {/* Axial crank pin emerging from inner brass bezel through front opening */}
            <mesh position={[0.028, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.009, 0.01, 0.052, 12]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
            {/* Radial lever stem + spherical finger tip */}
            <mesh position={[0.052, 0.044, 0]} castShadow>
              <cylinderGeometry args={[0.01, 0.012, 0.088, 12]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
            <mesh position={[0.052, 0.092, 0]} castShadow>
              <sphereGeometry args={[0.022, 14, 14]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}

/* ============================================================================
 * 15. 光学大头针 (OpticalPin3D) — Chrome Sighting Pin on Stepped Brass Pedestal
 * ============================================================================ */

export const OpticalPin3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const headColor = String(instance.params.headColor ?? '#dc2626')

  return (
    <group>
      {/* Thin non-slip rubber base pad flush at y = 0 */}
      <mesh position={[0, 0.004, 0]}>
        <cylinderGeometry args={[0.072, 0.074, 0.008, 20]} />
        <meshStandardMaterial {...MAT.rubber} />
      </mesh>

      {/* Weighted lower stepped brass pedestal foot */}
      <mesh position={[0, 0.018, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.066, 0.072, 0.022, 24]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      {/* Upper chamfered brass step */}
      <mesh position={[0, 0.038, 0]} castShadow>
        <cylinderGeometry args={[0.038, 0.048, 0.02, 20]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      {/* Precision chrome pin collet chuck */}
      <mesh position={[0, 0.056, 0]} castShadow>
        <cylinderGeometry args={[0.018, 0.024, 0.018, 16]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>

      {/* Slim polished chrome vertical sighting pin passing through OPTICAL_Z = 0.36 */}
      <mesh position={[0, 0.24, 0]} castShadow>
        <cylinderGeometry args={[0.0085, 0.0105, 0.36, 14]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>

      {/* Tiny brass collar directly beneath glass bead head */}
      <mesh position={[0, 0.418, 0]}>
        <cylinderGeometry args={[0.015, 0.012, 0.012, 14]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Glossy colored glass spherical pin head */}
      <mesh position={[0, 0.462, 0]} castShadow>
        <sphereGeometry args={[0.046, 20, 20]} />
        <meshPhysicalMaterial
          color={headColor}
          roughness={0.07}
          metalness={0.06}
          ior={1.52}
          clearcoat={1}
          clearcoatRoughness={0.04}
        />
      </mesh>
    </group>
  )
}
