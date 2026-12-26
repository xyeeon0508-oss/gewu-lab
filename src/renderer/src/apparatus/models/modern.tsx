import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Apparatus3DRenderProps } from '@renderer/core/types'
import { solvePhotoelectric } from '@renderer/engines/modern'
import {
  AnalogMeter3D,
  ChamferedBox,
  GraduatedTicks3D,
  HelicalCoil3D,
  KnurledBindingPost,
  MAT,
  RotaryKnob3D,
  RubberFeet,
  SlottedScrew,
  ToggleSwitch3D,
  usePartDrag
} from '@renderer/apparatus/models/shared/HardwareParts'
import { getBakeliteDeckTexture } from '@renderer/apparatus/models/shared/labTextures'

/** Pure visual UI swatch mapping optical wavelength (nm) to display color */
export function wavelengthToDisplayColor(nm: number): string {
  if (nm < 380) return '#7c3aed' // UV indicator violet
  if (nm < 450) return '#6366f1'
  if (nm < 495) return '#3b82f6'
  if (nm < 570) return '#22c55e'
  if (nm < 590) return '#eab308'
  if (nm < 620) return '#f97316'
  return '#ef4444'
}

/** Shared gas discharge line spectra for 3D spectrometer bars & 2D Konva preview */
export const GAS_SPECTRA: Record<
  string,
  { label: string; plasmaColor: string; lines: { frac: number; color: string }[] }
> = {
  H: {
    label: '氢 H (巴耳末系)',
    plasmaColor: '#f43f5e',
    lines: [
      { frac: 0.14, color: '#8b5cf6' }, // 410 nm Hδ
      { frac: 0.24, color: '#6366f1' }, // 434 nm Hγ
      { frac: 0.44, color: '#06b6d4' }, // 486 nm Hβ
      { frac: 0.84, color: '#ef4444' }  // 656 nm Hα
    ]
  },
  He: {
    label: '氦 He',
    plasmaColor: '#fb923c',
    lines: [
      { frac: 0.28, color: '#3b82f6' },
      { frac: 0.48, color: '#10b981' },
      { frac: 0.68, color: '#facc15' },
      { frac: 0.86, color: '#ef4444' }
    ]
  },
  Hg: {
    label: '汞 Hg',
    plasmaColor: '#60a5fa',
    lines: [
      { frac: 0.16, color: '#7c3aed' },
      { frac: 0.26, color: '#3b82f6' },
      { frac: 0.56, color: '#22c55e' },
      { frac: 0.66, color: '#eab308' }
    ]
  },
  Na: {
    label: '钠 Na (双黄线)',
    plasmaColor: '#facc15',
    lines: [
      { frac: 0.67, color: '#facc15' },
      { frac: 0.69, color: '#f59e0b' }
    ]
  }
}

const CATHODE_METAL_TINT: Record<string, string> = {
  potassium: '#cbd5e1',
  sodium: '#dbeafe',
  calcium: '#e2e8f0',
  zinc: '#94a3b8',
  tungsten: '#475569'
}

/* ============================================================================
 * 1. 光电管实验座 (Phototube3D)
 * Ports: cathode (-48, 32, 28), anode (48, 32, 28), window (-34, 0, 36) facing -X lamp
 * ============================================================================ */
