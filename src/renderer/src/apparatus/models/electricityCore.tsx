import React, { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Apparatus3DRenderProps } from '@renderer/core/types'
import {
  AnalogMeter3D,
  ChamferedBox,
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
import {
  getBakeliteDeckTexture,
  getPsuFaceplateTexture,
  getRheostatCoilTexture,
  getSpecNameplateTexture
} from '@renderer/apparatus/models/shared/labTextures'

/** Pure visual EIA 4-band resistor color lookup table (0..9) */
const EIA_DIGIT_COLORS = [
  '#18181b', // 0 Black
  '#78350f', // 1 Brown
  '#dc2626', // 2 Red
  '#f97316', // 3 Orange
  '#eab308', // 4 Yellow
  '#16a34a', // 5 Green
  '#2563eb', // 6 Blue
  '#7c3aed', // 7 Violet
  '#64748b', // 8 Grey
  '#f8fafc'  // 9 White
] as const

const EIA_GOLD = '#d4a23a'

function getEiaBands(resistanceOhm: number): { color: string; metallic?: boolean }[] {
  const r = Math.max(1, Math.min(999, Math.round(resistanceOhm)))
  if (r < 10) {
    // e.g. 5 Ω -> 5, 0, ×0.1 (Gold), ±5% (Gold)
    return [
      { color: EIA_DIGIT_COLORS[r] },
      { color: EIA_DIGIT_COLORS[0] },
      { color: EIA_GOLD, metallic: true },
      { color: EIA_GOLD, metallic: true }
    ]
  }
  if (r < 100) {
    // e.g. 10 Ω -> 1, 0, ×1 (Black), ±5% (Gold)
    const d1 = Math.floor(r / 10)
    const d2 = r % 10
    return [
      { color: EIA_DIGIT_COLORS[d1] },
      { color: EIA_DIGIT_COLORS[d2] },
      { color: EIA_DIGIT_COLORS[0] },
      { color: EIA_GOLD, metallic: true }
    ]
  }
  // 100..999 Ω -> d1, d2, ×10 (Brown), ±5% (Gold)
  const d1 = Math.floor(r / 100)
  const d2 = Math.floor((r % 100) / 10)
  return [
    { color: EIA_DIGIT_COLORS[d1] },
    { color: EIA_DIGIT_COLORS[d2] },
    { color: EIA_DIGIT_COLORS[1] },
    { color: EIA_GOLD, metallic: true }
  ]
}

/** Tiny 3D embossed unit glyph ('V' | 'A' | '+' | '-') for benchtop front panels */
const PanelGlyph3D: React.FC<{
  glyph: 'V' | 'A' | '+' | '-'
  color: string
  position: [number, number, number]
  emissive?: boolean
}> = ({ glyph, color, position, emissive = false }) => {
  const matProps = emissive
    ? { color, emissive: color, emissiveIntensity: 1.2, roughness: 0.25 }
    : { color, roughness: 0.4 }
  return (
    <group position={position}>
      {glyph === 'V' && (
        <>
          <mesh position={[-0.016, 0, 0]} rotation={[0, 0, 0.28]}>
            <boxGeometry args={[0.011, 0.075, 0.008]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          <mesh position={[0.016, 0, 0]} rotation={[0, 0, -0.28]}>
            <boxGeometry args={[0.011, 0.075, 0.008]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
        </>
      )}
      {glyph === 'A' && (
        <>
          <mesh position={[-0.017, 0, 0]} rotation={[0, 0, -0.28]}>
            <boxGeometry args={[0.011, 0.075, 0.008]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          <mesh position={[0.017, 0, 0]} rotation={[0, 0, 0.28]}>
            <boxGeometry args={[0.011, 0.075, 0.008]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          <mesh position={[0, -0.01, 0]}>
            <boxGeometry args={[0.04, 0.01, 0.008]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
        </>
      )}
      {glyph === '+' && (
        <>
          <mesh>
            <boxGeometry args={[0.056, 0.013, 0.008]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.013, 0.056, 0.008]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
        </>
      )}
      {glyph === '-' && (
        <mesh>
          <boxGeometry args={[0.056, 0.013, 0.008]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      )}
    </group>
  )
}

/* ============================================================================
 * 1. 学生直流稳压电源 (DcPowerSupply3D)
 * Ports: pos (-48, 74, 28) -> [-0.48, 0.28, 0.74]
 *        neg (-12, 74, 28) -> [-0.12, 0.28, 0.74]
 * ============================================================================ */
export const DcPowerSupply3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  simOutput,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const voltage = Number(instance.params.voltage ?? 6)
  const powerOn = Boolean(instance.params.powerOn ?? true)
  const current = Math.max(0, Number(simOutput?.current ?? 0))
  const shortCircuit = Boolean(simOutput?.shortCircuit ?? false)
  const startVoltageRef = useRef(voltage)

  const voltStr = powerOn ? voltage.toFixed(1).padStart(4, ' ') : '----'
  const ampStr = powerOn ? Math.min(99.9, current).toFixed(2).padStart(4, ' ') : '----'

  const coarseAngle = (voltage / 15) * (Math.PI * 1.5) - Math.PI * 0.75
  const fineAngle = ((voltage % 2) / 2) * (Math.PI * 1.5) - Math.PI * 0.75
  const faceplateTex = useMemo(() => getPsuFaceplateTexture(), [])

  return (
    <group>
      <RubberFeet width={1.74} depth={1.2} radius={0.058} height={0.036} inset={0.14} />

      {/* Main powder-coated benchtop steel chassis */}
      <ChamferedBox
        width={1.8}
        height={1.04}
        depth={1.22}
        bevel={0.026}
        position={[0, 0.556, -0.02]}
        color="#203554"
        metalness={0.44}
        roughness={0.36}
      />

      {/* Top recessed ventilation slots & rear heatsink fins */}
      {[-0.42, -0.26, -0.1, 0.06, 0.22, 0.38].map((vx, i) => (
        <mesh key={i} position={[vx, 1.078, -0.28]}>
          <boxGeometry args={[0.08, 0.008, 0.34]} />
          <meshStandardMaterial color="#0f172a" roughness={0.75} />
        </mesh>
      ))}
      {[-0.45, -0.32, -0.19, -0.06, 0.07, 0.2].map((hx, i) => (
        <mesh key={i} position={[hx, 0.56, -0.65]} castShadow>
          <boxGeometry args={[0.032, 0.72, 0.055]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
      ))}
      {/* Rear IEC AC power inlet socket */}
      <group position={[0.52, 0.36, -0.635]}>
        <mesh>
          <boxGeometry args={[0.24, 0.17, 0.025]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
        {[-0.055, 0, 0.055].map((px, i) => (
          <mesh key={i} position={[px, i === 1 ? 0.025 : -0.02, -0.018]}>
            <boxGeometry args={[0.016, 0.04, 0.024]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        ))}
      </group>

      {/* Side cooling louver vents on both left (-X) and right (+X) panels */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 0.902, 0.56, -0.04]}>
          <mesh>
            <boxGeometry args={[0.012, 0.5, 0.68]} />
            <meshStandardMaterial color="#0b1220" roughness={0.85} />
          </mesh>
          {[-0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18].map((ly, li) => (
            <mesh key={li} position={[side * 0.01, ly, 0]} rotation={[0, 0, side * 0.32]}>
              <boxGeometry args={[0.028, 0.014, 0.62]} />
              <meshStandardMaterial color="#2b456b" metalness={0.5} roughness={0.34} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Recessed front panel surround bezel (4 outer steel perimeter rails) */}
      <mesh position={[0, 1.036, 0.605]} castShadow>
        <boxGeometry args={[1.76, 0.06, 0.05]} />
        <meshStandardMaterial color="#17253b" metalness={0.45} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.076, 0.605]} castShadow>
        <boxGeometry args={[1.76, 0.06, 0.05]} />
        <meshStandardMaterial color="#17253b" metalness={0.45} roughness={0.35} />
      </mesh>
      <mesh position={[-0.85, 0.556, 0.605]} castShadow>
        <boxGeometry args={[0.06, 0.96, 0.05]} />
        <meshStandardMaterial color="#17253b" metalness={0.45} roughness={0.35} />
      </mesh>
      <mesh position={[0.85, 0.556, 0.605]} castShadow>
        <boxGeometry args={[0.06, 0.96, 0.05]} />
        <meshStandardMaterial color="#17253b" metalness={0.45} roughness={0.35} />
      </mesh>

      {/* Recessed brushed-aluminum silkscreened instrument front faceplate */}
      <mesh position={[0, 0.556, 0.59]} receiveShadow>
        <boxGeometry args={[1.64, 0.9, 0.018]} />
        <meshStandardMaterial map={faceplateTex} metalness={0.34} roughness={0.32} />
      </mesh>
      {/* Subtle dark divider groove separating display bay & control deck */}
      <mesh position={[0, 0.615, 0.601]}>
        <boxGeometry args={[1.56, 0.012, 0.008]} />
        <meshStandardMaterial color="#475569" roughness={0.5} />
      </mesh>
      {/* Front corner chassis screws */}
      {[
        [-0.78, 0.96],
        [0.78, 0.96],
        [-0.78, 0.15],
        [0.78, 0.15]
      ].map(([sx, sy], i) => (
        <SlottedScrew key={i} position={[sx, sy, 0.602]} rotation={[Math.PI / 2, 0, 0]} radius={0.02} />
      ))}

      {/* Dual live SevenSegmentDisplay3D readouts: Voltage (Emerald) & Current (Amber) */}
      <SevenSegmentDisplay3D
        value={voltStr}
        position={[-0.41, 0.8, 0.604]}
        bezelWidth={0.56}
        bezelHeight={0.22}
        color="#22c55e"
        emissive={powerOn}
      />
      <PanelGlyph3D glyph="V" color={powerOn ? '#16a34a' : '#475569'} position={[-0.075, 0.8, 0.604]} emissive={powerOn} />

      <SevenSegmentDisplay3D
        value={ampStr}
        position={[0.31, 0.8, 0.604]}
        bezelWidth={0.56}
        bezelHeight={0.22}
        color="#f59e0b"
        emissive={powerOn}
      />
      <PanelGlyph3D glyph="A" color={powerOn ? '#d97706' : '#475569'} position={[0.65, 0.8, 0.604]} emissive={powerOn} />

      {/* Short-circuit red warning LED + normal CV indicator LED */}
      <group position={[0.73, 0.87, 0.604]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.044, 0.048, 0.018, 16]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <sphereGeometry args={[0.032, 14, 14]} />
          <meshStandardMaterial
            color={shortCircuit ? '#ef4444' : '#450a0a'}
            emissive={shortCircuit ? '#ef4444' : '#000000'}
            emissiveIntensity={shortCircuit ? 3.4 : 0}
            roughness={0.2}
          />
        </mesh>
        {shortCircuit && (
          <mesh position={[0, 0, 0.016]}>
            <sphereGeometry args={[0.07, 14, 14]} />
            <meshBasicMaterial color="#ef4444" transparent opacity={0.32} depthWrite={false} />
          </mesh>
        )}
      </group>
      <group position={[0.73, 0.72, 0.604]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.032, 0.036, 0.016, 14]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        <mesh position={[0, 0, 0.01]}>
          <sphereGeometry args={[0.022, 12, 12]} />
          <meshStandardMaterial
            color={powerOn && !shortCircuit ? '#22c55e' : '#334155'}
            emissive={powerOn && !shortCircuit ? '#22c55e' : '#000000'}
            emissiveIntensity={powerOn && !shortCircuit ? 2.0 : 0}
          />
        </mesh>
      </group>

      {/* Main power ToggleSwitch3D — click/tap directly on the PSU switch */}
      <ToggleSwitch3D
        position={[-0.64, 0.49, 0.602]}
        rotation={[Math.PI / 2, 0, 0]}
        on={powerOn}
        scale={0.9}
        onToggle={() => onParamChange?.('powerOn', !powerOn)}
      />

      {/* Coarse & Fine voltage RotaryKnob3D controls — tap to step or drag smoothly */}
      <RotaryKnob3D
        position={[0.24, 0.34, 0.602]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.125}
        height={0.11}
        angleRad={coarseAngle}
        color="#1e293b"
        accentColor="#38bdf8"
        ticks={11}
        onTap={() => {
          const next = voltage >= 15 ? 0 : Math.min(15, Math.round((voltage + 1) * 2) / 2)
          onParamChange?.('voltage', next, true)
        }}
        onDragStart={() => {
          startVoltageRef.current = voltage
          onCommitHistory?.()
        }}
        onDragDelta={(dx, dy) => {
          const deltaV = (dx - dy) * 0.04
          const next = Math.max(0, Math.min(15, Math.round((startVoltageRef.current + deltaV) * 2) / 2))
          onParamChange?.('voltage', next, false)
        }}
        onPartDragChange={onPartDragChange}
      />
      <RotaryKnob3D
        position={[0.6, 0.34, 0.602]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.088}
        height={0.095}
        angleRad={fineAngle}
        color="#334155"
        accentColor="#f59e0b"
        ticks={9}
        onTap={() => {
          const next = voltage >= 15 ? 0 : Math.min(15, Math.round((voltage + 0.5) * 10) / 10)
          onParamChange?.('voltage', next, true)
        }}
        onDragStart={() => {
          startVoltageRef.current = voltage
          onCommitHistory?.()
        }}
        onDragDelta={(dx, dy) => {
          const deltaV = (dx - dy) * 0.012
          const next = Math.max(0, Math.min(15, Math.round((startVoltageRef.current + deltaV) * 10) / 10))
          onParamChange?.('voltage', next, false)
        }}
        onPartDragChange={onPartDragChange}
      />

      {/* Recessed output terminal escutcheon plate + red/black KnurledBindingPosts aligned to pos/neg */}
      <mesh position={[-0.3, 0.28, 0.601]}>
        <boxGeometry args={[0.64, 0.28, 0.012]} />
        <meshStandardMaterial color="#1e293b" roughness={0.44} metalness={0.22} />
      </mesh>
      <PanelGlyph3D glyph="+" color="#ef4444" position={[-0.48, 0.455, 0.604]} />
      <PanelGlyph3D glyph="-" color="#334155" position={[-0.12, 0.455, 0.604]} />

      <KnurledBindingPost
        position={[-0.48, 0.28, 0.606]}
        rotation={[Math.PI / 2, 0, 0]}
        color="#dc2626"
        scale={0.86}
      />
      <KnurledBindingPost
        position={[-0.12, 0.28, 0.606]}
        rotation={[Math.PI / 2, 0, 0]}
        color="#111827"
        scale={0.86}
      />
    </group>
  )
}

/* ============================================================================
 * 2. 单刀单掷开关 (SpstSwitch3D)
 * Ports: t1 (-28, 0, 24) -> [-0.28, 0.24, 0]
 *        t2 ( 28, 0, 24) -> [ 0.28, 0.24, 0]
 * ============================================================================ */
export const SpstSwitch3D: React.FC<Apparatus3DRenderProps> = ({ instance, onParamChange }) => {
  const closed = Boolean(instance.params.closed ?? false)
  const [bladeHovered, setBladeHovered] = useState(false)
  const deckTex = useMemo(() => getBakeliteDeckTexture('switch'), [])

  // Turned crimson bakelite handle grip profile
  const handleGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.016, 0.0),
      new THREE.Vector2(0.022, 0.015),
      new THREE.Vector2(0.018, 0.042),
      new THREE.Vector2(0.036, 0.075),
      new THREE.Vector2(0.044, 0.112),
      new THREE.Vector2(0.038, 0.145),
      new THREE.Vector2(0.02, 0.162),
      new THREE.Vector2(0.0, 0.168)
    ]
    const g = new THREE.LatheGeometry(pts, 18)
    g.computeVertexNormals()
    return g
  }, [])

  useEffect(() => () => handleGeo.dispose(), [handleGeo])

  return (
    <group>
      <RubberFeet width={0.72} depth={0.38} radius={0.032} height={0.018} inset={0.07} />

      {/* Chamfered matte-black phenolic base + white silkscreened switch IEC symbol */}
      <ChamferedBox
        width={0.78}
        height={0.105}
        depth={0.44}
        bevel={0.016}
        position={[0, 0.07, 0]}
        color="#1a1e25"
        metalness={0.1}
        roughness={0.38}
      />
      <mesh position={[0, 0.1235, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[0.72, 0.38]} />
        <meshStandardMaterial map={deckTex} roughness={0.36} metalness={0.06} />
      </mesh>

      {/* 4 corner mounting screws */}
      {[
        [-0.315, -0.155],
        [0.315, -0.155],
        [-0.315, 0.155],
        [0.315, 0.155]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.126, sz]} radius={0.016} />
      ))}

      {/* Satin nickel-plated conductor bus plates linking binding posts to hinge & jaws */}
      <mesh position={[-0.22, 0.13, 0]} receiveShadow>
        <boxGeometry args={[0.21, 0.012, 0.092]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      <mesh position={[0.22, 0.13, 0]} receiveShadow>
        <boxGeometry args={[0.21, 0.012, 0.092]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>

      {/* Binding posts aligned to t1 [-0.28, 0.24, 0] and t2 [0.28, 0.24, 0] */}
      <KnurledBindingPost position={[-0.28, 0.132, 0]} color="#111827" scale={0.72} />
      <KnurledBindingPost position={[0.28, 0.132, 0]} color="#dc2626" scale={0.72} />

      {/* Machined copper hinge pillar (twin cheeks + brass pivot pin) */}
      <group position={[-0.155, 0.134, 0]}>
        <mesh position={[0, 0.012, 0]}>
          <boxGeometry args={[0.072, 0.024, 0.088]} />
          <meshStandardMaterial {...MAT.copper} />
        </mesh>
        {([-0.028, 0.028] as const).map((cz, i) => (
          <mesh key={i} position={[0, 0.056, cz]} castShadow>
            <boxGeometry args={[0.068, 0.095, 0.016]} />
            <meshStandardMaterial {...MAT.copper} />
          </mesh>
        ))}
        {/* Horizontal brass pivot axle & hex nut */}
        <mesh position={[0, 0.062, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.096, 12]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0, 0.062, 0.048]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.023, 0.023, 0.016, 6]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>

      {/* Twin spring-copper contact jaw blades gripping the knife blade */}
      <group position={[0.155, 0.134, 0]}>
        <mesh position={[0, 0.012, 0]}>
          <boxGeometry args={[0.076, 0.024, 0.086]} />
          <meshStandardMaterial {...MAT.copper} />
        </mesh>
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[0, 0.022, side * 0.024]}>
            <mesh position={[0, 0.046, 0]} castShadow>
              <boxGeometry args={[0.066, 0.092, 0.011]} />
              <meshStandardMaterial {...MAT.copper} />
            </mesh>
            {/* Flared upper spring lead-in tip */}
            <mesh position={[0, 0.104, side * 0.008]} rotation={[side * 0.36, 0, 0]}>
              <boxGeometry args={[0.066, 0.032, 0.01]} />
              <meshStandardMaterial {...MAT.copper} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Hinged satin-silver knife blade pivoting cleanly with closed state — tap directly to toggle */}
      <group position={[-0.155, 0.196, 0]} rotation={[0, 0, closed ? 0 : 0.78]}>
        <mesh position={[0.185, 0, 0]} castShadow>
          <boxGeometry args={[0.41, 0.038, 0.022]} />
          <meshStandardMaterial
            {...MAT.chrome}
            emissive={bladeHovered ? '#38bdf8' : '#000000'}
            emissiveIntensity={bladeHovered ? 0.3 : 0}
          />
        </mesh>
        {/* Generous touch/click hitbox along knife arm & insulated handle */}
        <mesh
          position={[0.3, 0.02, 0]}
          onPointerOver={(e) => {
            e.stopPropagation()
            setBladeHovered(true)
            document.body.style.cursor = 'pointer'
          }}
          onPointerOut={(e) => {
            e.stopPropagation()
            setBladeHovered(false)
            document.body.style.cursor = ''
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onParamChange?.('closed', !closed, true)
          }}
        >
          <boxGeometry args={[0.62, 0.22, 0.24]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {/* Contact ridge strip */}
        <mesh position={[0.31, -0.014, 0]}>
          <boxGeometry args={[0.09, 0.012, 0.026]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Brass ferrule + turned crimson bakelite insulated grip */}
        <group position={[0.382, 0.018, 0]} rotation={[0, 0, -0.18]}>
          <mesh position={[0, 0.01, 0]} castShadow>
            <cylinderGeometry args={[0.024, 0.022, 0.024, 14]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          <mesh geometry={handleGeo} position={[0, 0.018, 0]} castShadow>
            <meshStandardMaterial color="#1f242d" roughness={0.34} metalness={0.08} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/* ============================================================================
 * 3. 定值电阻 (FixedResistor3D)
 * Ports: t1 (-36, 0, 24) -> [-0.36, 0.24, 0]
 *        t2 ( 36, 0, 24) -> [ 0.36, 0.24, 0]
 * ============================================================================ */
export const FixedResistor3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const resistance = Number(instance.params.resistance ?? 10)
  const bands = useMemo(() => getEiaBands(resistance), [resistance])
  const bandX = [-0.105, -0.056, -0.008, 0.092]
  const labelStr = `${resistance}Ω`
  const deckTex = useMemo(() => getBakeliteDeckTexture('resistor', labelStr), [labelStr])
  const badgeTex = useMemo(
    () => getSpecNameplateTexture(labelStr, '#166534', '#f8fafc', 'rgba(255,255,255,0.55)'),
    [labelStr]
  )

  return (
    <group>
      <RubberFeet width={0.86} depth={0.42} radius={0.032} height={0.018} inset={0.07} />

      {/* Chamfered matte-black phenolic lab module base + white silkscreened resistor IEC symbol */}
      <ChamferedBox
        width={0.94}
        height={0.105}
        depth={0.48}
        bevel={0.016}
        position={[0, 0.07, 0]}
        color="#1a1e25"
        metalness={0.1}
        roughness={0.38}
      />
      <mesh position={[0, 0.1235, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[0.86, 0.42]} />
        <meshStandardMaterial map={deckTex} roughness={0.36} metalness={0.06} />
      </mesh>
      {[
        [-0.38, -0.155],
        [0.38, -0.155],
        [-0.38, 0.155],
        [0.38, 0.155]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.126, sz]} radius={0.016} />
      ))}

      {/* Satin nickel-plated bus strips & solder lug turrets */}
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <mesh position={[side * 0.31, 0.132, 0]} receiveShadow>
            <boxGeometry args={[0.16, 0.012, 0.072]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          {/* Brass solder turret post */}
          <mesh position={[side * 0.255, 0.156, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.026, 0.036, 12]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Solder fillet */}
          <mesh position={[side * 0.255, 0.175, 0]}>
            <coneGeometry args={[0.022, 0.018, 12]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          {/* Tinned bent copper lead wire: vertical drop + elbow + axial stub */}
          <mesh position={[side * 0.255, 0.218, 0]} castShadow>
            <cylinderGeometry args={[0.013, 0.013, 0.095, 10]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          <mesh position={[side * 0.255, 0.265, 0]}>
            <sphereGeometry args={[0.015, 10, 10]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
          <mesh position={[side * 0.222, 0.265, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.013, 0.013, 0.068, 10]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
        </group>
      ))}

      {/* Binding posts aligned to t1 [-0.36, 0.24, 0] and t2 [0.36, 0.24, 0] */}
      <KnurledBindingPost position={[-0.36, 0.132, 0]} color="#dc2626" scale={0.72} />
      <KnurledBindingPost position={[0.36, 0.132, 0]} color="#111827" scale={0.72} />

      {/* Precision emerald-enameled tubular wirewound power resistor + printed Ω label + EIA bands */}
      <group position={[0, 0.265, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.068, 0.068, 0.31, 24]} />
          <meshStandardMaterial color="#15803d" roughness={0.28} metalness={0.14} />
        </mesh>
        {/* Crisp top resistance value decal on resistor sleeve */}
        <mesh position={[0.01, 0.071, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.16, 0.064]} />
          <meshStandardMaterial map={badgeTex} roughness={0.3} />
        </mesh>
        {/* Pressed satin-steel end caps */}
        {([-1, 1] as const).map((side) => (
          <group key={side}>
            <mesh position={[side * 0.155, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.076, 0.076, 0.048, 24]} />
              <meshStandardMaterial color="#166534" roughness={0.28} metalness={0.12} />
            </mesh>
            <mesh position={[side * 0.184, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.073, 0.073, 0.024, 22]} />
              <meshStandardMaterial {...MAT.chrome} />
            </mesh>
          </group>
        ))}

        {/* 4 raised 3D EIA color-code band rings */}
        {bands.map((band, idx) => (
          <mesh key={idx} position={[bandX[idx], 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.0705, 0.0705, 0.02, 24]} />
            <meshStandardMaterial
              color={band.color}
              metalness={band.metallic ? 0.86 : 0.1}
              roughness={band.metallic ? 0.22 : 0.34}
            />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/* ============================================================================
 * 4. 滑动变阻器 (SlideRheostat3D)
 * Ports: A (-96,  20, 20) -> [-0.96, 0.20,  0.20]
 *        B ( 96,  20, 20) -> [ 0.96, 0.20,  0.20]
 *        C (-96, -18, 74) -> [-0.96, 0.74, -0.18]
 *        D ( 96, -18, 74) -> [ 0.96, 0.74, -0.18]
 * ============================================================================ */
export const SlideRheostat3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const ratio = Math.min(1, Math.max(0, Number(instance.params.sliderPos ?? instance.params.sliderRatio ?? 0.5)))
  const maxR = Math.round(Number(instance.params.maxResistance ?? 20))
  const sliderX = -0.64 + ratio * 1.28
  const startRatioRef = useRef(ratio)
  const [wiperHovered, setWiperHovered] = useState(false)
  const specPlateTex = useMemo(() => getSpecNameplateTexture(`${maxR}Ω 2A`), [maxR])
  const coilTex = useMemo(() => getRheostatCoilTexture(), [])

  const handleWiperDown = usePartDrag({
    onStart: () => {
      startRatioRef.current = ratio
      onCommitHistory?.()
    },
    onDrag: (dxPx) => {
      const next = Math.max(0, Math.min(1, Math.round((startRatioRef.current + dxPx / 220) * 50) / 50))
      onParamChange?.('sliderPos', next, false)
    },
    onPartDragChange
  })

  return (
    <group>
      <RubberFeet width={1.92} depth={0.56} radius={0.042} height={0.024} inset={0.08} />

      {/* Twin die-cast metal A-frame end brackets */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 0.84, 0, 0]}>
          {/* Cast foot plate */}
          <ChamferedBox
            width={0.2}
            height={0.056}
            depth={0.58}
            bevel={0.01}
            position={[0, 0.052, 0]}
            color="#262f3d"
            metalness={0.55}
            roughness={0.52}
          />
          {/* Front & rear angled A-frame legs */}
          <mesh position={[0, 0.39, 0.12]} rotation={[-0.31, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.11, 0.68, 0.072]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>
          <mesh position={[0, 0.39, -0.12]} rotation={[0.31, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.11, 0.68, 0.072]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>
          {/* Central porcelain-core hub clamp */}
          <mesh position={[0, 0.36, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.212, 0.212, 0.12, 24]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>
          <SlottedScrew
            position={[side * 0.062, 0.36, 0]}
            rotation={[0, 0, -side * (Math.PI / 2)]}
            radius={0.022}
          />
          {/* Upper slide-rod boss */}
          <mesh position={[0, 0.71, 0]} castShadow>
            <boxGeometry args={[0.14, 0.11, 0.14]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>

          {/* Lower front terminal wing supporting posts A & B at [±0.96, 0.20, 0.20] */}
          <mesh position={[side * 0.1, 0.06, 0.2]} castShadow>
            <boxGeometry args={[0.18, 0.044, 0.17]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>
          {/* Copper bus strap connecting lower terminal to winding end-ring */}
          <mesh position={[side * 0.02, 0.15, 0.18]} rotation={[0.24, 0, side * 0.38]}>
            <boxGeometry args={[0.028, 0.18, 0.016]} />
            <meshStandardMaterial {...MAT.copper} />
          </mesh>

          {/* Upper rear terminal ear supporting posts C & D at [±0.96, 0.74, -0.18] */}
          <mesh position={[side * 0.08, 0.6, -0.14]} castShadow>
            <boxGeometry args={[0.22, 0.04, 0.22]} />
            <meshStandardMaterial {...MAT.castIron} />
          </mesh>
          {/* Brass bridge linking chrome slide rod to top binding post */}
          <mesh position={[side * 0.08, 0.665, -0.09]} rotation={[0.55, 0, 0]}>
            <boxGeometry args={[0.06, 0.02, 0.18]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        </group>
      ))}

      {/* Porcelain ceramic core cylinder */}
      <mesh position={[0, 0.36, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.178, 0.178, 1.66, 28]} />
        <meshStandardMaterial {...MAT.ceramic} />
      </mesh>
      {/* Metallic coil end-termination clamp rings */}
      {([-0.75, 0.75] as const).map((ex, i) => (
        <mesh key={i} position={[ex, 0.36, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.196, 0.196, 0.048, 24]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      ))}

      {/* Tightly-wound constantan metallic resistance-wire sleeve wrapped smoothly over glazed porcelain core */}
      <mesh position={[0, 0.36, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.194, 0.194, 1.44, 48]} />
        <meshStandardMaterial
          map={coilTex}
          bumpMap={coilTex}
          bumpScale={0.012}
          metalness={0.78}
          roughness={0.32}
        />
      </mesh>
      {/* Burnished bright brushed-metal wiper contact track along top of winding */}
      <mesh position={[0, 0.556, 0]}>
        <boxGeometry args={[1.44, 0.008, 0.044]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>

      {/* Upper polished chrome slide bar + end hex locknuts */}
      <mesh position={[0, 0.71, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.028, 0.028, 1.92, 18]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      {([-0.96, 0.96] as const).map((nx, i) => (
        <mesh key={i} position={[nx, 0.71, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.044, 0.044, 0.028, 6]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      ))}

      {/* Sliding wiper carriage driven by sliderPos */}
      <group position={[sliderX, 0.71, 0]}>
        {/* Steel rod-riding carriage sleeve */}
        <mesh castShadow>
          <boxGeometry args={[0.22, 0.1, 0.13]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {/* Twin side guide cheeks */}
        {([-0.068, 0.068] as const).map((gz, i) => (
          <mesh key={i} position={[0, -0.055, gz]} castShadow>
            <boxGeometry args={[0.16, 0.12, 0.016]} />
            <meshStandardMaterial {...MAT.steel} />
          </mesh>
        ))}

        {/* Curved phosphor-bronze contact brush fingers pressing onto coil winding */}
        {([-0.04, 0, 0.04] as const).map((bx, bi) => (
          <group key={bi} position={[bx, -0.048, 0]}>
            <mesh position={[0, -0.048, 0.026]} rotation={[0.28, 0, 0]}>
              <boxGeometry args={[0.026, 0.115, 0.01]} />
              <meshStandardMaterial color="#d97706" metalness={0.9} roughness={0.22} />
            </mesh>
            <mesh position={[0, -0.048, -0.026]} rotation={[-0.28, 0, 0]}>
              <boxGeometry args={[0.026, 0.115, 0.01]} />
              <meshStandardMaterial color="#d97706" metalness={0.9} roughness={0.22} />
            </mesh>
            {/* Wiper shoe riding directly on burnished top coil track */}
            <mesh position={[0, -0.105, 0]}>
              <boxGeometry args={[0.028, 0.016, 0.072]} />
              <meshStandardMaterial {...MAT.copper} />
            </mesh>
          </group>
        ))}

        {/* Front crimson wiper position arrow */}
        <mesh position={[0, -0.02, 0.082]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.026, 0.055, 4]} />
          <meshStandardMaterial color="#dc2626" roughness={0.35} />
        </mesh>

        {/* Knurled dark bakelite thumb-grip knob (directly draggable left/right along slide rail!) */}
        <ChamferedBox
          width={0.26}
          height={0.12}
          depth={0.28}
          bevel={0.022}
          position={[0, 0.11, 0]}
          color={wiperHovered ? '#334155' : '#1b2028'}
          metalness={0.12}
          roughness={0.34}
        />
        {/* Generous touch/drag hitbox around sliding wiper knob */}
        <mesh
          position={[0, 0.11, 0]}
          onPointerOver={(e) => {
            e.stopPropagation()
            setWiperHovered(true)
            document.body.style.cursor = 'ew-resize'
          }}
          onPointerOut={(e) => {
            e.stopPropagation()
            setWiperHovered(false)
            document.body.style.cursor = ''
          }}
          onPointerDown={handleWiperDown}
        >
          <boxGeometry args={[0.42, 0.28, 0.42]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {/* Molded finger grip ridges along front & back of thumb-grip */}
        {[-0.08, -0.04, 0, 0.04, 0.08].map((rx, ri) => (
          <React.Fragment key={ri}>
            <mesh position={[rx, 0.11, 0.142]}>
              <boxGeometry args={[0.014, 0.085, 0.01]} />
              <meshStandardMaterial color="#0f172a" roughness={0.5} />
            </mesh>
            <mesh position={[rx, 0.11, -0.142]}>
              <boxGeometry args={[0.014, 0.085, 0.01]} />
              <meshStandardMaterial color="#0f172a" roughness={0.5} />
            </mesh>
          </React.Fragment>
        ))}
        <SlottedScrew position={[0, 0.172, 0]} radius={0.022} color="#d4a23a" />
        {/* Iconic upright black-and-white printed rheostat spec nameplate ("20Ω 2A") atop wiper knob */}
        <group position={[0, 0.24, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.36, 0.135, 0.024]} />
            <meshStandardMaterial color="#171b22" roughness={0.36} metalness={0.22} />
          </mesh>
          <mesh position={[0, 0, 0.013]}>
            <planeGeometry args={[0.34, 0.12]} />
            <meshStandardMaterial map={specPlateTex} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, -0.013]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.34, 0.12]} />
            <meshStandardMaterial map={specPlateTex} roughness={0.35} />
          </mesh>
        </group>
      </group>

      {/* All 4 KnurledBindingPosts aligned to A, B, C, D ports */}
      <KnurledBindingPost position={[-0.96, 0.08, 0.2]} color="#111827" scale={0.78} />
      <KnurledBindingPost position={[0.96, 0.08, 0.2]} color="#111827" scale={0.78} />
      <KnurledBindingPost position={[-0.96, 0.62, -0.18]} color="#dc2626" scale={0.78} />
      <KnurledBindingPost position={[0.96, 0.62, -0.18]} color="#dc2626" scale={0.78} />
    </group>
  )
}

/* ============================================================================
 * 5. 小灯泡座 (LightBulb3D)
 * Ports: t1 (-26, 14, 24) -> [-0.26, 0.24, 0.14]
 *        t2 ( 26, 14, 24) -> [ 0.26, 0.24, 0.14]
 * ============================================================================ */
export const LightBulb3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const rawGlow = Number(simOutput?.brightness ?? (instance.params.previewLit ? 0.85 : 0))
  const glow = Math.min(1.4, Math.max(0, rawGlow))
  const lit = glow > 0.03
  const hot = glow > 0.9
  const deckTex = useMemo(() => getBakeliteDeckTexture('bulb'), [])

  return (
    <group>
      <RubberFeet width={0.68} depth={0.48} radius={0.03} height={0.016} inset={0.065} />

      {/* Chamfered matte-black bakelite lamp-holder base + white silkscreened bulb IEC symbol */}
      <ChamferedBox
        width={0.74}
        height={0.105}
        depth={0.54}
        bevel={0.016}
        position={[0, 0.068, 0]}
        color="#1a1e25"
        metalness={0.1}
        roughness={0.38}
      />
      <mesh position={[0, 0.1215, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[0.68, 0.48]} />
        <meshStandardMaterial map={deckTex} roughness={0.36} metalness={0.06} />
      </mesh>
      {[
        [-0.3, -0.195],
        [0.3, -0.195],
        [-0.3, 0.195],
        [0.3, 0.195]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.122, sz]} radius={0.016} />
      ))}

      {/* Visible brass conductor strips routing from both binding posts to E10 socket */}
      <mesh position={[-0.135, 0.126, 0.055]} rotation={[0, 0.58, 0]} receiveShadow>
        <boxGeometry args={[0.29, 0.01, 0.048]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0.135, 0.126, 0.055]} rotation={[0, -0.58, 0]} receiveShadow>
        <boxGeometry args={[0.29, 0.01, 0.048]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Binding posts aligned to t1 [-0.26, 0.24, 0.14] and t2 [0.26, 0.24, 0.14] */}
      <KnurledBindingPost position={[-0.26, 0.13, 0.14]} color="#dc2626" scale={0.72} />
      <KnurledBindingPost position={[0.26, 0.13, 0.14]} color="#111827" scale={0.72} />

      {/* Authentic E10 miniature screw lamp socket & glass bulb assembly */}
      <group position={[0, 0.12, -0.04]}>
        {/* Porcelain insulating pedestal collar */}
        <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.145, 0.158, 0.04, 22]} />
          <meshStandardMaterial {...MAT.ceramic} />
        </mesh>

        {/* Threaded E10 brass screw socket cup */}
        <mesh position={[0, 0.105, 0]} castShadow>
          <cylinderGeometry args={[0.112, 0.118, 0.135, 24]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Physical external screw thread rings + rolled rim */}
        {[0.06, 0.088, 0.116, 0.144].map((ty, i) => (
          <mesh key={i} position={[0, ty, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.116, 0.008, 8, 24]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        ))}
        {/* E10 bulb metal neck & black vitrite glass seal collar */}
        <mesh position={[0, 0.185, 0]}>
          <cylinderGeometry args={[0.098, 0.104, 0.036, 20]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0, 0.205, 0]}>
          <cylinderGeometry args={[0.092, 0.096, 0.014, 20]} />
          <meshStandardMaterial color="#111827" roughness={0.2} metalness={0.15} />
        </mesh>

        {/* Internal blown glass pinch stem */}
        <mesh position={[0, 0.255, 0]}>
          <cylinderGeometry args={[0.022, 0.04, 0.1, 14]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.45} />
        </mesh>
        <mesh position={[0, 0.305, 0]}>
          <boxGeometry args={[0.064, 0.024, 0.02]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.5} />
        </mesh>

        {/* Twin nickel lead-in support wires */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={side}
            position={[side * 0.04, 0.348, 0]}
            rotation={[0, 0, -side * 0.24]}
          >
            <cylinderGeometry args={[0.0045, 0.0045, 0.095, 8]} />
            <meshStandardMaterial {...MAT.steel} />
          </mesh>
        ))}

        {/* Glowing coiled tungsten HelicalCoil3D filament */}
        <HelicalCoil3D
          axis="x"
          turns={14}
          radius={0.011}
          length={0.108}
          wireRadius={0.0038}
          position={[0, 0.388, 0]}
          color={lit ? (hot ? '#fefce8' : '#fde047') : '#52525b'}
          metalness={lit ? 0.15 : 0.88}
          roughness={lit ? 0.15 : 0.3}
          emissive={lit ? (hot ? '#fef08a' : '#f59e0b') : '#000000'}
          emissiveIntensity={lit ? 1.2 + glow * 4.2 : 0}
          tubularSegments={112}
          radialSegments={6}
        />

        {/* Subtle warm volumetric inner glow reacting live to simOutput?.brightness */}
        {lit && (
          <>
            <mesh position={[0, 0.382, 0]}>
              <sphereGeometry args={[0.072, 16, 16]} />
              <meshBasicMaterial
                color={hot ? '#fef9c3' : '#fde047'}
                transparent
                opacity={Math.min(0.55, glow * 0.36)}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, 0.38, 0]}>
              <sphereGeometry args={[0.145, 18, 18]} />
              <meshBasicMaterial
                color="#f59e0b"
                transparent
                opacity={Math.min(0.32, glow * 0.2)}
                depthWrite={false}
              />
            </mesh>
          </>
        )}

        {/* Blown clear glass globe (neck + pear dome) */}
        <mesh position={[0, 0.242, 0]}>
          <cylinderGeometry args={[0.145, 0.094, 0.082, 24, 1, true]} />
          <meshPhysicalMaterial
            {...MAT.opticalGlass}
            color={lit ? '#fef3c7' : '#dbeafe'}
            emissive={lit ? '#f59e0b' : '#000000'}
            emissiveIntensity={lit ? glow * 0.3 : 0}
            opacity={0.34}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[0, 0.382, 0]} castShadow>
          <sphereGeometry args={[0.192, 28, 28]} />
          <meshPhysicalMaterial
            {...MAT.opticalGlass}
            color={lit ? '#fef3c7' : '#e2f1ff'}
            emissive={lit ? '#f59e0b' : '#000000'}
            emissiveIntensity={lit ? glow * 0.35 : 0}
            opacity={0.32}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 6. 直流电流表 (Ammeter3D)
 * Ports: neg (-36, 36, 40) -> [-0.36, 0.40, 0.36]
 *        r06 (  0, 36, 40) -> [ 0.00, 0.40, 0.36]
 *        r3  ( 36, 36, 40) -> [ 0.36, 0.40, 0.36]
 * ============================================================================ */
export const Ammeter3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const rangeStr = String(instance.params.range ?? '0.6')
  const rangeMax = Math.max(0.01, Number(rangeStr) || 0.6)
  const current = Number(simOutput?.current ?? 0)
  const ratio = current / rangeMax
  const overload = Boolean(simOutput?.overload ?? ratio > 1.05)
  const activePostX = rangeStr === '3' ? 0.36 : 0

  return (
    <group>
      <AnalogMeter3D
        symbol="A"
        accentColor="#dc2626"
        ratio={ratio}
        overload={overload}
        width={1.16}
        depth={0.94}
        posts={[
          { x: -0.36, z: 0.28, color: '#111827', label: '—' },
          { x: 0, z: 0.28, color: '#dc2626', label: '0.6A' },
          { x: 0.36, z: 0.28, color: '#dc2626', label: '3A' }
        ]}
      />
      {/* Active range collar highlight around selected positive terminal */}
      <mesh position={[activePostX, 0.284, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.082, 0.009, 8, 22]} />
        <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.65} />
      </mesh>
      {/* Overload alert indicator jewel on terminal deck */}
      {overload && (
        <mesh position={[-0.48, 0.305, 0.36]}>
          <sphereGeometry args={[0.026, 12, 12]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={3.2} />
        </mesh>
      )}
    </group>
  )
}

/* ============================================================================
 * 7. 直流电压表 (Voltmeter3D)
 * Ports: neg (-36, 36, 40) -> [-0.36, 0.40, 0.36]
 *        r3  (  0, 36, 40) -> [ 0.00, 0.40, 0.36]
 *        r15 ( 36, 36, 40) -> [ 0.36, 0.40, 0.36]
 * ============================================================================ */
export const Voltmeter3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const rangeStr = String(instance.params.range ?? '3')
  const rangeMax = Math.max(0.1, Number(rangeStr) || 3)
  const voltage = Number(simOutput?.voltage ?? 0)
  const ratio = voltage / rangeMax
  const overload = Boolean(simOutput?.overload ?? ratio > 1.05)
  const activePostX = rangeStr === '15' ? 0.36 : 0

  return (
    <group>
      <AnalogMeter3D
        symbol="V"
        accentColor="#2563eb"
        ratio={ratio}
        overload={overload}
        width={1.16}
        depth={0.94}
        posts={[
          { x: -0.36, z: 0.28, color: '#111827', label: '—' },
          { x: 0, z: 0.28, color: '#dc2626', label: '3V' },
          { x: 0.36, z: 0.28, color: '#dc2626', label: '15V' }
        ]}
      />
      {/* Active range collar highlight around selected positive terminal */}
      <mesh position={[activePostX, 0.284, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.082, 0.009, 8, 22]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.65} />
      </mesh>
      {/* Overload alert indicator jewel */}
      {overload && (
        <mesh position={[-0.48, 0.305, 0.36]}>
          <sphereGeometry args={[0.026, 12, 12]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={3.2} />
        </mesh>
      )}
    </group>
  )
}