export const Phototube3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const wavelengthNm = Number(simOutput?.coupledWavelengthNm ?? instance.params.wavelengthNm ?? 365)
  const cathodeKey = String(instance.params.cathode ?? 'sodium')
  const intensity =
    simOutput?.coupledIntensity !== undefined
      ? Number(simOutput.coupledIntensity)
      : Number(instance.params.intensity ?? 60)

  const res = solvePhotoelectric(wavelengthNm, cathodeKey, intensity)
  const beamColor = wavelengthToDisplayColor(wavelengthNm)
  const cathodeColor = CATHODE_METAL_TINT[cathodeKey] ?? '#cbd5e1'
  const beamActive = intensity > 0.1
  const emitActive = beamActive && res.emitsElectrons
  const intensityRatio = Math.min(1, Math.max(0, intensity / 100))
  const uRev = Number(simOutput?.voltage ?? 0)
  const stopRatio = res.stoppingVoltageV > 0 ? Math.min(1.6, uRev / res.stoppingVoltageV) : 0
  const cathodeBadge =
    cathodeKey === 'sodium'
      ? '光电管 · Na'
      : cathodeKey === 'potassium'
        ? '光电管 · K'
        : cathodeKey === 'calcium'
          ? '光电管 · Ca'
          : cathodeKey === 'zinc'
            ? '光电管 · Zn'
            : '光电管 · W'
  const deckTex = useMemo(() => getBakeliteDeckTexture('phototube', cathodeBadge), [cathodeBadge])

  const electronRefs = useRef<(THREE.Mesh | null)[]>([])
  const photonRefs = useRef<(THREE.Mesh | null)[]>([])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    // 1. Incoming UV/monochromatic photons streaming into the quartz window (-Z -> cathode at +0.18)
    for (let i = 0; i < photonRefs.current.length; i++) {
      const p = photonRefs.current[i]
      if (!p) continue
      const u = (t * 1.45 + i / 5) % 1
      p.position.set(Math.sin(u * Math.PI * 6 + i) * 0.025, ((i % 3) - 1) * 0.04, -0.42 + u * 0.58)
    }
    // 2. Live streaming photoelectrons flying from cathode (+0.16) toward anode (-0.115):
    //    when reverse voltage U -> Uc, electrons visibly decelerate and turn back mid-flight!
    for (let i = 0; i < electronRefs.current.length; i++) {
      const e = electronRefs.current[i]
      if (!e) continue
      const phase = (t * (1.2 + (i % 3) * 0.25) + i * 0.13) % 1
      const zStart = 0.16
      const zAnode = -0.115
      const span = zStart - zAnode // 0.275
      let zPos: number
      if (stopRatio < 0.99) {
        // Reaches collector anode ring A (decelerating smoothly with reverse bias)
        const curved = phase - 0.35 * stopRatio * phase * (1 - phase)
        zPos = zStart - curved * span
      } else {
        // Turned back by retarding electric field before reaching anode!
        const reach = Math.max(0.18, 0.85 / stopRatio)
        const parabolic = 4 * phase * (1 - phase) * reach
        zPos = zStart - parabolic * span
      }
      const spreadX = (((i * 37) % 100) / 100 - 0.5) * 0.14
      const spreadY = (((i * 59) % 100) / 100 - 0.5) * 0.14
      e.position.set(spreadX * (1 - phase * 0.45), spreadY * (1 - phase * 0.45), zPos)
    }
  })

  return (
    <group>
      <RubberFeet width={1.34} depth={0.86} radius={0.048} height={0.028} inset={0.11} />

      {/* Lower chamfered bench housing */}
      <ChamferedBox
        width={1.4}
        height={0.145}
        depth={0.92}
        bevel={0.02}
        position={[0, 0.098, 0]}
        color="#1e2736"
        metalness={0.28}
        roughness={0.36}
      />
      {/* Raised optical tube plinth */}
      <ChamferedBox
        width={0.76}
        height={0.11}
        depth={0.56}
        bevel={0.016}
        position={[0, 0.215, -0.04]}
        color="#273347"
        metalness={0.32}
        roughness={0.36}
      />
      {/* Corner housing screws */}
      {[
        [-0.6, -0.36],
        [0.6, -0.36],
        [-0.6, 0.36],
        [0.6, 0.36]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.172, sz]} radius={0.02} />
      ))}

      {/* High-contrast silkscreened front legend plate (K cathode — tube metal — A anode) */}
      <mesh position={[0, 0.173, 0.34]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.72, 0.16]} />
        <meshStandardMaterial map={deckTex} roughness={0.34} metalness={0.08} />
      </mesh>

      {/* Cathode & Anode KnurledBindingPosts aligned to [-0.48, 0.28, 0.32] & [0.48, 0.28, 0.32] */}
      <KnurledBindingPost position={[-0.48, 0.165, 0.32]} color="#111827" scale={0.78} />
      <KnurledBindingPost position={[0.48, 0.165, 0.32]} color="#dc2626" scale={0.78} />

      {/* Brass octal socket collar + dark bakelite base ring */}
      <group position={[0, 0.175, -0.02]}>
        <mesh position={[0, 0.02, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.22, 0.04, 24]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
        <mesh position={[0, 0.085, 0]} castShadow>
          <cylinderGeometry args={[0.17, 0.18, 0.1, 26]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {[0.06, 0.115].map((ry, i) => (
          <mesh key={i} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.178, 0.009, 8, 24]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        ))}
      </group>

      {/* Vacuum quartz bulb & internal electrodes oriented so quartz window faces -X (directly toward UV lamp at y=0.36!) */}
      <group position={[0, 0.48, -0.02]} rotation={[0, Math.PI / 2, 0]}>
        {/* Insulated central glass pinch stem rising from socket */}
        <mesh position={[0, -0.225, 0]}>
          <cylinderGeometry args={[0.036, 0.058, 0.15, 16]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.48} />
        </mesh>
        <mesh position={[0, -0.155, 0]}>
          <boxGeometry args={[0.11, 0.032, 0.036]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.55} />
        </mesh>

        {/* Nickel lead-in support rod to curved cathode plate K */}
        <mesh position={[0, -0.115, 0.11]} rotation={[0.52, 0, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.21, 8]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        {/* Curved semi-cylindrical metal cathode plate K facing the -X incoming light entrance */}
        <mesh position={[0, 0, -0.02]}>
          <cylinderGeometry
            args={[0.205, 0.205, 0.3, 26, 1, true, -Math.PI * 0.36, Math.PI * 0.72]}
          />
          <meshStandardMaterial
            color={cathodeColor}
            metalness={0.9}
            roughness={0.2}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* Cathode rear stiffening rib */}
        <mesh position={[0, 0, 0.195]}>
          <boxGeometry args={[0.032, 0.28, 0.016]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>

        {/* Collector anode wire ring A (gold/tungsten) + vertical insulated stem */}
        <mesh position={[0, -0.12, -0.095]} rotation={[-0.22, 0, 0]}>
          <cylinderGeometry args={[0.007, 0.007, 0.18, 8]} />
          <meshStandardMaterial {...MAT.gold} />
        </mesh>
        <mesh position={[0, 0, -0.115]}>
          <torusGeometry args={[0.088, 0.011, 10, 26]} />
          <meshStandardMaterial {...MAT.gold} />
        </mesh>
        {/* Tiny center collector cross-pin */}
        <mesh position={[0, -0.088, -0.115]}>
          <sphereGeometry args={[0.015, 10, 10]} />
          <meshStandardMaterial {...MAT.gold} />
        </mesh>

        {/* Live streaming UV photons & ballistic photoelectrons driven 100% by real coupled lamp light! */}
        {beamActive &&
          Array.from({ length: 6 }).map((_, i) => (
            <mesh
              key={`ph-${i}`}
              ref={(el) => {
                photonRefs.current[i] = el
              }}
              position={[0, 0, -0.3]}
            >
              <sphereGeometry args={[0.023, 10, 10]} />
              <meshBasicMaterial color={beamColor} transparent opacity={0.95} depthWrite={false} />
            </mesh>
          ))}
        {emitActive && (
          <group>
            <mesh position={[0, 0, 0.02]}>
              <sphereGeometry args={[0.145, 18, 18]} />
              <meshBasicMaterial
                color={beamColor}
                transparent
                opacity={0.14 + intensityRatio * 0.24}
                depthWrite={false}
              />
            </mesh>
            {Array.from({ length: 10 }).map((_, i) => (
              <mesh
                key={i}
                ref={(el) => {
                  electronRefs.current[i] = el
                }}
                position={[0, 0, 0.12]}
              >
                <sphereGeometry args={[0.021, 10, 10]} />
                <meshBasicMaterial
                  color={stopRatio >= 0.99 ? '#fbbf24' : '#22d3ee'}
                  transparent
                  opacity={0.78 + intensityRatio * 0.22}
                  depthWrite={false}
                />
              </mesh>
            ))}
          </group>
        )}

        {/* Clear quartz vacuum spherical bulb + lower neck + blown top exhaust tip */}
        <mesh position={[0, -0.23, 0]}>
          <cylinderGeometry args={[0.18, 0.158, 0.12, 24, 1, true]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.34} depthWrite={false} />
        </mesh>
        <mesh castShadow>
          <sphereGeometry args={[0.315, 30, 30]} />
          <meshPhysicalMaterial
            {...MAT.opticalGlass}
            color={emitActive ? '#e0f2fe' : '#dbeafe'}
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[0, 0.33, 0]}>
          <coneGeometry args={[0.03, 0.06, 14]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.45} />
        </mesh>
      </group>

      {/* Side quartz light-entrance anodized baffle hood aligned directly with optical axis [-0.34, 0.38, -0.02] */}
      <group position={[-0.33, 0.38, -0.02]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, -0.14, -0.02]} castShadow>
          <boxGeometry args={[0.055, 0.22, 0.04]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.135, 0.145, 0.15, 24, 1, true]} />
          <meshStandardMaterial
            color="#111827"
            metalness={0.45}
            roughness={0.48}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0, 0, -0.072]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.135, 0.011, 8, 24]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0, 0, -0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 0.012, 22]} />
          <meshStandardMaterial
            color={beamActive ? beamColor : '#334155'}
            emissive={beamActive ? beamColor : '#000000'}
            emissiveIntensity={beamActive ? 0.4 + intensityRatio * 1.1 : 0}
            transparent
            opacity={beamActive ? 0.48 : 0.24}
          />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 2. 可调频单色/紫外光源 (MonochromaticUvLamp3D)
 * Port: emit (60, 0, 36) -> [0.60, 0.36, 0]
 * ============================================================================ */
export const MonochromaticUvLamp3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const wavelengthNm = Number(instance.params.wavelengthNm ?? 365)
  const intensity = Number(instance.params.intensity ?? 70)
  const enabled = Boolean(instance.params.enabled ?? true)
  const startWlRef = useRef(wavelengthNm)

  const col = wavelengthToDisplayColor(wavelengthNm)
  const wlFrac = Math.min(1, Math.max(0, (wavelengthNm - 200) / 550))
  const wlAngle = wlFrac * (Math.PI * 1.5) - Math.PI * 0.75
  const glowStrength = enabled ? 0.9 + (intensity / 100) * 2.1 : 0

  return (
    <group>
      <RubberFeet width={1.1} depth={0.56} radius={0.036} height={0.022} inset={0.09} />

      {/* Chamfered optical lamp base housing */}
      <ChamferedBox
        width={1.14}
        height={0.18}
        depth={0.6}
        bevel={0.018}
        position={[-0.02, 0.112, 0]}
        color="#1e2838"
        metalness={0.34}
        roughness={0.36}
      />
      {/* Corner base mounting screws */}
      {[
        [-0.51, -0.23],
        [0.47, -0.23],
        [-0.51, 0.23],
        [0.47, 0.23]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.204, sz]} radius={0.017} />
      ))}

      {/* Front control fascia: wavelength RotaryKnob3D, ToggleSwitch3D & wavelength LED */}
      <mesh position={[-0.02, 0.112, 0.302]}>
        <boxGeometry args={[0.98, 0.135, 0.01]} />
        <meshStandardMaterial color="#111827" roughness={0.45} metalness={0.28} />
      </mesh>
      <RotaryKnob3D
        position={[-0.26, 0.112, 0.306]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.056}
        height={0.058}
        angleRad={wlAngle}
        color="#1e293b"
        accentColor={col}
        ticks={7}
        onTap={() => onParamChange?.('wavelengthNm', wavelengthNm >= 700 ? 250 : wavelengthNm + 50, true)}
        onDragStart={() => {
          startWlRef.current = wavelengthNm
          onCommitHistory?.()
        }}
        onDragDelta={(dx, dy) => {
          const next = Math.max(200, Math.min(750, Math.round((startWlRef.current + (dx - dy) * 2) / 5) * 5))
          onParamChange?.('wavelengthNm', next, false)
        }}
        onPartDragChange={onPartDragChange}
      />
      <ToggleSwitch3D
        position={[0.12, 0.112, 0.306]}
        rotation={[Math.PI / 2, 0, 0]}
        on={enabled}
        scale={0.68}
        onToggle={() => onParamChange?.('enabled', !enabled, true)}
      />
      {/* Wavelength band jewel indicator */}
      <group position={[0.37, 0.112, 0.308]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.028, 0.032, 0.014, 14]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0, 0.01]}>
          <sphereGeometry args={[0.021, 12, 12]} />
          <meshStandardMaterial
            color={enabled ? col : '#334155'}
            emissive={enabled ? col : '#000000'}
            emissiveIntensity={enabled ? 2.4 : 0}
          />
        </mesh>
      </group>

      {/* Twin cast saddle cradles supporting cylindrical lamp tube at y = 0.36 */}
      {([-0.34, 0.16] as const).map((sx, i) => (
        <mesh key={i} position={[sx, 0.24, 0]} castShadow>
          <boxGeometry args={[0.085, 0.14, 0.28]} />
          <meshStandardMaterial {...MAT.castIron} />
        </mesh>
      ))}

      {/* Cylindrical lamp housing with 8 finned aluminum cooling ribs centered at y = 0.36 */}
      <group position={[0, 0.36, 0]}>
        {/* Main dark anodized cylindrical tube */}
        <mesh position={[-0.1, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.142, 0.148, 0.78, 26]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {/* 8 brushed aluminum radial cooling fins */}
        {[-0.38, -0.31, -0.24, -0.17, -0.1, -0.03, 0.04, 0.11].map((fx, i) => (
          <mesh key={i} position={[fx, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.19, 0.19, 0.022, 26]} />
            <meshStandardMaterial {...MAT.brushedAlum} />
          </mesh>
        ))}
        {/* Rear vented end cap & power cord strain relief */}
        <mesh position={[-0.505, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.132, 0.145, 0.055, 22]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
        <mesh position={[-0.55, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.032, 0.044, 0.06, 12]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>

        {/* Front stepped collimating optical barrel terminating at x = 0.60 (emit port) */}
        <mesh position={[0.355, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.122, 0.132, 0.18, 24]} />
          <meshStandardMaterial color="#1f2937" metalness={0.62} roughness={0.3} />
        </mesh>
        {/* Knurled brass focusing ring */}
        <mesh position={[0.425, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.134, 0.134, 0.052, 24]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Front collimating hood sleeve */}
        <mesh position={[0.515, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.106, 0.114, 0.16, 24]} />
          <meshStandardMaterial color="#111827" metalness={0.55} roughness={0.34} />
        </mesh>
        {/* Front lip trim ring */}
        <mesh position={[0.592, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.105, 0.01, 8, 24]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>

        {/* Glowing convex quartz exit lens tinted to wavelengthNm */}
        <mesh position={[0.576, 0, 0]} scale={[0.38, 1, 1]}>
          <sphereGeometry args={[0.094, 22, 22]} />
          <meshStandardMaterial
            color={enabled ? col : '#475569'}
            emissive={enabled ? col : '#000000'}
            emissiveIntensity={glowStrength}
            roughness={0.12}
            metalness={0.1}
          />
        </mesh>
        {enabled && (
          <mesh position={[0.604, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <circleGeometry args={[0.115, 22]} />
            <meshBasicMaterial
              color={col}
              transparent
              opacity={0.25 + (intensity / 100) * 0.25}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}
      </group>
    </group>
  )
}

/* ============================================================================
 * 3. 高灵敏微安表 (Microammeter3D)
 * Ports: neg (-28, 36, 40) -> [-0.28, 0.40, 0.36]
 *        pos ( 28, 36, 40) -> [ 0.28, 0.40, 0.36]
 * ============================================================================ */
export const Microammeter3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const rangeStr = String(instance.params.rangeMicroA ?? '100')
  const maxRange = Math.max(10, Number(rangeStr) || 100)
  const uA = Number(simOutput?.currentMicroA ?? 0)
  const ratio = Math.abs(uA) / maxRange
  const overload = Boolean(simOutput?.overload ?? ratio > 1.05)

  return (
    <group>
      <AnalogMeter3D
        symbol="uA"
        accentColor="#0284c7"
        ratio={ratio}
        overload={overload}
        width={1.16}
        depth={0.94}
        posts={[
          { x: -0.28, z: 0.28, color: '#111827', label: '—' },
          { x: 0.28, z: 0.28, color: '#dc2626', label: `${maxRange}μA` }
        ]}
      />
      {/* Central high-sensitivity range toggle indicator (100 μA vs 500 μA) */}
      <group position={[0, 0.296, 0.36]}>
        <mesh>
          <boxGeometry args={[0.16, 0.016, 0.085]} />
          <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.3} />
        </mesh>
        <mesh position={[rangeStr === '500' ? 0.036 : -0.036, 0.022, 0]}>
          <boxGeometry args={[0.052, 0.036, 0.052]} />
          <meshStandardMaterial color="#0284c7" roughness={0.3} metalness={0.2} />
        </mesh>
      </group>
      {overload && (
        <mesh position={[-0.46, 0.305, 0.36]}>
          <sphereGeometry args={[0.026, 12, 12]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={3.2} />
        </mesh>
      )}
    </group>
  )
}

/* ============================================================================
 * 4. 水面波槽与双振子 (RippleTank3D)
 * Port: center (0, 0, 30) -> [0, 0.30, 0]
 * ============================================================================ */
export const RippleTank3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const dual = instance.params.sourceCount !== '1'
  const freqHz = Math.min(20, Math.max(2, Number(instance.params.frequencyHz ?? 8)))
  const sepCm = Math.min(16, Math.max(3, Number(instance.params.separationCm ?? 8)))
  const sep = (sepCm / 2) * 0.1
  const sources = dual ? [-sep, sep] : [0]

  // Visual ring spacing compresses at higher frequency (pure visual representation)
  const waveStep = Math.max(0.14, 0.31 - (freqHz - 2) * 0.0095)
  const waveRadii = [1, 2, 3, 4, 5].map((k) => k * waveStep)

  return (
    <group>
      {/* 4 tapered steel corner legs + rubber leveling feet resting flush at y = 0 */}
      {[
        [-1.44, -1.04],
        [1.44, -1.04],
        [-1.44, 1.04],
        [1.44, 1.04]
      ].map(([lx, lz], i) => (
        <group key={i} position={[lx, 0, lz]}>
          <mesh position={[0, 0.015, 0]}>
            <cylinderGeometry args={[0.052, 0.058, 0.03, 14]} />
            <meshStandardMaterial {...MAT.rubber} />
          </mesh>
          <mesh position={[0, 0.085, 0]} castShadow>
            <cylinderGeometry args={[0.044, 0.036, 0.12, 14]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
        </group>
      ))}

      {/* Dark matte underside projection screen plate */}
      <mesh position={[0, 0.032, 0]} receiveShadow>
        <boxGeometry args={[2.86, 0.024, 2.06]} />
        <meshStandardMaterial color="#0b1322" roughness={0.85} metalness={0.08} />
      </mesh>

      {/* Dark anodized perimeter tank projection frame */}
      <ChamferedBox
        width={3.2}
        height={0.068}
        depth={2.4}
        bevel={0.014}
        position={[0, 0.155, 0]}
        color="#1e293b"
        metalness={0.42}
        roughness={0.38}
      />
      {/* Clear tank floor glass pane */}
      <mesh position={[0, 0.192, 0]}>
        <boxGeometry args={[2.98, 0.016, 2.18]} />
        <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.22} />
      </mesh>

      {/* Sloped dark anti-reflection wave-absorber beaches along inner perimeter */}
      <mesh position={[0, 0.225, -1.04]} rotation={[0.42, 0, 0]}>
        <boxGeometry args={[2.94, 0.018, 0.12]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.225, 1.04]} rotation={[-0.42, 0, 0]}>
        <boxGeometry args={[2.94, 0.018, 0.12]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>

      {/* Clear water volume layer inside the acrylic tank */}
      <mesh position={[0, 0.245, 0]}>
        <boxGeometry args={[2.94, 0.092, 2.14]} />
        <meshPhysicalMaterial
          color="#0ea5e9"
          transparent
          opacity={0.28}
          roughness={0.05}
          metalness={0.04}
          clearcoat={1}
          clearcoatRoughness={0.04}
          depthWrite={false}
        />
      </mesh>

      {/* 4 Transparent acrylic wave tank walls + corner aluminum clamp brackets */}
      <mesh position={[0, 0.295, -1.11]}>
        <boxGeometry args={[3.04, 0.22, 0.032]} />
        <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.28} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.295, 1.11]}>
        <boxGeometry args={[3.04, 0.22, 0.032]} />
        <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.28} depthWrite={false} />
      </mesh>
      <mesh position={[-1.51, 0.295, 0]}>
        <boxGeometry args={[0.032, 0.22, 2.24]} />
        <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.28} depthWrite={false} />
      </mesh>
      <mesh position={[1.51, 0.295, 0]}>
        <boxGeometry args={[0.032, 0.22, 2.24]} />
        <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.28} depthWrite={false} />
      </mesh>
      {[
        [-1.51, -1.11],
        [1.51, -1.11],
        [-1.51, 1.11],
        [1.51, 1.11]
      ].map(([cx, cz], i) => (
        <mesh key={i} position={[cx, 0.295, cz]} castShadow>
          <boxGeometry args={[0.075, 0.235, 0.075]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
      ))}

      {/* Overhead aluminum vibrator gantry bridge & side stanchions */}
      {([-1.56, 1.56] as const).map((gx, i) => (
        <group key={i} position={[gx, 0, -0.78]}>
          {/* Rim clamp bracket */}
          <mesh position={[0, 0.36, 0]} castShadow>
            <boxGeometry args={[0.1, 0.14, 0.12]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
          {/* Brass lock thumbscrew */}
          <mesh position={[Math.sign(gx) * 0.075, 0.36, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.028, 0.028, 0.06, 12]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Vertical aluminum stanchion pillar */}
          <mesh position={[0, 0.52, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.03, 0.38, 14]} />
            <meshStandardMaterial {...MAT.brushedAlum} />
          </mesh>
        </group>
      ))}
      {/* Main horizontal aluminum gantry bar */}
      <mesh position={[0, 0.66, -0.78]} castShadow>
        <boxGeometry args={[3.22, 0.064, 0.088]} />
        <meshStandardMaterial {...MAT.brushedAlum} />
      </mesh>

      {/* Suspended dipper crossbeam hanging on twin HelicalCoil3D suspension springs */}
      {([-0.92, 0.92] as const).map((sx, i) => (
        <group key={i}>
          <mesh position={[sx, 0.66, -0.68]}>
            <boxGeometry args={[0.055, 0.04, 0.24]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
          <HelicalCoil3D
            axis="y"
            turns={5}
            radius={0.022}
            length={0.11}
            wireRadius={0.005}
            position={[sx, 0.59, -0.58]}
            color="#cbd5e1"
          />
        </group>
      ))}
      <mesh position={[0, 0.52, -0.58]} castShadow>
        <boxGeometry args={[2.1, 0.048, 0.068]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>

      {/* Eccentric DC vibrator motor housing mounted centrally on dipper beam */}
      <group position={[0, 0.595, -0.58]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.064, 0.064, 0.24, 18]} />
          <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.34} />
        </mesh>
        {/* Brass offset eccentric flywheel cam */}
        <mesh position={[0.145, 0.015, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.048, 0.048, 0.032, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Active frequency indicator LED */}
        <mesh position={[0, 0.068, 0.02]}>
          <sphereGeometry args={[0.018, 10, 10]} />
          <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={2.0} />
        </mesh>
      </group>

      {/* 1 or 2 vertical brass dipper rods & translucent concentric 3D wave rings */}
      {sources.map((sx, idx) => (
        <group key={idx} position={[sx, 0, -0.58]}>
          {/* Knurled brass clamping collet */}
          <mesh position={[0, 0.52, 0]} castShadow>
            <cylinderGeometry args={[0.036, 0.036, 0.075, 14]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Vertical brass dipper rod */}
          <mesh position={[0, 0.4, 0]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.23, 12]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Spherical dipper tip kissing the water surface */}
          <mesh position={[0, 0.292, 0]}>
            <sphereGeometry args={[0.028, 14, 14]} />
            <meshStandardMaterial {...MAT.gold} />
          </mesh>

          {/* Translucent concentric 3D torus wave rings clipped cleanly inside tank walls */}
          {waveRadii.map((r, ri) => {
            const maxSideR = 1.44 - Math.abs(sx)
            if (r > maxSideR || r > 1.38) return null
            const fullCircle = r <= 0.48
            return (
              <mesh key={ri} position={[0, 0.295, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[r, 0.011, 8, 36, fullCircle ? Math.PI * 2 : Math.PI]} />
                <meshStandardMaterial
                  color="#bae6fd"
                  emissive="#38bdf8"
                  emissiveIntensity={0.35}
                  transparent
                  opacity={Math.max(0.16, 0.62 - ri * 0.1)}
                  roughness={0.15}
                  depthWrite={false}
                />
              </mesh>
            )
          })}
        </group>
      ))}
    </group>
  )
}

/* ============================================================================
 * 5. 氢原子光谱仪 / 玻尔能级管 (AtomicSpectrometer3D)
 * Port: slit (-65, 0, 60) -> [-0.65, 0.60, 0]
 * ============================================================================ */
export const AtomicSpectrometer3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const gasKey = String(instance.params.gas ?? 'H')
  const spec = GAS_SPECTRA[gasKey] ?? GAS_SPECTRA.H

  return (
    <group>
      {/* ---- Central Cast-Iron Tripod Pedestal & Graduated Vernier Table ---- */}
      <group position={[-0.04, 0, 0]}>
        {/* 3 splayed cast-iron tripod legs with brass leveling feet flush at y = 0 */}
        {[0, 1, 2].map((i) => {
          const a = (i * Math.PI * 2) / 3 + Math.PI / 6
          return (
            <group key={i} rotation={[0, a, 0]}>
              <mesh position={[0.2, 0.085, 0]} rotation={[0, 0, -0.35]} castShadow receiveShadow>
                <boxGeometry args={[0.38, 0.055, 0.072]} />
                <meshStandardMaterial {...MAT.castIron} />
              </mesh>
              {/* Brass leveling foot screw */}
              <mesh position={[0.36, 0.022, 0]}>
                <cylinderGeometry args={[0.036, 0.042, 0.044, 14]} />
                <meshStandardMaterial {...MAT.brass} />
              </mesh>
            </group>
          )
        })}
        {/* Central fluted cast-iron column */}
        <mesh position={[0, 0.19, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.12, 0.28, 18]} />
          <meshStandardMaterial {...MAT.castIron} />
        </mesh>

        {/* Graduated circular vernier table */}
        <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.33, 0.34, 0.042, 36]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        {/* 36 physical 3D radial degree ticks around circular table rim */}
        {Array.from({ length: 36 }).map((_, i) => {
          const a = (i / 36) * Math.PI * 2
          const isMaj = i % 3 === 0
          const rTick = isMaj ? 0.285 : 0.298
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * rTick, 0.364, Math.sin(a) * rTick]}
              rotation={[0, -a, 0]}
            >
              <boxGeometry args={[isMaj ? 0.055 : 0.03, 0.006, isMaj ? 0.011 : 0.007]} />
              <meshStandardMaterial color={isMaj ? '#dc2626' : '#1e293b'} />
            </mesh>
          )
        })}
        {/* Vernier tangential index strip using GraduatedTicks3D */}
        <group position={[0, 0.366, 0.31]}>
          <mesh>
            <boxGeometry args={[0.24, 0.012, 0.068]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          <GraduatedTicks3D
            length={0.18}
            count={10}
            majorEvery={5}
            midEvery={0}
            tickLength={0.034}
            tickWidth={0.006}
            position={[0, 0.008, -0.02]}
            color="#0f172a"
            majorColor="#dc2626"
          />
        </group>

        {/* Central brass prism stage on 3 leveling thumbscrews */}
        {[0, 1, 2].map((i) => {
          const a = (i * Math.PI * 2) / 3
          return (
            <mesh key={i} position={[Math.cos(a) * 0.12, 0.41, Math.sin(a) * 0.12]}>
              <cylinderGeometry args={[0.016, 0.016, 0.1, 10]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
          )
        })}
        <mesh position={[0, 0.465, 0]} castShadow>
          <cylinderGeometry args={[0.175, 0.18, 0.026, 26]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Equilateral clear optical glass dispersion prism */}
        <mesh position={[0, 0.6, 0]} rotation={[0, Math.PI / 6, 0]} castShadow>
          <cylinderGeometry args={[0.125, 0.125, 0.24, 3]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.44} />
        </mesh>
        {/* Brass top prism retaining clip */}
        <mesh position={[0, 0.728, 0]}>
          <boxGeometry args={[0.12, 0.014, 0.034]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Subtle fanned dispersed spectral ray traces exiting prism toward spectrometer hood */}
        {spec.lines.map((ln, idx) => {
          const fanAngle = -0.14 - ln.frac * 0.24
          return (
            <group key={idx} position={[0.05, 0.58, 0]} rotation={[0, fanAngle, 0]}>
              <mesh position={[0.16, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.0045, 0.0045, 0.32, 6]} />
                <meshBasicMaterial color={ln.color} transparent opacity={0.55} depthWrite={false} />
              </mesh>
            </group>
          )
        })}
      </group>

      {/* ---- Left High-Voltage Gas Discharge Tube Assembly (x = -0.82) ---- */}
      <group position={[-0.82, 0, 0]}>
        <RubberFeet width={0.32} depth={0.44} radius={0.026} height={0.018} inset={0.05} />
        <ChamferedBox
          width={0.36}
          height={0.1}
          depth={0.48}
          bevel={0.014}
          position={[0, 0.068, 0]}
          color="#1b2028"
          metalness={0.18}
          roughness={0.34}
        />
        {/* Insulated vertical ceramic HV support column */}
        <mesh position={[-0.08, 0.52, 0]} castShadow>
          <cylinderGeometry args={[0.026, 0.032, 0.84, 14]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {/* Lower & upper HV electrode holder clamps */}
        {[0.25, 0.91].map((ey, i) => (
          <group key={i} position={[0, ey, 0]}>
            <mesh position={[-0.04, 0, 0]}>
              <boxGeometry args={[0.12, 0.045, 0.06]} />
              <meshStandardMaterial {...MAT.bakelite} />
            </mesh>
            <mesh position={[0.02, 0, 0]} castShadow>
              <cylinderGeometry args={[0.058, 0.058, 0.065, 16]} />
              <meshStandardMaterial color={i === 1 ? '#dc2626' : '#111827'} roughness={0.35} />
            </mesh>
          </group>
        ))}

        {/* Plücker quartz gas discharge glass envelope + glowing capillary plasma core */}
        <group position={[0.02, 0.58, 0]}>
          {/* Upper & lower electrode glass bulbs */}
          <mesh position={[0, 0.22, 0]}>
            <cylinderGeometry args={[0.048, 0.036, 0.14, 18]} />
            <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.38} depthWrite={false} />
          </mesh>
          <mesh position={[0, -0.22, 0]}>
            <cylinderGeometry args={[0.036, 0.048, 0.14, 18]} />
            <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.38} depthWrite={false} />
          </mesh>
          {/* Central narrow quartz capillary jacket */}
          <mesh>
            <cylinderGeometry args={[0.034, 0.034, 0.34, 18]} />
            <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.34} depthWrite={false} />
          </mesh>
          {/* Glowing high-voltage plasma capillary core */}
          <mesh>
            <cylinderGeometry args={[0.02, 0.02, 0.54, 14]} />
            <meshStandardMaterial
              color={spec.plasmaColor}
              emissive={spec.plasmaColor}
              emissiveIntensity={2.8}
              roughness={0.15}
            />
          </mesh>
          {/* Soft outer plasma glow aura */}
          <mesh>
            <cylinderGeometry args={[0.056, 0.056, 0.44, 16]} />
            <meshBasicMaterial
              color={spec.plasmaColor}
              transparent
              opacity={0.22}
              depthWrite={false}
            />
          </mesh>
        </group>
      </group>

      {/* ---- Collimator Slit Barrel aligned to slit port [-0.65, 0.60, 0] ---- */}
      <group position={[-0.44, 0.6, 0]}>
        {/* Mounting stalk to tripod collar */}
        <mesh position={[0.14, -0.17, 0]} rotation={[0, 0, -0.45]}>
          <cylinderGeometry args={[0.022, 0.026, 0.28, 12]} />
          <meshStandardMaterial {...MAT.castIron} />
        </mesh>
        {/* Main dark anodized collimator barrel */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.058, 0.052, 0.38, 20]} />
          <meshStandardMaterial color="#1f2937" metalness={0.62} roughness={0.3} />
        </mesh>
        {/* Brass focusing rack collar */}
        <mesh position={[0.08, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.068, 0.068, 0.045, 20]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Entrance slit assembly right at world x = -0.65 (local x = -0.21) */}
        <mesh position={[-0.21, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.072, 0.072, 0.032, 20]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Glowing vertical entrance slit opening */}
        <mesh position={[-0.227, 0, 0]}>
          <boxGeometry args={[0.008, 0.072, 0.012]} />
          <meshStandardMaterial
            color={spec.plasmaColor}
            emissive={spec.plasmaColor}
            emissiveIntensity={2.2}
          />
        </mesh>
        {/* Micrometer slit width screw */}
        <mesh position={[-0.21, 0, 0.09]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.055, 12]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Collimated beam hairline from discharge tube -> slit -> prism */}
        <mesh position={[-0.31, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.007, 0.007, 0.16, 8]} />
          <meshBasicMaterial color={spec.plasmaColor} transparent opacity={0.55} />
        </mesh>
        <mesh position={[0.28, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.008, 0.008, 0.22, 8]} />
          <meshBasicMaterial color={spec.plasmaColor} transparent opacity={0.5} />
        </mesh>
      </group>

      {/* ---- Right Dark Spectrometer Hood with Crisp 3D Emissive Spectral Bars ---- */}
      <group position={[0.56, 0.56, 0.14]} rotation={[0, -0.18, 0]}>
        {/* Supporting base pedestal foot resting on bench */}
        <mesh position={[0.04, -0.545, -0.02]}>
          <cylinderGeometry args={[0.14, 0.16, 0.03, 18]} />
          <meshStandardMaterial {...MAT.castIron} />
        </mesh>
        <mesh position={[0.04, -0.35, -0.02]} castShadow>
          <cylinderGeometry args={[0.034, 0.042, 0.38, 14]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>

        {/* Dark anodized spectrometer viewing hood chassis */}
        <ChamferedBox
          width={0.92}
          height={0.44}
          depth={0.3}
          bevel={0.016}
          color="#111827"
          metalness={0.36}
          roughness={0.4}
        />
        {/* Recessed matte-black spectral chamber backplate */}
        <mesh position={[0, 0.02, 0.142]}>
          <boxGeometry args={[0.82, 0.3, 0.014]} />
          <meshStandardMaterial color="#030712" roughness={0.92} metalness={0.02} />
        </mesh>
        {/* Perimeter optical hood lip framing the 3D emission spectrum */}
        <mesh position={[0, 0.185, 0.165]}>
          <boxGeometry args={[0.88, 0.034, 0.06]} />
          <meshStandardMaterial color="#1e293b" roughness={0.36} />
        </mesh>
        <mesh position={[0, -0.145, 0.165]}>
          <boxGeometry args={[0.88, 0.034, 0.06]} />
          <meshStandardMaterial color="#1e293b" roughness={0.36} />
        </mesh>
        <mesh position={[-0.425, 0.02, 0.165]}>
          <boxGeometry args={[0.034, 0.32, 0.06]} />
          <meshStandardMaterial color="#1e293b" roughness={0.36} />
        </mesh>
        <mesh position={[0.425, 0.02, 0.165]}>
          <boxGeometry args={[0.034, 0.32, 0.06]} />
          <meshStandardMaterial color="#1e293b" roughness={0.36} />
        </mesh>

        {/* Crisp 3D emissive spectral emission bars (H / He / Hg / Na — zero CanvasTexture!) */}
        {spec.lines.map((ln, idx) => {
          const lx = -0.36 + ln.frac * 0.72
          return (
            <group key={idx} position={[lx, 0.035, 0.156]}>
              {/* Sharp bright 3D emission line bar */}
              <mesh>
                <boxGeometry args={[0.022, 0.22, 0.018]} />
                <meshStandardMaterial
                  color={ln.color}
                  emissive={ln.color}
                  emissiveIntensity={2.8}
                  roughness={0.15}
                />
              </mesh>
              {/* Soft translucent optical line halo */}
              <mesh position={[0, 0, 0.004]}>
                <boxGeometry args={[0.048, 0.23, 0.008]} />
                <meshBasicMaterial
                  color={ln.color}
                  transparent
                  opacity={0.28}
                  depthWrite={false}
                />
              </mesh>
            </group>
          )
        })}

        {/* Physical 3D bottom wavelength graduation scale */}
        <GraduatedTicks3D
          length={0.72}
          count={20}
          majorEvery={5}
          midEvery={0}
          tickLength={0.026}
          tickWidth={0.006}
          axis="x"
          spreadAxis="y"
          position={[0, -0.125, 0.154]}
          color="#64748b"
          majorColor="#e2e8f0"
        />

        {/* Clear protective viewing window */}
        <mesh position={[0, 0.02, 0.184]}>
          <planeGeometry args={[0.82, 0.3]} />
          <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.16} depthWrite={false} />
        </mesh>

        {/* Brass side inspection eyepiece loupe */}
        <mesh position={[0.5, 0.02, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.048, 0.06, 0.12, 18]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0.565, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.056, 0.048, 0.036, 18]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 6. α 粒子散射演示装置 (AlphaScatteringRig3D)
 * Port: foil (0, 0, 46) -> [0, 0.46, 0]
 * ============================================================================ */
export const AlphaScatteringRig3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const deg = Math.min(180, Math.max(0, Number(instance.params.detectorAngleDeg ?? 15)))
  const rad = (deg * Math.PI) / 180
  const scintillationGlow = deg <= 20 ? 1.8 : deg <= 90 ? 1.0 : 0.55
  const startDegRef = useRef(deg)

  const handleArmDown = usePartDrag({
    onStart: () => {
      startDegRef.current = deg
      onCommitHistory?.()
    },
    onDrag: (dx, dy) => {
      const next = Math.max(0, Math.min(180, Math.round((startDegRef.current + (dx + dy) * 0.6) / 5) * 5))
      onParamChange?.('detectorAngleDeg', next, false)
    },
    onPartDragChange
  })

  return (
    <group>
      {/* 4 machined leveling feet flush at y = 0 */}
      {[0, 1, 2, 3].map((i) => {
        const a = (i * Math.PI) / 2 + Math.PI / 4
        return (
          <mesh key={i} position={[Math.cos(a) * 0.72, 0.018, Math.sin(a) * 0.72]}>
            <cylinderGeometry args={[0.055, 0.065, 0.036, 14]} />
            <meshStandardMaterial {...MAT.rubber} />
          </mesh>
        )
      })}

      {/* Heavy brushed stainless cylindrical vacuum chamber base */}
      <mesh position={[0, 0.135, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.76, 0.78, 0.21, 40]} />
        <meshStandardMaterial {...MAT.darkSteel} />
      </mesh>
      {/* Side vacuum pump exhaust nozzle & brass needle valve */}
      <group position={[0, 0.13, -0.82]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.052, 0.058, 0.16, 16]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        <mesh position={[0, -0.09, 0]}>
          <cylinderGeometry args={[0.072, 0.072, 0.025, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>

      {/* Wide bolted stainless flange ring with 12 SlottedScrews + O-ring seal */}
      <mesh position={[0, 0.255, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.84, 0.84, 0.04, 42]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>
      {/* Dark rubber vacuum O-ring groove */}
      <mesh position={[0, 0.278, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.7, 0.012, 8, 40]} />
        <meshStandardMaterial {...MAT.rubber} />
      </mesh>
      {/* 12 flange perimeter bolts */}
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2
        return (
          <SlottedScrew
            key={i}
            position={[Math.cos(a) * 0.78, 0.279, Math.sin(a) * 0.78]}
            radius={0.022}
          />
        )
      })}

      {/* 36 radial physical 3D angular graduation ticks around lower flange skirt */}
      {Array.from({ length: 36 }).map((_, i) => {
        const a = (i / 36) * Math.PI * 2
        const isMaj = i % 9 === 0
        const isMid = !isMaj && i % 3 === 0
        const r = 0.82
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * r, 0.278, Math.sin(a) * r]}
            rotation={[0, -a, 0]}
          >
            <boxGeometry args={[isMaj ? 0.048 : isMid ? 0.032 : 0.02, 0.006, isMaj ? 0.01 : 0.007]} />
            <meshStandardMaterial color={isMaj ? '#dc2626' : '#0f172a'} />
          </mesh>
        )
      })}

      {/* Internal matte vacuum floor plate */}
      <mesh position={[0, 0.276, 0]} receiveShadow>
        <cylinderGeometry args={[0.68, 0.68, 0.008, 36]} />
        <meshStandardMaterial color="#1e293b" roughness={0.62} metalness={0.32} />
      </mesh>

      {/* ---- Internal Lead Alpha-Source Collimator Box (x = -0.46, y = 0.46) ---- */}
      <group position={[-0.46, 0.46, 0]}>
        {/* Support pedestal to chamber floor */}
        <mesh position={[0, -0.14, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.075, 0.1, 14]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {/* Heavy chamfered lead shielding block */}
        <ChamferedBox
          width={0.25}
          height={0.22}
          depth={0.22}
          bevel={0.014}
          color="#475569"
          metalness={0.58}
          roughness={0.48}
        />
        {/* Brass stepped collimator snout facing +X */}
        <mesh position={[0.155, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.036, 0.048, 0.08, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0.196, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.015, 0.015, 0.012, 12]} />
          <meshStandardMaterial color="#020617" roughness={0.9} />
        </mesh>
        {/* 3D geometric radiation trefoil warning badge on top face (zero CanvasTexture) */}
        <group position={[0, 0.114, 0]}>
          <mesh>
            <cylinderGeometry args={[0.058, 0.058, 0.006, 20]} />
            <meshStandardMaterial color="#facc15" roughness={0.35} />
          </mesh>
          {[0, 1, 2].map((wi) => {
            const wa = (wi * Math.PI * 2) / 3
            return (
              <mesh
                key={wi}
                position={[Math.cos(wa) * 0.028, 0.005, Math.sin(wa) * 0.028]}
                rotation={[0, -wa, 0]}
              >
                <boxGeometry args={[0.026, 0.005, 0.018]} />
                <meshStandardMaterial color="#111827" />
              </mesh>
            )
          })}
          <mesh position={[0, 0.006, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.006, 12]} />
            <meshStandardMaterial color="#111827" />
          </mesh>
        </group>
      </group>

      {/* ---- Central Holder Gripping Ultra-Thin Shimmering Gold Foil Leaf [0, 0.46, 0] ---- */}
      <group position={[0, 0.46, 0]}>
        <mesh position={[0, -0.155, 0]} castShadow>
          <cylinderGeometry args={[0.042, 0.058, 0.075, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Twin precision vertical brass frame posts + top/bottom clamping bars */}
        {([-0.145, 0.145] as const).map((fz, i) => (
          <mesh key={i} position={[0, 0, fz]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.3, 12]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        ))}
        <mesh position={[0, 0.145, 0]}>
          <boxGeometry args={[0.032, 0.018, 0.31]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0, -0.135, 0]}>
          <boxGeometry args={[0.032, 0.024, 0.31]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Ultra-thin shimmering gold foil leaf */}
        <mesh>
          <boxGeometry args={[0.008, 0.26, 0.26]} />
          <meshStandardMaterial
            {...MAT.gold}
            color="#facc15"
            metalness={0.96}
            roughness={0.12}
          />
        </mesh>
      </group>

      {/* ---- Collimated Incident Alpha Beam Rod & Subtle Scattered Trace ---- */}
      <group position={[0, 0.46, 0]}>
        {/* Incident collimated alpha beam from snout (-0.265) to gold foil (0) */}
        <mesh position={[-0.135, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.011, 0.011, 0.27, 10]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2.2} />
        </mesh>
        <mesh position={[-0.135, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.026, 0.026, 0.26, 10]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.24} depthWrite={false} />
        </mesh>
        {/* Dominant straight-through undeflected beam continuing to +X wall */}
        <mesh position={[0.34, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.008, 0.008, 0.68, 10]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.48} depthWrite={false} />
        </mesh>
      </group>

      {/* ---- Clear Acrylic Top Vacuum Bell Dome (r = 0.70, unobstructed view inside) ---- */}
      <group position={[0, 0.278, 0]}>
        {/* Cylindrical clear acrylic wall */}
        <mesh position={[0, 0.21, 0]}>
          <cylinderGeometry args={[0.7, 0.7, 0.42, 42, 1, true]} />
          <meshPhysicalMaterial
            {...MAT.clearAcrylic}
            opacity={0.17}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {/* Gently domed acrylic bell top lid */}
        <mesh position={[0, 0.42, 0]} scale={[1, 0.22, 1]}>
          <sphereGeometry args={[0.7, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial
            {...MAT.clearAcrylic}
            opacity={0.18}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {/* Upper stainless trim ring + top vacuum gauge cap */}
        <mesh position={[0, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.7, 0.014, 8, 42]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        <mesh position={[0, 0.57, 0]} castShadow>
          <cylinderGeometry args={[0.095, 0.11, 0.055, 20]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        <mesh position={[0, 0.61, 0]}>
          <cylinderGeometry args={[0.055, 0.055, 0.032, 18]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>

      {/* ---- Outer Rotating Arm with ZnS Fluorescent Screen & Brass Microscope ---- */}
      <group rotation={[0, -rad, 0]}>
        {/* Subtle deflected alpha trajectory hairline toward current detector angle */}
        {deg > 0 && (
          <mesh position={[0.35, 0.46, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.006, 0.006, 0.7, 8]} />
            <meshBasicMaterial
              color="#4ade80"
              transparent
              opacity={deg <= 25 ? 0.55 : deg <= 90 ? 0.34 : 0.22}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* Rotating stainless track ring around chamber base */}
        <mesh position={[0, 0.135, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.79, 0.022, 10, 42]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>

        {/* Radial support arm + vertical microscope stanchion column outside r = 0.70 bell */}
        <mesh position={[0.88, 0.14, 0]} castShadow>
          <boxGeometry args={[0.24, 0.048, 0.12]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        <mesh position={[0.94, 0.295, 0]} castShadow>
          <cylinderGeometry args={[0.032, 0.04, 0.32, 14]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        {/* Brass clamping collar on stanchion */}
        <mesh position={[0.94, 0.42, 0]} castShadow>
          <cylinderGeometry args={[0.052, 0.052, 0.075, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>

        {/* ZnS fluorescent scintillation screen right outside acrylic wall at x = 0.725 */}
        <group position={[0.725, 0.46, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.024, 0.175, 0.175]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
          <mesh position={[-0.01, 0, 0]}>
            <boxGeometry args={[0.012, 0.14, 0.14]} />
            <meshStandardMaterial
              color="#86efac"
              emissive="#22c55e"
              emissiveIntensity={scintillationGlow}
              roughness={0.28}
            />
          </mesh>
          {/* Scintillation flash spark dots */}
          <mesh position={[-0.018, 0.015, 0.01]}>
            <sphereGeometry args={[0.012, 8, 8]} />
            <meshBasicMaterial color="#dcfce7" />
          </mesh>
          <mesh position={[-0.018, -0.02, -0.018]}>
            <sphereGeometry args={[0.009, 8, 8]} />
            <meshBasicMaterial color="#bbf7d0" />
          </mesh>
        </group>

        {/* Brass observation microscope assembly extending radially from x = 0.74 to 1.12 (draggable 0°–180°!) */}
        <group
          position={[0.92, 0.46, 0]}
          onPointerOver={(e) => {
            e.stopPropagation()
            document.body.style.cursor = 'grab'
          }}
          onPointerOut={(e) => {
            e.stopPropagation()
            document.body.style.cursor = ''
          }}
          onPointerDown={handleArmDown}
        >
          {/* Tapered brass objective nosepiece peering directly at ZnS screen */}
          <mesh position={[-0.145, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.05, 0.036, 0.08, 18]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Main microscope optical barrel */}
          <mesh position={[-0.015, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.056, 0.056, 0.2, 20]} />
            <meshStandardMaterial color="#14532d" metalness={0.5} roughness={0.3} />
          </mesh>
          {/* Twin knurled brass focusing wheels on sides */}
          {([-0.072, 0.072] as const).map((wz, i) => (
            <mesh key={i} position={[-0.02, -0.02, wz]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.036, 0.036, 0.024, 16]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
          ))}
          {/* Brass eyepiece draw tube */}
          <mesh position={[0.125, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.042, 0.046, 0.095, 18]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Flared black rubber eyepiece cup */}
          <mesh position={[0.185, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.058, 0.044, 0.042, 18]} />
            <meshStandardMaterial {...MAT.rubber} />
          </mesh>
        </group>
      </group>
    </group>
  )
}
