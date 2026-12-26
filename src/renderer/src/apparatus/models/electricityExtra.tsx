import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Apparatus3DRenderProps } from '@renderer/core/types'
import {
  AnalogMeter3D,
  ChamferedBox,
  GraduatedTicks3D,
  HelicalCoil3D,
  KnurledBindingPost,
  MAT,
  RotaryKnob3D,
  RubberFeet,
  SevenSegmentDisplay3D,
  SlottedScrew,
  ToggleSwitch3D
} from '@renderer/apparatus/models/shared/HardwareParts'
import { getMagnetPoleTexture, getSpecNameplateTexture } from '@renderer/apparatus/models/shared/labTextures'

/** Spring-copper twin-jaw clip used by SPDT knife switches */
const SpringJaw3D: React.FC<{ position: [number, number, number]; yaw?: number }> = ({
  position,
  yaw = 0
}) => (
  <group position={position} rotation={[0, yaw, 0]}>
    {/* Brass jaw saddle */}
    <mesh position={[0, 0.015, 0]} castShadow>
      <boxGeometry args={[0.085, 0.03, 0.072]} />
      <meshStandardMaterial {...MAT.brass} />
    </mesh>
    {/* Twin flared spring-copper blades */}
    {([-1, 1] as const).map((s) => (
      <group key={s} position={[0, 0.068, s * 0.019]}>
        <mesh castShadow>
          <boxGeometry args={[0.078, 0.086, 0.011]} />
          <meshStandardMaterial {...MAT.copper} />
        </mesh>
        {/* Flared top guide lip */}
        <mesh position={[0, 0.048, s * 0.008]} rotation={[s * 0.42, 0, 0]}>
          <boxGeometry args={[0.078, 0.026, 0.009]} />
          <meshStandardMaterial {...MAT.copper} />
        </mesh>
      </group>
    ))}
  </group>
)

/** Raised 3D letter glyph ('N' | 'S') built from physical bars */
const MagnetPoleLetter3D: React.FC<{
  letter: 'N' | 'S'
  position: [number, number, number]
  rotation?: [number, number, number]
  scale?: number
}> = ({ letter, position, rotation = [0, 0, 0], scale = 1 }) => {
  const t = 0.016
  const h = 0.008
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {letter === 'N' ? (
        <>
          <mesh position={[-0.034, 0, 0]}>
            <boxGeometry args={[t, h, 0.11]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.18} />
          </mesh>
          <mesh position={[0.034, 0, 0]}>
            <boxGeometry args={[t, h, 0.11]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.18} />
          </mesh>
          <mesh position={[0, 0, 0]} rotation={[0, -0.58, 0]}>
            <boxGeometry args={[t * 0.95, h, 0.125]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.18} />
          </mesh>
        </>
      ) : (
        <>
          <mesh position={[0, 0, -0.047]}>
            <boxGeometry args={[0.078, h, t]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.18} />
          </mesh>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.074, h, t]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.18} />
          </mesh>
          <mesh position={[0, 0, 0.047]}>
            <boxGeometry args={[0.078, h, t]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.18} />
          </mesh>
          <mesh position={[-0.031, 0, -0.023]}>
            <boxGeometry args={[t, h, 0.05]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.18} />
          </mesh>
          <mesh position={[0.031, 0, 0.023]}>
            <boxGeometry args={[t, h, 0.05]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.18} />
          </mesh>
        </>
      )}
    </group>
  )
}

/** Chrome coaxial BNC connector jack extending along +Z from local origin */
const BncJack3D: React.FC<{
  position: [number, number, number]
  collarColor?: string
}> = ({ position, collarColor = '#22c55e' }) => (
  <group position={position} rotation={[Math.PI / 2, 0, 0]}>
    {/* Color-coded insulator washer */}
    <mesh position={[0, 0.008, 0]}>
      <cylinderGeometry args={[0.076, 0.078, 0.016, 20]} />
      <meshStandardMaterial color={collarColor} roughness={0.38} />
    </mesh>
    {/* Hex mounting nut */}
    <mesh position={[0, 0.026, 0]}>
      <cylinderGeometry args={[0.064, 0.064, 0.022, 6]} />
      <meshStandardMaterial {...MAT.chrome} />
    </mesh>
    {/* Bayonet outer barrel */}
    <mesh position={[0, 0.074, 0]} castShadow>
      <cylinderGeometry args={[0.044, 0.046, 0.088, 20]} />
      <meshStandardMaterial {...MAT.chrome} />
    </mesh>
    {/* Opposing bayonet locking pins */}
    <mesh position={[0, 0.092, 0]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.009, 0.009, 0.11, 10]} />
      <meshStandardMaterial {...MAT.chrome} />
    </mesh>
    {/* White PTFE insulator ring */}
    <mesh position={[0, 0.119, 0]}>
      <cylinderGeometry args={[0.032, 0.032, 0.006, 16]} />
      <meshStandardMaterial color="#f8fafc" roughness={0.3} />
    </mesh>
    {/* Gold center contact socket */}
    <mesh position={[0, 0.122, 0]}>
      <cylinderGeometry args={[0.012, 0.012, 0.008, 12]} />
      <meshStandardMaterial {...MAT.gold} />
    </mesh>
  </group>
)

/** Shrouded safety banana-jack socket (top face points +Y) */
const ShroudedBananaSocket3D: React.FC<{
  position: [number, number, number]
  color: string
}> = ({ position, color }) => (
  <group position={position}>
    <mesh position={[0, 0.024, 0]} castShadow>
      <cylinderGeometry args={[0.074, 0.082, 0.048, 20]} />
      <meshStandardMaterial color={color} roughness={0.34} metalness={0.08} />
    </mesh>
    <mesh position={[0, 0.049, 0]}>
      <cylinderGeometry args={[0.052, 0.052, 0.008, 18]} />
      <meshStandardMaterial color="#0f172a" roughness={0.8} />
    </mesh>
    <mesh position={[0, 0.052, 0]}>
      <cylinderGeometry args={[0.038, 0.038, 0.006, 16]} />
      <meshStandardMaterial {...MAT.brass} />
    </mesh>
    <mesh position={[0, 0.055, 0]}>
      <cylinderGeometry args={[0.024, 0.024, 0.004, 14]} />
      <meshStandardMaterial color="#050810" roughness={0.95} />
    </mesh>
  </group>
)

/* ============================================================================
 * 1. 单刀双掷开关 (SpdtSwitch3D)
 * Ports: com (-0.34, 0.22, 0), a (0.34, 0.22, -0.16), b (0.34, 0.22, 0.16)
 * ============================================================================ */
export const SpdtSwitch3D: React.FC<Apparatus3DRenderProps> = ({ instance, onParamChange }) => {
  const pos = String(instance.params.throwPos ?? 'a')
  const [hovered, setHovered] = useState(false)
  const jawAngle = Math.atan2(0.16, 0.45) // ~0.341 rad from hinge (-0.21, 0) to jaw (0.24, ±0.16)
  const yaw = pos === 'a' ? jawAngle : pos === 'b' ? -jawAngle : 0
  const pitch = pos === 'off' ? 0.7 : 0

  return (
    <group>
      <RubberFeet width={0.9} depth={0.54} radius={0.026} height={0.018} inset={0.065} />

      {/* Chamfered phenolic/bakelite base (top y = 0.118) */}
      <ChamferedBox
        width={0.9}
        height={0.1}
        depth={0.54}
        bevel={0.016}
        position={[0, 0.068, 0]}
        {...MAT.bakelite}
      />

      {/* Recessed slate top inlay + 4 corner screws */}
      <mesh position={[0, 0.12, 0]} receiveShadow>
        <boxGeometry args={[0.8, 0.006, 0.44]} />
        <meshStandardMaterial color="#151b24" roughness={0.48} metalness={0.15} />
      </mesh>
      {[
        [-0.38, -0.2],
        [0.38, -0.2],
        [-0.38, 0.2],
        [0.38, 0.2]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.124, sz]} radius={0.014} />
      ))}

      {/* Copper busbar conductor straps from binding posts to hinge & jaws */}
      <mesh position={[-0.275, 0.125, 0]}>
        <boxGeometry args={[0.14, 0.01, 0.044]} />
        <meshStandardMaterial {...MAT.copper} />
      </mesh>
      <mesh position={[0.29, 0.125, -0.16]}>
        <boxGeometry args={[0.12, 0.01, 0.04]} />
        <meshStandardMaterial {...MAT.copper} />
      </mesh>
      <mesh position={[0.29, 0.125, 0.16]}>
        <boxGeometry args={[0.12, 0.01, 0.04]} />
        <meshStandardMaterial {...MAT.copper} />
      </mesh>

      {/* Central copper hinge pillar */}
      <group position={[-0.21, 0.122, 0]}>
        <mesh position={[0, 0.015, 0]}>
          <boxGeometry args={[0.09, 0.03, 0.085]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {([-1, 1] as const).map((s) => (
          <mesh key={s} position={[0, 0.062, s * 0.025]} castShadow>
            <boxGeometry args={[0.072, 0.078, 0.014]} />
            <meshStandardMaterial {...MAT.copper} />
          </mesh>
        ))}
        {/* Horizontal brass pivot axle + locknut */}
        <mesh position={[0, 0.072, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.088, 12]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        <mesh position={[0, 0.072, 0.046]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.022, 0.022, 0.012, 6]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>

      {/* Opposing spring-copper jaw contacts (A & B) */}
      <SpringJaw3D position={[0.24, 0.122, -0.16]} yaw={jawAngle} />
      <SpringJaw3D position={[0.24, 0.122, 0.16]} yaw={-jawAngle} />

      {/* Color indicator jewels beside A (red) & B (blue) jaws */}
      <mesh position={[0.16, 0.126, -0.2]}>
        <cylinderGeometry args={[0.016, 0.016, 0.008, 12]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive={pos === 'a' ? '#ef4444' : '#000000'}
          emissiveIntensity={pos === 'a' ? 1.1 : 0}
        />
      </mesh>
      <mesh position={[0.16, 0.126, 0.2]}>
        <cylinderGeometry args={[0.016, 0.016, 0.008, 12]} />
        <meshStandardMaterial
          color="#3b82f6"
          emissive={pos === 'b' ? '#3b82f6' : '#000000'}
          emissiveIntensity={pos === 'b' ? 1.1 : 0}
        />
      </mesh>

      {/* Pivoting insulated copper knife blade — tap directly to cycle A / OFF / B */}
      <group position={[-0.21, 0.194, 0]} rotation={[0, yaw, pitch]}>
        {/* Machined flat copper knife blade */}
        <mesh position={[0.25, 0, 0]} castShadow>
          <boxGeometry args={[0.5, 0.046, 0.015]} />
          <meshStandardMaterial
            {...MAT.copper}
            emissive={hovered ? '#38bdf8' : '#000000'}
            emissiveIntensity={hovered ? 0.3 : 0}
          />
        </mesh>
        <mesh
          position={[0.35, 0.02, 0]}
          onPointerOver={(e) => {
            e.stopPropagation()
            setHovered(true)
            document.body.style.cursor = 'pointer'
          }}
          onPointerOut={(e) => {
            e.stopPropagation()
            setHovered(false)
            document.body.style.cursor = ''
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            const next = pos === 'a' ? 'off' : pos === 'off' ? 'b' : 'a'
            onParamChange?.('throwPos', next, true)
          }}
        >
          <boxGeometry args={[0.72, 0.22, 0.24]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {/* Brass handle ferrule */}
        <mesh position={[0.515, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.024, 0.024, 0.036, 14]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Insulated contoured bakelite pull handle */}
        <mesh position={[0.585, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.032, 0.026, 0.11, 16]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
        <mesh position={[0.642, 0, 0]} castShadow>
          <sphereGeometry args={[0.032, 14, 14]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
      </group>

      {/* 3 KnurledBindingPosts aligned with ports com, a, b */}
      <KnurledBindingPost position={[-0.34, 0.118, 0]} color="#1e293b" scale={0.62} />
      <KnurledBindingPost position={[0.34, 0.118, -0.16]} color="#dc2626" scale={0.62} />
      <KnurledBindingPost position={[0.34, 0.118, 0.16]} color="#2563eb" scale={0.62} />
    </group>
  )
}

/* ============================================================================
 * 2. 学生交流信号源 (AcSignalSource3D)
 * Ports: ac1 (-0.42, 0.28, 0.66), ac2 (0.10, 0.28, 0.66)
 * ============================================================================ */
export const AcSignalSource3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const powerOn = Boolean(instance.params.powerOn ?? true)
  const freqHz = Number(instance.params.freqHz ?? instance.params.frequencyHz ?? 50)
  const voltage = Number(instance.params.voltageVrms ?? 6)
  const waveform = String(instance.params.waveform ?? 'sine')
  const startFreqRef = useRef(freqHz)
  const startVoltRef = useRef(voltage)

  const freqAngle = -2.1 + (Math.log10(Math.max(1, freqHz)) / 3) * 4.2
  const voltAngle = -2.1 + Math.min(1, Math.max(0, voltage / 15)) * 4.2

  return (
    <group>
      <RubberFeet width={1.78} depth={1.16} radius={0.052} height={0.038} inset={0.14} />

      {/* Main chamfered benchtop steel chassis (front face at z = +0.58) */}
      <ChamferedBox
        width={1.8}
        height={1.04}
        depth={1.16}
        bevel={0.028}
        position={[0, 0.558, 0]}
        color="#283452"
        metalness={0.42}
        roughness={0.36}
      />

      {/* Top recessed ventilation grille & accent stripe */}
      {[-0.5, -0.34, -0.18, -0.02, 0.14, 0.3, 0.46].map((vx, i) => (
        <mesh key={i} position={[vx, 1.08, -0.16]}>
          <boxGeometry args={[0.08, 0.008, 0.52]} />
          <meshStandardMaterial color="#0f172a" roughness={0.75} />
        </mesh>
      ))}

      {/* Side louver cooling vents */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 0.903, 0.62, -0.06]}>
          {[-0.24, -0.12, 0, 0.12, 0.24].map((vz, i) => (
            <mesh key={i} position={[0, 0, vz]}>
              <boxGeometry args={[0.01, 0.42, 0.042]} />
              <meshStandardMaterial color="#0f172a" roughness={0.8} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Front brushed-aluminum instrument faceplate (front at z = 0.596) */}
      <mesh position={[0, 0.56, 0.584]} castShadow receiveShadow>
        <boxGeometry args={[1.68, 0.92, 0.024]} />
        <meshStandardMaterial {...MAT.brushedAlum} />
      </mesh>
      {/* Inner recessed dark charcoal fascia framing controls */}
      <mesh position={[0, 0.56, 0.597]}>
        <boxGeometry args={[1.6, 0.84, 0.006]} />
        <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.28} />
      </mesh>
      {[
        [-0.78, 0.96],
        [0.78, 0.96],
        [-0.78, 0.16],
        [0.78, 0.16]
      ].map(([sx, sy], i) => (
        <SlottedScrew key={i} position={[sx, sy, 0.602]} rotation={[Math.PI / 2, 0, 0]} radius={0.02} />
      ))}

      {/* Live SevenSegmentDisplay3D showing frequencyHz */}
      <SevenSegmentDisplay3D
        value={powerOn ? `${Math.round(freqHz)}` : '----'}
        position={[-0.36, 0.78, 0.606]}
        bezelWidth={0.74}
        bezelHeight={0.24}
        color="#22c55e"
        emissive={powerOn}
      />

      {/* Secondary live SevenSegmentDisplay3D showing output RMS voltage */}
      <SevenSegmentDisplay3D
        value={powerOn ? `${voltage.toFixed(1)}U` : ' 0.0U'}
        position={[-0.48, 0.5, 0.606]}
        bezelWidth={0.5}
        bezelHeight={0.16}
        color="#f59e0b"
        emissive={powerOn}
      />

      {/* Wave-shape selector push-buttons (sine & square) with physical 3D glyph bars */}
      {(['sine', 'square'] as const).map((wf, idx) => {
        const active = waveform === wf
        const bx = -0.1 + idx * 0.2
        return (
          <group key={wf} position={[bx, 0.5, 0.604]}>
            {/* Button bezel housing */}
            <mesh position={[0, 0, 0.008]}>
              <boxGeometry args={[0.155, 0.13, 0.018]} />
              <meshStandardMaterial color="#0f172a" roughness={0.5} />
            </mesh>
            {/* Tactile keycap (depressed when active) */}
            <mesh position={[0, 0, active ? 0.022 : 0.034]} castShadow>
              <boxGeometry args={[0.125, 0.095, 0.026]} />
              <meshStandardMaterial color={active ? '#334155' : '#475569'} roughness={0.35} />
            </mesh>
            {/* Active LED indicator above button */}
            <mesh position={[0, 0.088, 0.012]}>
              <sphereGeometry args={[0.016, 10, 10]} />
              <meshStandardMaterial
                color={active && powerOn ? '#38bdf8' : '#334155'}
                emissive={active && powerOn ? '#38bdf8' : '#000000'}
                emissiveIntensity={active && powerOn ? 1.8 : 0}
              />
            </mesh>
            {/* Raised 3D icon bars on button cap */}
            {wf === 'sine' ? (
              <group position={[0, 0, active ? 0.037 : 0.049]}>
                <mesh position={[-0.024, 0.01, 0]} rotation={[0, 0, 0.65]}>
                  <boxGeometry args={[0.034, 0.01, 0.006]} />
                  <meshStandardMaterial color="#f8fafc" />
                </mesh>
                <mesh position={[0, 0, 0]} rotation={[0, 0, -0.75]}>
                  <boxGeometry args={[0.038, 0.01, 0.006]} />
                  <meshStandardMaterial color="#f8fafc" />
                </mesh>
                <mesh position={[0.024, -0.01, 0]} rotation={[0, 0, 0.65]}>
                  <boxGeometry args={[0.034, 0.01, 0.006]} />
                  <meshStandardMaterial color="#f8fafc" />
                </mesh>
              </group>
            ) : (
              <group position={[0, 0, active ? 0.037 : 0.049]}>
                <mesh position={[-0.028, 0, 0]}>
                  <boxGeometry args={[0.01, 0.04, 0.006]} />
                  <meshStandardMaterial color="#f8fafc" />
                </mesh>
                <mesh position={[0, 0.016, 0]}>
                  <boxGeometry args={[0.056, 0.01, 0.006]} />
                  <meshStandardMaterial color="#f8fafc" />
                </mesh>
                <mesh position={[0.028, 0, 0]}>
                  <boxGeometry args={[0.01, 0.04, 0.006]} />
                  <meshStandardMaterial color="#f8fafc" />
                </mesh>
              </group>
            )}
          </group>
        )
      })}

      {/* Dual RotaryKnob3D dials (Frequency & Amplitude) */}
      <RotaryKnob3D
        position={[0.38, 0.72, 0.6]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.135}
        height={0.11}
        angleRad={freqAngle}
        color="#111827"
        accentColor="#22c55e"
        ticks={11}
        onTap={() => onParamChange?.('freqHz', freqHz >= 500 ? 50 : freqHz + 50, true)}
        onDragStart={() => {
          startFreqRef.current = freqHz
          onCommitHistory?.()
        }}
        onDragDelta={(dx, dy) => {
          const next = Math.max(10, Math.min(1000, Math.round(startFreqRef.current + (dx - dy) * 2)))
          onParamChange?.('freqHz', next, false)
        }}
        onPartDragChange={onPartDragChange}
      />
      <RotaryKnob3D
        position={[0.56, 0.36, 0.6]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.115}
        height={0.1}
        angleRad={voltAngle}
        color="#111827"
        accentColor="#f59e0b"
        ticks={9}
        onTap={() => onParamChange?.('voltageVrms', voltage >= 12 ? 2 : voltage + 2, true)}
        onDragStart={() => {
          startVoltRef.current = voltage
          onCommitHistory?.()
        }}
        onDragDelta={(dx, dy) => {
          const next = Math.max(1, Math.min(15, Math.round((startVoltRef.current + (dx - dy) * 0.04) * 2) / 2))
          onParamChange?.('voltageVrms', next, false)
        }}
        onPartDragChange={onPartDragChange}
      />

      {/* Power ToggleSwitch3D with status LED */}
      <ToggleSwitch3D
        position={[0.64, 0.84, 0.602]}
        rotation={[Math.PI / 2, 0, 0]}
        on={powerOn}
        scale={0.82}
        onToggle={() => onParamChange?.('powerOn', !powerOn)}
      />

      {/* Recessed output terminal plate */}
      <mesh position={[-0.16, 0.28, 0.601]}>
        <boxGeometry args={[0.8, 0.2, 0.008]} />
        <meshStandardMaterial color="#0f172a" roughness={0.48} />
      </mesh>

      {/* Red & Black KnurledBindingPosts aligned strictly with ac1 (-0.42, 0.28, 0.66) & ac2 (0.10, 0.28, 0.66) */}
      <KnurledBindingPost
        position={[-0.42, 0.28, 0.596]}
        rotation={[Math.PI / 2, 0, 0]}
        color="#dc2626"
        scale={0.72}
      />
      <KnurledBindingPost
        position={[0.1, 0.28, 0.596]}
        rotation={[Math.PI / 2, 0, 0]}
        color="#1e293b"
        scale={0.72}
      />
    </group>
  )
}

/* ============================================================================
 * 3. 旋钮式电阻箱 (ResistanceBox3D)
 * Ports: t1 (-0.68, 0.62, -0.32), t2 (0.68, 0.62, -0.32)
 * ============================================================================ */
export const ResistanceBox3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  onParamChange
}) => {
  const r = Math.max(0, Number(instance.params.resistance ?? 100))
  const rInt = Math.min(9999, Math.round(r))
  const digits = [
    Math.floor(rInt / 1000) % 10,
    Math.floor(rInt / 100) % 10,
    Math.floor(rInt / 10) % 10,
    rInt % 10
  ]
  const decadeXs = [-0.555, -0.185, 0.185, 0.555]

  return (
    <group>
      <RubberFeet width={1.65} depth={1.0} radius={0.044} height={0.03} inset={0.11} />

      {/* Chamfered dark instrument case (top surface at y = 0.52) */}
      <ChamferedBox
        width={1.65}
        height={0.49}
        depth={1.0}
        bevel={0.024}
        position={[0, 0.275, 0]}
        color="#1b222e"
        metalness={0.22}
        roughness={0.38}
      />

      {/* Recessed top anodized instrument deck */}
      <mesh position={[0, 0.523, 0]} receiveShadow>
        <boxGeometry args={[1.54, 0.012, 0.89]} />
        <meshStandardMaterial color="#141a24" roughness={0.42} metalness={0.25} />
      </mesh>

      {/* 4 corner chassis screws */}
      {[
        [-0.73, -0.4],
        [0.73, -0.4],
        [-0.73, 0.4],
        [0.73, 0.4]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.531, sz]} radius={0.02} />
      ))}

      {/* Recessed SevenSegmentDisplay3D reading total Ω */}
      <SevenSegmentDisplay3D
        value={`${r.toFixed(1)}`}
        position={[0, 0.533, -0.27]}
        rotation={[-Math.PI / 2, 0, 0]}
        bezelWidth={0.88}
        bezelHeight={0.23}
        color="#38bdf8"
        emissive={true}
      />

      {/* 4 brushed-aluminum decade dial plates with 4 RotaryKnob3D dials turned to the 4 decimal digits */}
      {decadeXs.map((dx, idx) => {
        const digit = digits[idx]
        const angleRad = -Math.PI * 0.75 + (digit / 9) * Math.PI * 1.5
        const dotCount = 4 - idx // 4 dots = ×1000, 3 = ×100, 2 = ×10, 1 = ×1
        return (
          <group key={idx} position={[dx, 0.53, 0.16]}>
            {/* Brushed aluminum dial disc */}
            <mesh position={[0, 0.006, 0]} receiveShadow>
              <cylinderGeometry args={[0.165, 0.17, 0.012, 24]} />
              <meshStandardMaterial {...MAT.brushedAlum} />
            </mesh>
            {/* Dark recessed inner bezel ring */}
            <mesh position={[0, 0.013, 0]}>
              <cylinderGeometry args={[0.142, 0.142, 0.004, 22]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} />
            </mesh>
            {/* Decade rotary switch knob — tap directly to increment this decade digit 0..9 */}
            <RotaryKnob3D
              position={[0, 0.014, 0]}
              radius={0.11}
              height={0.115}
              angleRad={angleRad}
              color="#111827"
              accentColor="#38bdf8"
              ticks={10}
              onTap={() => {
                const place = Math.pow(10, 3 - idx)
                const nextDigit = (digit + 1) % 10
                const nextR = Math.max(0, Math.min(9999, rInt - digit * place + nextDigit * place))
                onParamChange?.('resistance', nextR, true)
              }}
            />
            {/* Raised brass decade rank pips along front rim */}
            {Array.from({ length: dotCount }).map((_, pi) => {
              const px = (-(dotCount - 1) / 2 + pi) * 0.036
              return (
                <mesh key={pi} position={[px, 0.012, 0.205]}>
                  <cylinderGeometry args={[0.011, 0.011, 0.01, 10]} />
                  <meshStandardMaterial {...MAT.brass} />
                </mesh>
              )
            })}
          </group>
        )
      })}

      {/* 2 KnurledBindingPosts aligned with t1 (-0.68, 0.62, -0.32) & t2 (0.68, 0.62, -0.32) */}
      <KnurledBindingPost position={[-0.68, 0.52, -0.32]} color="#dc2626" scale={0.72} />
      <KnurledBindingPost position={[0.68, 0.52, -0.32]} color="#1e293b" scale={0.72} />
    </group>
  )
}

/* ============================================================================
 * 4. 电容器模块 (Capacitor3D)
 * Ports: pos (-0.34, 0.22, 0), neg (0.34, 0.22, 0)
 * ============================================================================ */
export const Capacitor3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const capUf = Number(instance.params.capacitanceUf ?? 1000)
  const plateCount = Math.min(11, Math.max(5, Math.round(5 + (capUf / 4700) * 6)))
  const stackSpan = 0.26

  return (
    <group>
      <RubberFeet width={0.9} depth={0.54} radius={0.025} height={0.018} inset={0.065} />

      {/* Chamfered laboratory mounting base (top at y = 0.118) */}
      <ChamferedBox
        width={0.9}
        height={0.1}
        depth={0.54}
        bevel={0.016}
        position={[0, 0.068, 0]}
        color="#dce3ec"
        metalness={0.15}
        roughness={0.34}
      />

      {/* Brass busbars connecting binding posts into the capacitor core */}
      <mesh position={[-0.25, 0.125, 0]}>
        <boxGeometry args={[0.18, 0.012, 0.045]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0.25, 0.125, 0]}>
        <boxGeometry args={[0.18, 0.012, 0.045]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* 4 ceramic standoffs supporting the capacitor housing */}
      {[
        [-0.17, -0.15],
        [0.17, -0.15],
        [-0.17, 0.15],
        [0.17, 0.15]
      ].map(([cx, cz], i) => (
        <group key={i} position={[cx, 0.145, cz]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.026, 0.03, 0.056, 14]} />
            <meshStandardMaterial {...MAT.ceramic} />
          </mesh>
          <SlottedScrew position={[0, 0.03, 0]} radius={0.014} color="#d4a23a" />
        </group>
      ))}

      {/* Internal interleaved parallel aluminum plates & dielectric separator sheets */}
      <group position={[0, 0.37, 0]}>
        {/* Lower & upper ceramic clamping blocks */}
        <mesh position={[0, -0.195, 0]} castShadow>
          <boxGeometry args={[0.36, 0.024, 0.32]} />
          <meshStandardMaterial {...MAT.ceramic} />
        </mesh>
        <mesh position={[0, 0.195, 0]} castShadow>
          <boxGeometry args={[0.36, 0.024, 0.32]} />
          <meshStandardMaterial {...MAT.ceramic} />
        </mesh>

        {/* Left (+) copper collector rod & Right (-) steel collector rod */}
        <mesh position={[-0.145, -0.02, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.44, 12]} />
          <meshStandardMaterial {...MAT.copper} />
        </mesh>
        <mesh position={[0.145, -0.02, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.44, 12]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>

        {/* Interleaved aluminum plates & translucent dielectric sheets */}
        {Array.from({ length: plateCount }).map((_, idx) => {
          const frac = plateCount <= 1 ? 0.5 : idx / (plateCount - 1)
          const pz = -stackSpan / 2 + frac * stackSpan
          const isPositive = idx % 2 === 0
          return (
            <group key={idx}>
              {/* Aluminum electrode plate shifted toward its polarity collector rod */}
              <mesh position={[isPositive ? -0.022 : 0.022, 0, pz]} castShadow>
                <boxGeometry args={[0.25, 0.32, 0.008]} />
                <meshStandardMaterial {...MAT.brushedAlum} />
              </mesh>
              {/* Polycarbonate dielectric sheet interleaved between plates */}
              {idx < plateCount - 1 && (
                <mesh position={[0, 0, pz + stackSpan / (plateCount - 1) / 2]}>
                  <boxGeometry args={[0.27, 0.34, 0.005]} />
                  <meshStandardMaterial
                    color="#38bdf8"
                    transparent
                    opacity={0.42}
                    roughness={0.2}
                    metalness={0.05}
                  />
                </mesh>
              )}
            </group>
          )
        })}

        {/* Brushed aluminum base collar & top bezel cap */}
        <mesh position={[0, -0.205, 0]}>
          <boxGeometry args={[0.42, 0.024, 0.38]} />
          <meshStandardMaterial {...MAT.chassisSlate} />
        </mesh>
        <mesh position={[0, 0.215, 0]} castShadow>
          <boxGeometry args={[0.42, 0.026, 0.38]} />
          <meshStandardMaterial {...MAT.chassisSlate} />
        </mesh>

        {/* Transparent acrylic outer protective housing revealing interleaved plates */}
        <mesh position={[0, 0.005, 0]}>
          <boxGeometry args={[0.41, 0.4, 0.37]} />
          <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.22} depthWrite={false} />
        </mesh>
      </group>

      {/* 2 KnurledBindingPosts aligned with pos (-0.34, 0.22, 0) & neg (0.34, 0.22, 0) */}
      <KnurledBindingPost position={[-0.34, 0.118, 0]} color="#dc2626" scale={0.62} />
      <KnurledBindingPost position={[0.34, 0.118, 0]} color="#1e293b" scale={0.62} />
    </group>
  )
}

/* ============================================================================
 * 5. 电感线圈 / 螺线管 (InductorCoil3D)
 * Ports: t1 (-0.48, 0.22, 0.22), t2 (0.48, 0.22, 0.22)
 * ============================================================================ */
export const InductorCoil3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const turnsParam = Number(instance.params.turns ?? 400)
  const hasIronCore = Boolean(instance.params.hasIronCore)
  const visualTurns = Math.min(30, Math.max(12, Math.round(10 + (turnsParam / 1600) * 20)))
  const coilPlateTex = useMemo(() => getSpecNameplateTexture(`${turnsParam} 匝`, '#171b22', '#f8fafc'), [turnsParam])

  return (
    <group>
      <RubberFeet width={1.2} depth={0.7} radius={0.032} height={0.02} inset={0.08} />

      {/* Chamfered bakelite base (top at y = 0.12) */}
      <ChamferedBox
        width={1.2}
        height={0.1}
        depth={0.7}
        bevel={0.018}
        position={[0, 0.07, 0]}
        {...MAT.bakelite}
      />
      {/* Crisp silkscreened coil turns nameplate on front apron */}
      <mesh position={[0, 0.122, 0.23]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.42, 0.14]} />
        <meshStandardMaterial map={coilPlateTex} roughness={0.36} />
      </mesh>

      {/* 4 corner screws & front brass terminal strips */}
      {[
        [-0.52, -0.28],
        [0.52, -0.28],
        [-0.52, 0.28],
        [0.52, 0.28]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.124, sz]} radius={0.016} />
      ))}

      {/* Twin saddle cradle brackets holding the solenoid bobbin */}
      {([-0.39, 0.39] as const).map((bx, i) => (
        <mesh key={i} position={[bx, 0.19, -0.05]} castShadow>
          <boxGeometry args={[0.07, 0.14, 0.42]} />
          <meshStandardMaterial {...MAT.chassisSlate} />
        </mesh>
      ))}

      {/* Horizontal solenoid bobbin assembly centered at [0, 0.43, -0.05] */}
      <group position={[0, 0.43, -0.05]}>
        {/* Hollow transparent acrylic inner bobbin tube */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.165, 0.165, 0.84, 24, 1, true]} />
          <meshPhysicalMaterial
            {...MAT.clearAcrylic}
            opacity={0.36}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {/* Dark inner phenolic liner rim for crisp bore depth */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.158, 0.158, 0.84, 24, 1, true]} />
          <meshStandardMaterial color="#1e293b" roughness={0.6} side={THREE.BackSide} />
        </mesh>

        {/* Transparent acrylic bobbin end-flanges (hollow torus/ring disks) */}
        {([-0.415, 0.415] as const).map((fx, i) => (
          <group key={i} position={[fx, 0, 0]}>
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <ringGeometry args={[0.16, 0.305, 28]} />
              <meshPhysicalMaterial
                {...MAT.clearAcrylic}
                opacity={0.44}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.305, 0.016, 10, 28]} />
              <meshStandardMaterial {...MAT.chassisSlate} />
            </mesh>
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.162, 0.01, 8, 24]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
          </group>
        ))}

        {/* Inner & outer enameled copper HelicalCoil3D windings */}
        <HelicalCoil3D
          turns={visualTurns}
          radius={0.195}
          length={0.77}
          wireRadius={0.013}
          axis="x"
          {...MAT.copperEnamel}
        />
        <HelicalCoil3D
          turns={Math.max(10, visualTurns - 2)}
          radius={0.232}
          length={0.75}
          wireRadius={0.014}
          axis="x"
          color="#c86428"
          metalness={0.86}
          roughness={0.22}
        />

        {/* Copper lead-out wires descending from bobbin ends to front binding posts */}
        {([-1, 1] as const).map((s) => (
          <mesh
            key={s}
            position={[s * 0.43, -0.18, 0.14]}
            rotation={[0.68, 0, -s * 0.22]}
          >
            <cylinderGeometry args={[0.009, 0.009, 0.32, 8]} />
            <meshStandardMaterial {...MAT.copperEnamel} />
          </mesh>
        ))}

        {/* Removable laminated soft-iron cylinder core (inserts cleanly into hollow bore) */}
        {hasIronCore && (
          <group position={[0.04, 0, 0]}>
            {/* Bundled laminated silicon-steel core rods */}
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.132, 0.132, 1.04, 22]} />
              <meshStandardMaterial {...MAT.siliconSteel} />
            </mesh>
            {/* Lamination groove rings along core */}
            {[-0.36, -0.22, -0.08, 0.06, 0.2, 0.34].map((rx, i) => (
              <mesh key={i} position={[rx, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[0.133, 0.004, 6, 20]} />
                <meshStandardMaterial color="#1e293b" roughness={0.6} />
              </mesh>
            ))}
            {/* Knurled brass pull-handle on right end */}
            <mesh position={[0.56, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.026, 0.026, 0.08, 12]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
            <mesh position={[0.62, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.068, 0.068, 0.045, 16]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
          </group>
        )}
      </group>

      {/* 2 KnurledBindingPosts aligned with t1 (-0.48, 0.22, 0.22) & t2 (0.48, 0.22, 0.22) */}
      <KnurledBindingPost position={[-0.48, 0.12, 0.22]} color="#dc2626" scale={0.62} />
      <KnurledBindingPost position={[0.48, 0.12, 0.22]} color="#1e293b" scale={0.62} />
    </group>
  )
}

/* ============================================================================
 * 6. 半导体二极管 (Diode3D)
 * Ports: anode (-0.32, 0.22, 0), cathode (0.32, 0.22, 0)
 * ============================================================================ */
export const Diode3D: React.FC<Apparatus3DRenderProps> = () => {
  const whiskerGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.075, 0, 0),
      new THREE.Vector3(-0.045, 0.024, 0.012),
      new THREE.Vector3(-0.012, -0.02, -0.008),
      new THREE.Vector3(0.022, 0.012, 0.004),
      new THREE.Vector3(0.044, 0, 0)
    ])
    return new THREE.TubeGeometry(curve, 24, 0.005, 6, false)
  }, [])

  useEffect(() => () => whiskerGeo.dispose(), [whiskerGeo])

  return (
    <group>
      <RubberFeet width={0.82} depth={0.44} radius={0.022} height={0.015} inset={0.055} />

      {/* Chamfered glazed ceramic base (top at y = 0.115) */}
      <ChamferedBox
        width={0.82}
        height={0.1}
        depth={0.44}
        bevel={0.014}
        position={[0, 0.065, 0]}
        {...MAT.ceramic}
      />

      {/* Brass conductor strips & upright axial spring-clip cradles */}
      {([-1, 1] as const).map((s) => (
        <group key={s}>
          <mesh position={[s * 0.255, 0.12, 0]}>
            <boxGeometry args={[0.14, 0.01, 0.05]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          <mesh position={[s * 0.21, 0.168, 0]} castShadow>
            <boxGeometry args={[0.024, 0.1, 0.052]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        </group>
      ))}

      {/* Subtle 3D polarity diode emblem inlaid on top front edge */}
      <group position={[0, 0.119, 0.14]}>
        <mesh position={[-0.025, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.036, 0.065, 3]} />
          <meshStandardMaterial color="#1e293b" roughness={0.45} />
        </mesh>
        <mesh position={[0.022, 0, 0]}>
          <boxGeometry args={[0.012, 0.008, 0.068]} />
          <meshStandardMaterial color="#1e293b" roughness={0.45} />
        </mesh>
      </group>

      {/* Crystal glass axial diode assembly centered at [0, 0.22, 0] */}
      <group position={[0, 0.22, 0]}>
        {/* Tinned copper axial lead wire */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, 0.46, 12]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>

        {/* Internal anode & cathode copper mounting slugs */}
        <mesh position={[-0.1, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.034, 0.034, 0.064, 14]} />
          <meshStandardMaterial {...MAT.copper} />
        </mesh>
        <mesh position={[0.098, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.034, 0.034, 0.064, 14]} />
          <meshStandardMaterial {...MAT.copper} />
        </mesh>

        {/* Internal polished silicon semiconductor die wafer */}
        <mesh position={[0.056, 0, 0]}>
          <boxGeometry args={[0.022, 0.048, 0.048]} />
          <meshStandardMaterial color="#3b4d6b" metalness={0.92} roughness={0.12} />
        </mesh>

        {/* Internal gold cat-whisker S-contact spring wire */}
        <mesh geometry={whiskerGeo}>
          <meshStandardMaterial {...MAT.gold} />
        </mesh>

        {/* Clear borosilicate glass axial capsule */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.066, 0.066, 0.3, 22]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.34} depthWrite={false} />
        </mesh>
        {/* Rounded glass bead end-seals */}
        {([-0.15, 0.15] as const).map((gx, i) => (
          <mesh key={i} position={[gx, 0, 0]} scale={[0.55, 1, 1]}>
            <sphereGeometry args={[0.064, 16, 14]} />
            <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.42} depthWrite={false} />
          </mesh>
        ))}

        {/* Metallic silver cathode stripe ring on +X side */}
        <mesh position={[0.105, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.069, 0.069, 0.048, 22, 1, true]} />
          <meshStandardMaterial {...MAT.chrome} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* 2 KnurledBindingPosts aligned with anode (-0.32, 0.22, 0) & cathode (0.32, 0.22, 0) */}
      <KnurledBindingPost position={[-0.32, 0.115, 0]} color="#dc2626" scale={0.62} />
      <KnurledBindingPost position={[0.32, 0.115, 0]} color="#1e293b" scale={0.62} />
    </group>
  )
}

/* ============================================================================
 * 7. 热敏电阻传感器 (Thermistor3D)
 * Ports: t1 (-0.34, 0.22, 0), t2 (0.34, 0.22, 0)
 * ============================================================================ */
export const Thermistor3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const mode = String(instance.params.mode ?? 'ntc')
  const tempC = Number(instance.params.temperatureC ?? 25)
  const hotRatio = Math.min(1, Math.max(0, tempC / 100))

  // Subtle thermal visual color shift with temperatureC (no physics calculation)
  const beadColor = useMemo(() => {
    const cool = new THREE.Color(mode === 'ptc' ? '#2563eb' : '#7f1d1d')
    const warm = new THREE.Color(mode === 'ptc' ? '#f59e0b' : '#ef4444')
    return '#' + cool.lerp(warm, hotRatio).getHexString()
  }, [mode, hotRatio])

  return (
    <group>
      <RubberFeet width={0.88} depth={0.48} radius={0.024} height={0.016} inset={0.06} />

      {/* Chamfered dark slate mounting base (top at y = 0.116) */}
      <ChamferedBox
        width={0.88}
        height={0.1}
        depth={0.48}
        bevel={0.015}
        position={[0, 0.066, 0]}
        color="#232b38"
        metalness={0.2}
        roughness={0.38}
      />

      {/* Brass lead conductor strips */}
      <mesh position={[-0.22, 0.121, 0]}>
        <boxGeometry args={[0.24, 0.01, 0.048]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0.22, 0.121, 0]}>
        <boxGeometry args={[0.24, 0.01, 0.048]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Ceramic thermal isolator mount */}
      <ChamferedBox
        width={0.36}
        height={0.044}
        depth={0.3}
        bevel={0.008}
        position={[0, 0.138, 0]}
        {...MAT.ceramic}
      />
      <SlottedScrew position={[-0.135, 0.162, 0.105]} radius={0.014} />
      <SlottedScrew position={[0.135, 0.162, -0.105]} radius={0.014} />

      {/* Twin ceramic feedthrough grommets & angled sensing leads holding bead */}
      {([-1, 1] as const).map((s) => (
        <group key={s}>
          <mesh position={[s * 0.06, 0.168, 0]}>
            <cylinderGeometry args={[0.018, 0.022, 0.018, 12]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          <mesh position={[s * 0.04, 0.22, 0]} rotation={[0, 0, s * 0.34]}>
            <cylinderGeometry args={[0.007, 0.007, 0.115, 10]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
        </group>
      ))}

      {/* Exposed NTC/PTC glass-coated oxide sensing bead */}
      <mesh position={[0, 0.275, 0]} scale={[1.15, 0.92, 0.92]} castShadow>
        <sphereGeometry args={[0.056, 20, 18]} />
        <meshStandardMaterial
          color={beadColor}
          emissive={beadColor}
          emissiveIntensity={hotRatio * 0.55}
          roughness={0.18}
          metalness={0.22}
        />
      </mesh>

      {/* Protective slatted stainless-steel thermal guard cage */}
      <group position={[0, 0.16, 0]}>
        {/* Lower mounting collar */}
        <mesh position={[0, 0.012, 0]}>
          <cylinderGeometry args={[0.132, 0.138, 0.024, 24, 1, true]} />
          <meshStandardMaterial {...MAT.steel} side={THREE.DoubleSide} />
        </mesh>
        {/* Upper open guard ring */}
        <mesh position={[0, 0.175, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.115, 0.01, 8, 24]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        {/* 6 vertical guard slats around perimeter */}
        {[0, 1, 2, 3, 4, 5].map((k) => {
          const a = (k * Math.PI) / 3 + Math.PI / 6
          return (
            <mesh
              key={k}
              position={[Math.cos(a) * 0.122, 0.095, Math.sin(a) * 0.122]}
              rotation={[0, -a, 0]}
              castShadow
            >
              <boxGeometry args={[0.012, 0.165, 0.024]} />
              <meshStandardMaterial {...MAT.steel} />
            </mesh>
          )
        })}
      </group>

      {/* 2 KnurledBindingPosts aligned with t1 (-0.34, 0.22, 0) & t2 (0.34, 0.22, 0) */}
      <KnurledBindingPost position={[-0.34, 0.116, 0]} color="#dc2626" scale={0.62} />
      <KnurledBindingPost position={[0.34, 0.116, 0]} color="#1e293b" scale={0.62} />
    </group>
  )
}

/* ============================================================================
 * 8. 光敏电阻传感器 (Photoresistor3D)
 * Ports: t1 (-0.34, 0.22, 0), t2 (0.34, 0.22, 0)
 * ============================================================================ */
export const Photoresistor3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const lux = Number(instance.params.illuminanceLux ?? 200)
  const glowFrac = Math.min(1, Math.max(0, lux / 1000))
  const fingerZs = [-0.075, -0.045, -0.015, 0.015, 0.045, 0.075]

  return (
    <group>
      <RubberFeet width={0.88} depth={0.48} radius={0.024} height={0.016} inset={0.06} />

      {/* Chamfered bakelite base (top at y = 0.116) */}
      <ChamferedBox
        width={0.88}
        height={0.1}
        depth={0.48}
        bevel={0.015}
        position={[0, 0.066, 0]}
        color="#222936"
        metalness={0.18}
        roughness={0.36}
      />

      {/* Brass terminal strips leading into ceramic CdS pedestal */}
      <mesh position={[-0.22, 0.121, 0]}>
        <boxGeometry args={[0.24, 0.01, 0.048]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0.22, 0.121, 0]}>
        <boxGeometry args={[0.24, 0.01, 0.048]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Twin lead pins rising into the ceramic sensor head */}
      {([-0.065, 0.065] as const).map((lx, i) => (
        <mesh key={i} position={[lx, 0.15, 0]}>
          <cylinderGeometry args={[0.011, 0.011, 0.062, 10]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      ))}

      {/* White ceramic CdS photoresistor disk head */}
      <group position={[0, 0.19, 0]}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[0.155, 0.158, 0.056, 26]} />
          <meshStandardMaterial {...MAT.ceramic} />
        </mesh>

        {/* Amber CdS semiconductor photoactive disk layer */}
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.132, 0.132, 0.008, 24]} />
          <meshStandardMaterial
            color="#d97706"
            emissive="#f59e0b"
            emissiveIntensity={0.1 + glowFrac * 0.4}
            roughness={0.32}
            metalness={0.15}
          />
        </mesh>

        {/* Raised 3D serpentine interdigitated metallic electrode comb */}
        <mesh position={[-0.095, 0.036, 0]}>
          <boxGeometry args={[0.02, 0.006, 0.17]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0.095, 0.036, 0]}>
          <boxGeometry args={[0.02, 0.006, 0.17]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        {fingerZs.map((fz, idx) => {
          const fromLeft = idx % 2 === 0
          return (
            <mesh key={idx} position={[fromLeft ? -0.016 : 0.016, 0.036, fz]}>
              <boxGeometry args={[0.148, 0.006, 0.013]} />
              <meshStandardMaterial {...MAT.chrome} />
            </mesh>
          )
        })}

        {/* Brushed metallic rim collar + clear domed epoxy resin lens */}
        <mesh position={[0, 0.032, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.146, 0.009, 8, 26]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
        <mesh position={[0, 0.032, 0]} scale={[1, 0.38, 1]}>
          <sphereGeometry args={[0.144, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.28} depthWrite={false} />
        </mesh>
      </group>

      {/* 2 KnurledBindingPosts aligned with t1 (-0.34, 0.22, 0) & t2 (0.34, 0.22, 0) */}
      <KnurledBindingPost position={[-0.34, 0.116, 0]} color="#dc2626" scale={0.62} />
      <KnurledBindingPost position={[0.34, 0.116, 0]} color="#1e293b" scale={0.62} />
    </group>
  )
}

/* ============================================================================
 * 9. 电磁继电器 (RelayModule3D)
 * Ports: coil-1 (-0.44, 0.22, 0.22), coil-2 (-0.44, 0.22, -0.22),
 *        com (0.44, 0.22, 0), no (0.44, 0.22, -0.22)
 * ============================================================================ */
export const RelayModule3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput, onParamChange }) => {
  const energized = Boolean(simOutput?.energized ?? instance.params.energized)
  // Negative Z tilt lifts left arm above electromagnet core; 0 snaps flush onto core
  const armatureAngle = energized ? 0.015 : -0.15

  return (
    <group>
      <RubberFeet width={1.1} depth={0.74} radius={0.028} height={0.018} inset={0.08} />

      {/* Chamfered mounting base (top at y = 0.118) */}
      <ChamferedBox
        width={1.1}
        height={0.1}
        depth={0.74}
        bevel={0.016}
        position={[0, 0.068, 0]}
        {...MAT.bakelite}
      />

      {/* Recessed PCB sub-deck with copper trace strips & coil status LED */}
      <mesh position={[0, 0.121, 0]} receiveShadow>
        <boxGeometry args={[0.98, 0.008, 0.62]} />
        <meshStandardMaterial {...MAT.pcb} />
      </mesh>
      <mesh position={[-0.34, 0.127, 0]}>
        <sphereGeometry args={[0.02, 12, 12]} />
        <meshStandardMaterial
          color={energized ? '#22c55e' : '#334155'}
          emissive={energized ? '#22c55e' : '#000000'}
          emissiveIntensity={energized ? 2.0 : 0}
        />
      </mesh>

      {/* Internal electromagnetic relay mechanism (tap transparent relay housing to energize/release) */}
      <group
        position={[0, 0.125, 0]}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          onParamChange?.('energized', !energized, true)
        }}
      >
        {/* L-shaped silicon-steel magnetic yoke */}
        <mesh position={[-0.06, 0.02, 0]} castShadow>
          <boxGeometry args={[0.26, 0.032, 0.18]} />
          <meshStandardMaterial {...MAT.siliconSteel} />
        </mesh>
        <mesh position={[0.055, 0.16, 0]} castShadow>
          <boxGeometry args={[0.032, 0.28, 0.18]} />
          <meshStandardMaterial {...MAT.siliconSteel} />
        </mesh>

        {/* Soft-iron cylindrical electromagnet core */}
        <mesh position={[-0.13, 0.16, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.048, 0.25, 16]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {/* Bobbin plastic flanges */}
        <mesh position={[-0.13, 0.052, 0]}>
          <cylinderGeometry args={[0.118, 0.118, 0.018, 20]} />
          <meshStandardMaterial color="#b45309" roughness={0.45} />
        </mesh>
        <mesh position={[-0.13, 0.268, 0]}>
          <cylinderGeometry args={[0.118, 0.118, 0.018, 20]} />
          <meshStandardMaterial color="#b45309" roughness={0.45} />
        </mesh>
        {/* Copper electromagnet winding */}
        <HelicalCoil3D
          turns={13}
          radius={0.088}
          length={0.195}
          wireRadius={0.0095}
          axis="y"
          position={[-0.13, 0.16, 0]}
          {...MAT.copperEnamel}
        />

        {/* Hinged L-shaped iron armature lever + insulated pusher arm */}
        <group position={[0.055, 0.305, 0]} rotation={[0, 0, armatureAngle]}>
          {/* Horizontal armature plate over electromagnet pole */}
          <mesh position={[-0.11, 0.012, 0]} castShadow>
            <boxGeometry args={[0.25, 0.024, 0.16]} />
            <meshStandardMaterial {...MAT.steel} />
          </mesh>
          {/* Vertical armature drive leg */}
          <mesh position={[0.018, -0.075, 0]} castShadow>
            <boxGeometry args={[0.022, 0.165, 0.14]} />
            <meshStandardMaterial {...MAT.steel} />
          </mesh>
          {/* Insulated amber phenolic contact pusher bar */}
          <mesh position={[0.068, -0.125, 0]}>
            <boxGeometry args={[0.082, 0.024, 0.07]} />
            <meshStandardMaterial color="#d97706" roughness={0.42} />
          </mesh>
        </group>

        {/* Brass tension return spring hooked to armature hinge */}
        <HelicalCoil3D
          turns={6}
          radius={0.016}
          length={energized ? 0.125 : 0.105}
          wireRadius={0.0038}
          axis="x"
          position={[0.115, 0.335, 0]}
          {...MAT.brass}
        />
        <mesh position={[0.18, 0.22, 0]}>
          <boxGeometry args={[0.012, 0.25, 0.032]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>

        {/* Stationary NC (left) & NO (right) brass contact pillars with silver rivets */}
        <group position={[0.12, 0.11, -0.055]}>
          <mesh>
            <boxGeometry args={[0.018, 0.21, 0.048]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          <mesh position={[0.014, 0.065, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 0.014, 12]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
        </group>
        <group position={[0.235, 0.11, -0.055]}>
          <mesh>
            <boxGeometry args={[0.018, 0.21, 0.048]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          <mesh position={[-0.014, 0.065, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 0.014, 12]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
        </group>

        {/* Movable spring-copper COM contact blade switching between NC & NO */}
        <group position={[0.175, 0.02, -0.055]} rotation={[0, 0, energized ? -0.2 : 0.18]}>
          <mesh position={[0, 0.105, 0]}>
            <boxGeometry args={[0.011, 0.21, 0.044]} />
            <meshStandardMaterial {...MAT.copper} />
          </mesh>
          {/* Dual-sided silver contact rivet */}
          <mesh position={[0, 0.16, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.019, 0.019, 0.026, 12]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
        </group>

        {/* Transparent cutaway acrylic dust housing + slim corner frame */}
        <mesh position={[0.01, 0.215, 0]}>
          <boxGeometry args={[0.58, 0.42, 0.44]} />
          <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.2} depthWrite={false} />
        </mesh>
        {/* Top dark rim frame for crisp silhouette */}
        <mesh position={[0.01, 0.426, -0.216]}>
          <boxGeometry args={[0.58, 0.012, 0.012]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.3} />
        </mesh>
        <mesh position={[0.01, 0.426, 0.216]}>
          <boxGeometry args={[0.58, 0.012, 0.012]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.3} />
        </mesh>
      </group>

      {/* 4 KnurledBindingPosts aligned with coil-1, coil-2, com, no */}
      <KnurledBindingPost position={[-0.44, 0.118, 0.22]} color="#dc2626" scale={0.6} />
      <KnurledBindingPost position={[-0.44, 0.118, -0.22]} color="#1e293b" scale={0.6} />
      <KnurledBindingPost position={[0.44, 0.118, 0]} color="#f59e0b" scale={0.6} />
      <KnurledBindingPost position={[0.44, 0.118, -0.22]} color="#2563eb" scale={0.6} />
    </group>
  )
}

/* ============================================================================
 * 10. 灵敏电流计 (Galvanometer3D)
 * Ports: neg (-0.28, 0.40, 0.36), pos (0.28, 0.40, 0.36)
 * ============================================================================ */
export const Galvanometer3D: React.FC<Apparatus3DRenderProps> = ({ simOutput }) => {
  const uA = Number(simOutput?.currentMicroA ?? 0)
  const ratio = uA / 300
  const posts = useMemo(
    () => [
      { x: -0.28, z: 0.28, color: '#111827', label: '—' },
      { x: 0.28, z: 0.28, color: '#dc2626', label: 'G+' }
    ],
    []
  )
  return (
    <AnalogMeter3D
      symbol="G"
      ratio={ratio}
      centerZero={true}
      accentColor="#059669"
      overload={Math.abs(uA) > 305}
      width={1.15}
      depth={0.92}
      posts={posts}
    />
  )
}

/* ============================================================================
 * 11. 多用电表 (Multimeter3D)
 * Ports: red-probe (0.28, 0.42, 0.66), black-probe (-0.28, 0.42, 0.66)
 * ============================================================================ */
export const Multimeter3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput, onParamChange }) => {
  const mode = String(instance.params.mode ?? 'ohm-x10')
  const zeroTrim = Number(instance.params.zeroTrim ?? 0)

  const modeAngleMap: Record<string, number> = {
    'ohm-x1': -1.45,
    'ohm-x10': -0.75,
    'ohm-x100': 0,
    'dcv-10': 0.85,
    'dca-500': 1.55
  }
  const dialAngle = modeAngleMap[mode] ?? -0.75

  const lcdText = useMemo(() => {
    if (mode === 'dcv-10') {
      const v = Number(simOutput?.voltage ?? simOutput?.voltageV ?? 0)
      return `${v.toFixed(2)}U`
    }
    if (mode === 'dca-500') {
      const ma = Number(simOutput?.currentMa ?? 0)
      return `${ma.toFixed(1)}A`
    }
    const rawOhm = simOutput?.measuredOhm
    if (typeof rawOhm === 'number') {
      if (!Number.isFinite(rawOhm) || rawOhm > 99999) return '0L'
      const mult = mode === 'ohm-x100' ? 100 : mode === 'ohm-x10' ? 10 : 1
      const scaled = Math.max(0, rawOhm / mult + zeroTrim * 0.1)
      return scaled >= 100 ? scaled.toFixed(0) : scaled.toFixed(1)
    }
    return zeroTrim === 0 ? '0L' : zeroTrim.toFixed(1)
  }, [mode, simOutput?.voltage, simOutput?.voltageV, simOutput?.currentMa, simOutput?.measuredOhm, zeroTrim])

  const cycleMode = () => {
    const order = ['ohm-x10', 'dcv-10', 'dca-500']
    const idx = order.indexOf(mode)
    onParamChange?.('mode', order[(idx + 1) % order.length], true)
  }

  return (
    <group>
      {/* Ergonomic yellow shock-proof rubber protective boot */}
      <ChamferedBox
        width={1.06}
        height={0.34}
        depth={1.68}
        bevel={0.044}
        position={[0, 0.175, 0]}
        color="#eab308"
        metalness={0.04}
        roughness={0.72}
      />

      {/* Side textured rubber grip bumpers */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 0.532, 0.18, 0.1]}>
          {[-0.45, -0.27, -0.09, 0.09, 0.27, 0.45].map((gz, i) => (
            <mesh key={i} position={[0, 0, gz]}>
              <boxGeometry args={[0.018, 0.2, 0.06]} />
              <meshStandardMaterial color="#ca8a04" roughness={0.85} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Inner charcoal graphite instrument faceplate */}
      <ChamferedBox
        width={0.92}
        height={0.058}
        depth={1.52}
        bevel={0.016}
        position={[0, 0.346, 0]}
        color="#1e293b"
        metalness={0.2}
        roughness={0.42}
      />

      {/* Recessed reflective LCD SevenSegmentDisplay3D readout */}
      <SevenSegmentDisplay3D
        value={lcdText}
        position={[0, 0.378, -0.46]}
        rotation={[-Math.PI / 2, 0, 0]}
        bezelWidth={0.76}
        bezelHeight={0.34}
        color="#111827"
        bgColor="#9cb19c"
        emissive={false}
      />

      {/* Row of 4 rubber function buttons + rotary ohm zero-trim wheel */}
      {[-0.27, -0.09, 0.09, 0.27].map((bx, i) => (
        <mesh key={i} position={[bx, 0.388, -0.17]} castShadow>
          <boxGeometry args={[0.125, 0.028, 0.072]} />
          <meshStandardMaterial
            color={i === 0 ? '#eab308' : i === 3 ? '#2563eb' : '#334155'}
            roughness={0.68}
          />
        </mesh>
      ))}

      {/* Ohm zero-adjust thumbwheel beside main selector */}
      <RotaryKnob3D
        position={[0.34, 0.375, 0.04]}
        radius={0.065}
        height={0.06}
        angleRad={(zeroTrim / 10) * 1.8}
        color="#334155"
        accentColor="#f8fafc"
        ticks={0}
      />

      {/* Color-coded range sector ring arcs around central range selector */}
      <mesh position={[0, 0.377, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.255, 0.285, 24, 1, Math.PI * 0.2, Math.PI * 0.72]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.377, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.255, 0.285, 20, 1, -Math.PI * 0.32, Math.PI * 0.45]} />
        <meshStandardMaterial color="#ef4444" roughness={0.4} />
      </mesh>

      {/* Large central fluted RotaryKnob3D range selector — tap to cycle Ω / DCV / DCA */}
      <RotaryKnob3D
        position={[0, 0.376, 0.2]}
        radius={0.215}
        height={0.11}
        angleRad={dialAngle}
        color="#111827"
        accentColor="#f59e0b"
        ticks={11}
        onTap={cycleMode}
      />

      {/* 3 Shrouded safety banana sockets: COM (-0.28), 10A (0), VΩmA (+0.28) */}
      <ShroudedBananaSocket3D position={[-0.28, 0.372, 0.66]} color="#111827" />
      <ShroudedBananaSocket3D position={[0, 0.372, 0.66]} color="#991b1b" />
      <ShroudedBananaSocket3D position={[0.28, 0.372, 0.66]} color="#dc2626" />
    </group>
  )
}

/* ============================================================================
 * 12. 教学示波器 (Oscilloscope3D)
 * Ports: ch1 (0.78, 0.36, 0.94), gnd (1.08, 0.36, 0.94)
 * ============================================================================ */
export const Oscilloscope3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const timebaseMs = Number(instance.params.timebaseMs ?? instance.params.timeBaseMs ?? 4)
  const voltPerDiv = Number(instance.params.voltPerDiv ?? instance.params.voltsPerDiv ?? 2)
  const startTbRef = useRef(timebaseMs)
  const startVdivRef = useRef(voltPerDiv)

  const cycles = Math.max(0.8, 12 / Math.max(0.5, timebaseMs))
  const waveAmp = Math.min(0.36, 0.72 / Math.max(0.5, voltPerDiv))

  const { waveCoreGeo, waveGlowGeo } = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const samples = 76
    const halfW = 0.61
    for (let i = 0; i <= samples; i++) {
      const t = i / samples
      const x = -halfW + t * halfW * 2
      const y = Math.sin(t * Math.PI * 2 * cycles) * waveAmp
      pts.push(new THREE.Vector3(x, y, 0))
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    return {
      waveCoreGeo: new THREE.TubeGeometry(curve, 96, 0.0085, 8, false),
      waveGlowGeo: new THREE.TubeGeometry(curve, 96, 0.02, 8, false)
    }
  }, [cycles, waveAmp])

  useEffect(() => {
    return () => {
      waveCoreGeo.dispose()
      waveGlowGeo.dispose()
    }
  }, [waveCoreGeo, waveGlowGeo])

  const timeKnobAngle = -2.0 + Math.min(1, Math.max(0, (timebaseMs - 1) / 19)) * 4.0
  const voltKnobAngle = -2.0 + Math.min(1, Math.max(0, (voltPerDiv - 0.5) / 9.5)) * 4.0

  return (
    <group>
      <RubberFeet width={2.56} depth={1.66} radius={0.064} height={0.044} inset={0.18} />

      {/* Deep chamfered benchtop steel cabinet (front face at z = +0.83) */}
      <ChamferedBox
        width={2.58}
        height={1.4}
        depth={1.66}
        bevel={0.032}
        position={[0, 0.744, 0]}
        color="#334155"
        metalness={0.46}
        roughness={0.38}
      />

      {/* Top steel carrying handle */}
      <group position={[0, 1.45, 0.06]}>
        <mesh position={[-0.48, 0.035, 0]}>
          <boxGeometry args={[0.045, 0.08, 0.09]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        <mesh position={[0.48, 0.035, 0]}>
          <boxGeometry args={[0.045, 0.08, 0.09]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        <mesh position={[0, 0.082, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.028, 0.028, 0.96, 14]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
      </group>

      {/* Side cooling louver vent banks */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 1.294, 0.78, -0.1]}>
          {[-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42].map((vz, i) => (
            <mesh key={i} position={[0, 0, vz]}>
              <boxGeometry args={[0.012, 0.74, 0.056]} />
              <meshStandardMaterial color="#0f172a" roughness={0.82} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Recessed light-slate metal front control bezel */}
      <mesh position={[0, 0.744, 0.836]} receiveShadow>
        <boxGeometry args={[2.44, 1.26, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.32} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.744, 0.848]}>
        <boxGeometry args={[2.36, 1.18, 0.006]} />
        <meshStandardMaterial color="#1e293b" roughness={0.46} metalness={0.22} />
      </mesh>
      {[
        [-1.16, 1.3],
        [1.16, 1.3],
        [-1.16, 0.18],
        [1.16, 0.18]
      ].map(([sx, sy], i) => (
        <SlottedScrew key={i} position={[sx, sy, 0.854]} rotation={[Math.PI / 2, 0, 0]} radius={0.022} />
      ))}

      {/* Left recessed CRT hood + 3D graticule grid + live 3D glowing phosphor waveform */}
      <group position={[-0.44, 0.81, 0.85]}>
        {/* Deep CRT hood bezel frame (4 sides) */}
        <mesh position={[0, 0.5, 0.03]} castShadow>
          <boxGeometry args={[1.44, 0.07, 0.075]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
        <mesh position={[0, -0.5, 0.03]} castShadow>
          <boxGeometry args={[1.44, 0.07, 0.075]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
        <mesh position={[-0.685, 0, 0.03]} castShadow>
          <boxGeometry args={[0.07, 0.94, 0.075]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
        <mesh position={[0.685, 0, 0.03]} castShadow>
          <boxGeometry args={[0.07, 0.94, 0.075]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>

        {/* Deep P31 phosphor CRT screen backplate */}
        <mesh position={[0, 0, 0.002]}>
          <planeGeometry args={[1.31, 0.93]} />
          <meshStandardMaterial color="#041911" roughness={0.5} />
        </mesh>

        {/* Physical 3D translucent graticule grid lines (8 x 6 divisions) */}
        {Array.from({ length: 9 }).map((_, i) => {
          const gx = -0.6 + i * 0.15
          const isAxis = i === 4
          return (
            <mesh key={`v${i}`} position={[gx, 0, 0.008]}>
              <boxGeometry args={[isAxis ? 0.007 : 0.004, 0.84, 0.003]} />
              <meshStandardMaterial
                color="#22c55e"
                emissive="#22c55e"
                emissiveIntensity={isAxis ? 0.8 : 0.35}
                transparent
                opacity={isAxis ? 0.65 : 0.34}
              />
            </mesh>
          )
        })}
        {Array.from({ length: 7 }).map((_, i) => {
          const gy = -0.42 + i * 0.14
          const isAxis = i === 3
          return (
            <mesh key={`h${i}`} position={[0, gy, 0.008]}>
              <boxGeometry args={[1.2, isAxis ? 0.007 : 0.004, 0.003]} />
              <meshStandardMaterial
                color="#22c55e"
                emissive="#22c55e"
                emissiveIntensity={isAxis ? 0.8 : 0.35}
                transparent
                opacity={isAxis ? 0.65 : 0.34}
              />
            </mesh>
          )
        })}

        {/* Real 3D glowing phosphor sine waveform TubeGeometry + soft halo */}
        <mesh geometry={waveCoreGeo} position={[0, 0, 0.02]}>
          <meshStandardMaterial
            color="#bbf7d0"
            emissive="#22c55e"
            emissiveIntensity={2.5}
            roughness={0.15}
          />
        </mesh>
        <mesh geometry={waveGlowGeo} position={[0, 0, 0.018]}>
          <meshStandardMaterial
            color="#4ade80"
            emissive="#22c55e"
            emissiveIntensity={1.6}
            transparent
            opacity={0.24}
            depthWrite={false}
          />
        </mesh>

        {/* Clear protective glass CRT face */}
        <mesh position={[0, 0, 0.044]}>
          <planeGeometry args={[1.31, 0.93]} />
          <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.14} depthWrite={false} />
        </mesh>
      </group>

      {/* Bottom CRT status LEDs (RUN / TRIG) */}
      <mesh position={[-0.95, 0.24, 0.858]}>
        <sphereGeometry args={[0.022, 12, 12]} />
        <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.8} />
      </mesh>
      <mesh position={[-0.78, 0.24, 0.858]}>
        <sphereGeometry args={[0.022, 12, 12]} />
        <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.2} />
      </mesh>

      {/* Right control bank vertical divider bar */}
      <mesh position={[0.34, 0.74, 0.853]}>
        <boxGeometry args={[0.014, 1.12, 0.008]} />
        <meshStandardMaterial color="#475569" />
      </mesh>

      {/* 4 RotaryKnob3D control dials (TIME/DIV, VOLTS/DIV, V-POS, TRIG LVL) */}
      <RotaryKnob3D
        position={[0.58, 1.07, 0.852]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.132}
        height={0.11}
        angleRad={timeKnobAngle}
        color="#111827"
        accentColor="#38bdf8"
        ticks={11}
        onTap={() => onParamChange?.('timebaseMs', timebaseMs >= 20 ? 1 : timebaseMs + 2, true)}
        onDragStart={() => {
          startTbRef.current = timebaseMs
          onCommitHistory?.()
        }}
        onDragDelta={(dx, dy) => {
          const next = Math.max(1, Math.min(20, Math.round((startTbRef.current + (dx - dy) * 0.06) * 2) / 2))
          onParamChange?.('timebaseMs', next, false)
        }}
        onPartDragChange={onPartDragChange}
      />
      <RotaryKnob3D
        position={[0.98, 1.07, 0.852]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.132}
        height={0.11}
        angleRad={voltKnobAngle}
        color="#111827"
        accentColor="#f59e0b"
        ticks={11}
        onTap={() => onParamChange?.('voltPerDiv', voltPerDiv >= 10 ? 0.5 : voltPerDiv + 1, true)}
        onDragStart={() => {
          startVdivRef.current = voltPerDiv
          onCommitHistory?.()
        }}
        onDragDelta={(dx, dy) => {
          const next = Math.max(0.5, Math.min(10, Math.round((startVdivRef.current + (dx - dy) * 0.03) * 2) / 2))
          onParamChange?.('voltPerDiv', next, false)
        }}
        onPartDragChange={onPartDragChange}
      />
      <RotaryKnob3D
        position={[0.58, 0.7, 0.852]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.095}
        height={0.09}
        angleRad={0.25}
        color="#1e293b"
        accentColor="#f8fafc"
        ticks={7}
      />
      <RotaryKnob3D
        position={[0.98, 0.7, 0.852]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.095}
        height={0.09}
        angleRad={-0.35}
        color="#1e293b"
        accentColor="#22c55e"
        ticks={7}
      />

      {/* Power ToggleSwitch3D */}
      <ToggleSwitch3D
        position={[0.47, 0.36, 0.854]}
        rotation={[Math.PI / 2, 0, 0]}
        on={true}
        scale={0.82}
      />

      {/* Dual chrome BNC coaxial jacks aligned with ch1 (0.78, 0.36, 0.94) & gnd (1.08, 0.36, 0.94) */}
      <BncJack3D position={[0.78, 0.36, 0.852]} collarColor="#22c55e" />
      <BncJack3D position={[1.08, 0.36, 0.852]} collarColor="#1e293b" />
    </group>
  )
}

/* ============================================================================
 * 13. 条形 / 蹄形磁铁 (BarMagnet3D)
 * Ports: north (-0.56, 0.10, 0), south (0.56, 0.10, 0)
 * ============================================================================ */
export const BarMagnet3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const isHorseshoe =
    instance.params.shape === 'horseshoe' || instance.params.mode === 'horseshoe'

  const { leftHalfGeo, rightHalfGeo } = useMemo(() => {
    const rOut = 0.44
    const rIn = 0.24
    const cy = -0.04
    const legEnd = 0.42
    const seamAng = 0.032

    const extrudeOpts: THREE.ExtrudeGeometryOptions = {
      depth: 0.144,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 22
    }

    // Left (N) half in 2D shape XY -> rotateX(+PI/2) maps +Y to +Z (legs forward)
    const sL = new THREE.Shape()
    const aLStart = -Math.PI / 2 - seamAng
    sL.moveTo(Math.cos(aLStart) * rOut, cy + Math.sin(aLStart) * rOut)
    sL.absarc(0, cy, rOut, aLStart, -Math.PI, true)
    sL.lineTo(-rOut, legEnd)
    sL.lineTo(-rIn, legEnd)
    sL.lineTo(-rIn, cy)
    sL.absarc(0, cy, rIn, -Math.PI, aLStart, false)
    sL.closePath()
    const gL = new THREE.ExtrudeGeometry(sL, extrudeOpts)
    gL.rotateX(Math.PI / 2)
    gL.translate(0, 0.16, 0)
    gL.computeVertexNormals()

    // Right (S) half
    const sR = new THREE.Shape()
    const aRStart = -Math.PI / 2 + seamAng
    sR.moveTo(Math.cos(aRStart) * rOut, cy + Math.sin(aRStart) * rOut)
    sR.absarc(0, cy, rOut, aRStart, 0, false)
    sR.lineTo(rOut, legEnd)
    sR.lineTo(rIn, legEnd)
    sR.lineTo(rIn, cy)
    sR.absarc(0, cy, rIn, 0, aRStart, true)
    sR.closePath()
    const gR = new THREE.ExtrudeGeometry(sR, extrudeOpts)
    gR.rotateX(Math.PI / 2)
    gR.translate(0, 0.16, 0)
    gR.computeVertexNormals()

    return { leftHalfGeo: gL, rightHalfGeo: gR }
  }, [])

  useEffect(() => {
    return () => {
      leftHalfGeo.dispose()
      rightHalfGeo.dispose()
    }
  }, [leftHalfGeo, rightHalfGeo])

  if (isHorseshoe) {
    return (
      <group>
        {/* Crimson N-pole curved arm */}
        <mesh geometry={leftHalfGeo} castShadow receiveShadow>
          <meshStandardMaterial color="#c81e1e" metalness={0.34} roughness={0.28} />
        </mesh>
        {/* Cobalt S-pole curved arm */}
        <mesh geometry={rightHalfGeo} castShadow receiveShadow>
          <meshStandardMaterial color="#1d4ed8" metalness={0.34} roughness={0.28} />
        </mesh>
        {/* Brushed-steel neutral-zone crown band bridging the arch */}
        <mesh position={[0, 0.088, -0.38]} castShadow>
          <boxGeometry args={[0.044, 0.178, 0.22]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        {/* Ground brushed-steel pole face tips */}
        <mesh position={[-0.34, 0.088, 0.442]} castShadow>
          <boxGeometry args={[0.206, 0.168, 0.042]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        <mesh position={[0.34, 0.088, 0.442]} castShadow>
          <boxGeometry args={[0.206, 0.168, 0.042]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        {/* Raised 3D N & S letters on top of each pole leg */}
        <MagnetPoleLetter3D letter="N" position={[-0.34, 0.179, 0.22]} scale={0.95} />
        <MagnetPoleLetter3D letter="S" position={[0.34, 0.179, 0.22]} scale={0.95} />
      </group>
    )
  }

  const nTex = useMemo(() => getMagnetPoleTexture('N'), [])
  const sTex = useMemo(() => getMagnetPoleTexture('S'), [])
  // Keep painted N / S letters upright toward camera even when magnet is flipped 180° (e.g. Exp 16)!
  const normRot = ((instance.rotation % 360) + 360) % 360
  const labelFlipZ = normRot > 90 && normRot < 270 ? Math.PI : 0

  return (
    <group>
      {/* Satin crimson N half */}
      <ChamferedBox
        width={0.56}
        height={0.18}
        depth={0.25}
        bevel={0.016}
        position={[-0.285, 0.09, 0]}
        color="#dc2626"
        metalness={0.24}
        roughness={0.28}
      />
      {/* Satin cobalt S half */}
      <ChamferedBox
        width={0.56}
        height={0.18}
        depth={0.25}
        bevel={0.016}
        position={[0.285, 0.09, 0]}
        color="#2563eb"
        metalness={0.24}
        roughness={0.28}
      />
      {/* Neutral-zone brushed metallic center band */}
      <mesh position={[0, 0.09, 0]}>
        <boxGeometry args={[0.022, 0.184, 0.254]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>
      {/* Ground brushed-steel pole end-caps */}
      <mesh position={[-0.58, 0.09, 0]} castShadow>
        <boxGeometry args={[0.036, 0.168, 0.238]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>
      <mesh position={[0.58, 0.09, 0]} castShadow>
        <boxGeometry args={[0.036, 0.168, 0.238]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>
      {/* Crisp upright silkscreened N & S labels on top face */}
      <mesh position={[-0.36, 0.182, 0]} rotation={[-Math.PI / 2, 0, labelFlipZ]}>
        <planeGeometry args={[0.32, 0.16]} />
        <meshStandardMaterial map={nTex} roughness={0.32} />
      </mesh>
      <mesh position={[0.36, 0.182, 0]} rotation={[-Math.PI / 2, 0, labelFlipZ]}>
        <planeGeometry args={[0.32, 0.16]} />
        <meshStandardMaterial map={sTex} roughness={0.32} />
      </mesh>
      {/* Subtle 3D translucent dipole magnetic field lines (visualizes flux cutting solenoid in Lenz's law!) */}
      {[0.24, 0.42].map((rx, idx) => (
        <React.Fragment key={idx}>
          <mesh position={[0, 0.09, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.65, 1, 1]}>
            <torusGeometry args={[rx, 0.0055, 6, 36]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.28 - idx * 0.08} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0.09, 0]} scale={[1.65, 1, 1]}>
            <torusGeometry args={[rx, 0.0055, 6, 36]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.24 - idx * 0.08} depthWrite={false} />
          </mesh>
        </React.Fragment>
      ))}
    </group>
  )
}

/* ============================================================================
 * 14. 可拆式学生变压器 (Transformer3D)
 * Ports: p1 (-0.56, 0.24, 0.36), p2 (-0.24, 0.24, 0.36),
 *        s1 (0.24, 0.24, 0.36), s2 (0.56, 0.24, 0.36)
 * ============================================================================ */
export const Transformer3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const n1 = Number(instance.params.primaryTurns ?? instance.params.n1 ?? 400)
  const n2 = Number(instance.params.secondaryTurns ?? instance.params.n2 ?? 800)
  const acLive = Number(simOutput?.voltage ?? 0) > 0.05
  const fluxRef = useRef<THREE.MeshBasicMaterial>(null)

  useFrame(({ clock }) => {
    if (!fluxRef.current) return
    fluxRef.current.opacity = acLive ? 0.22 + 0.28 * Math.abs(Math.sin(clock.getElapsedTime() * 8)) : 0
  })

  const pTurns = Math.min(24, Math.max(9, Math.round(7 + (n1 / 1600) * 17)))
  const sTurns = Math.min(24, Math.max(9, Math.round(7 + (n2 / 1600) * 17)))
  const pRad = 0.135 + Math.min(1, n1 / 1600) * 0.048
  const sRad = 0.135 + Math.min(1, n2 / 1600) * 0.048

  const lamCount = 9
  const lamPitch = 0.034

  return (
    <group>
      <RubberFeet width={1.45} depth={0.96} radius={0.04} height={0.025} inset={0.1} />

      {/* Heavy chamfered dark bakelite base (top at y = 0.16) */}
      <ChamferedBox
        width={1.45}
        height={0.135}
        depth={0.96}
        bevel={0.02}
        position={[0, 0.092, 0]}
        {...MAT.bakelite}
      />

      {/* Front recessed terminal deck strip */}
      <mesh position={[0, 0.163, 0.36]}>
        <boxGeometry args={[1.32, 0.008, 0.18]} />
        <meshStandardMaterial color="#111827" roughness={0.45} />
      </mesh>

      {/* Stacked laminated silicon-steel U + removable I yoke core centered at z = -0.10 */}
      <group position={[0, 0.16, -0.1]}>
        {Array.from({ length: lamCount }).map((_, i) => {
          const lz = (-(lamCount - 1) / 2 + i) * lamPitch
          const plateColor = i % 2 === 0 ? '#475569' : '#5e6f86'
          return (
            <group key={i} position={[0, 0, lz]}>
              {/* Bottom U-core bridge */}
              <mesh position={[0, 0.08, 0]} castShadow>
                <boxGeometry args={[1.1, 0.16, 0.029]} />
                <meshStandardMaterial color={plateColor} metalness={0.8} roughness={0.36} />
              </mesh>
              {/* Left & right U-core vertical limbs */}
              <mesh position={[-0.39, 0.45, 0]} castShadow>
                <boxGeometry args={[0.21, 0.72, 0.029]} />
                <meshStandardMaterial color={plateColor} metalness={0.8} roughness={0.36} />
              </mesh>
              <mesh position={[0.39, 0.45, 0]} castShadow>
                <boxGeometry args={[0.21, 0.72, 0.029]} />
                <meshStandardMaterial color={plateColor} metalness={0.8} roughness={0.36} />
              </mesh>
              {/* Removable top laminated I-yoke bar separated by crisp demountable hairline */}
              <mesh position={[0, 0.895, 0]} castShadow>
                <boxGeometry args={[1.1, 0.155, 0.029]} />
                <meshStandardMaterial color={plateColor} metalness={0.82} roughness={0.32} />
              </mesh>
            </group>
          )
        })}

        {/* Steel core clamping side brackets & top pressure bar */}
        {([-0.585, 0.585] as const).map((cx, i) => (
          <group key={i} position={[cx, 0, 0]}>
            <mesh position={[0, 0.5, 0]} castShadow>
              <boxGeometry args={[0.048, 1.0, 0.36]} />
              <meshStandardMaterial {...MAT.darkSteel} />
            </mesh>
            {/* Threaded brass clamping stud & sculpted brass wingnut on top */}
            <mesh position={[0, 1.055, 0]}>
              <cylinderGeometry args={[0.022, 0.022, 0.12, 12]} />
              <meshStandardMaterial {...MAT.brass} />
            </mesh>
            <group position={[0, 1.085, 0]} rotation={[0, i === 0 ? 0.3 : -0.4, 0]}>
              <mesh>
                <cylinderGeometry args={[0.036, 0.038, 0.042, 12]} />
                <meshStandardMaterial {...MAT.brass} />
              </mesh>
              {([-1, 1] as const).map((w) => (
                <mesh key={w} position={[w * 0.052, 0.018, 0]} rotation={[0, 0, -w * 0.42]} castShadow>
                  <boxGeometry args={[0.068, 0.046, 0.018]} />
                  <meshStandardMaterial {...MAT.brass} />
                </mesh>
              ))}
            </group>
          </group>
        ))}
        {/* Top clamping steel crossbar spanning both brackets */}
        <mesh position={[0, 1.005, 0]} castShadow>
          <boxGeometry args={[1.28, 0.045, 0.24]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        {/* Pulsing AC alternating magnetic flux halo around core when excited */}
        {acLive && (
          <mesh position={[0, 0.49, 0]} scale={[1.05, 0.88, 1]}>
            <torusGeometry args={[0.42, 0.022, 8, 32]} />
            <meshBasicMaterial ref={fluxRef} color="#38bdf8" transparent opacity={0.35} depthWrite={false} />
          </mesh>
        )}

        {/* Primary Coil Bobbin (left limb, burgundy flanges + deep enameled copper) */}
        <group position={[-0.39, 0.48, 0]}>
          <mesh position={[0, -0.275, 0]} castShadow>
            <boxGeometry args={[0.42, 0.032, 0.44]} />
            <meshStandardMaterial {...MAT.redBakelite} />
          </mesh>
          <mesh position={[0, 0.275, 0]} castShadow>
            <boxGeometry args={[0.42, 0.032, 0.44]} />
            <meshStandardMaterial {...MAT.redBakelite} />
          </mesh>
          <HelicalCoil3D
            turns={pTurns}
            radius={pRad}
            length={0.5}
            wireRadius={0.0135}
            axis="y"
            {...MAT.copperEnamel}
          />
          {/* Copper lead-outs toward front posts */}
          <mesh position={[-0.14, -0.34, 0.24]} rotation={[0.8, 0, 0.18]}>
            <cylinderGeometry args={[0.008, 0.008, 0.34, 8]} />
            <meshStandardMaterial {...MAT.copperEnamel} />
          </mesh>
          <mesh position={[0.12, -0.34, 0.24]} rotation={[0.8, 0, -0.1]}>
            <cylinderGeometry args={[0.008, 0.008, 0.34, 8]} />
            <meshStandardMaterial {...MAT.copperEnamel} />
          </mesh>
        </group>

        {/* Secondary Coil Bobbin (right limb, cobalt flanges + golden enameled copper) */}
        <group position={[0.39, 0.48, 0]}>
          <mesh position={[0, -0.275, 0]} castShadow>
            <boxGeometry args={[0.42, 0.032, 0.44]} />
            <meshStandardMaterial {...MAT.blueBakelite} />
          </mesh>
          <mesh position={[0, 0.275, 0]} castShadow>
            <boxGeometry args={[0.42, 0.032, 0.44]} />
            <meshStandardMaterial {...MAT.blueBakelite} />
          </mesh>
          <HelicalCoil3D
            turns={sTurns}
            radius={sRad}
            length={0.5}
            wireRadius={0.0135}
            axis="y"
            color="#d97706"
            metalness={0.86}
            roughness={0.22}
          />
          {/* Copper lead-outs toward front posts */}
          <mesh position={[-0.12, -0.34, 0.24]} rotation={[0.8, 0, 0.1]}>
            <cylinderGeometry args={[0.008, 0.008, 0.34, 8]} />
            <meshStandardMaterial color="#d97706" metalness={0.86} roughness={0.22} />
          </mesh>
          <mesh position={[0.14, -0.34, 0.24]} rotation={[0.8, 0, -0.18]}>
            <cylinderGeometry args={[0.008, 0.008, 0.34, 8]} />
            <meshStandardMaterial color="#d97706" metalness={0.86} roughness={0.22} />
          </mesh>
        </group>
      </group>

      {/* 4 KnurledBindingPosts aligned with p1, p2, s1, s2 */}
      <KnurledBindingPost position={[-0.56, 0.16, 0.36]} color="#dc2626" scale={0.62} />
      <KnurledBindingPost position={[-0.24, 0.16, 0.36]} color="#1e293b" scale={0.62} />
      <KnurledBindingPost position={[0.24, 0.16, 0.36]} color="#dc2626" scale={0.62} />
      <KnurledBindingPost position={[0.56, 0.16, 0.36]} color="#1e293b" scale={0.62} />
    </group>
  )
}

/* ============================================================================
 * 15. 金属丝电阻率测试架 (MetalWireBoard3D)
 * Ports: t1 (-1.52, 0.22, 0), t2 (1.52, 0.22, 0)
 * ============================================================================ */
const WIRE_MATERIAL_STYLE: Record<string, { color: string; metalness: number; roughness: number }> = {
  nichrome: { color: '#cbd5e1', metalness: 0.92, roughness: 0.22 },
  constantan: { color: '#d6cbb5', metalness: 0.9, roughness: 0.24 },
  iron: { color: '#64748b', metalness: 0.84, roughness: 0.34 },
  copper: { color: '#d97736', metalness: 0.94, roughness: 0.18 }
}

export const MetalWireBoard3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const materialKey = String(instance.params.material ?? 'nichrome')
  const lengthCm = Number(instance.params.lengthCm ?? 50)
  const diameterMm = Number(instance.params.diameterMm ?? 0.4)

  const wireMat = WIRE_MATERIAL_STYLE[materialKey] ?? WIRE_MATERIAL_STYLE.nichrome
  const wireRadius = 0.0055 + Math.min(1, Math.max(0, (diameterMm - 0.1) / 1.4)) * 0.0145
  // Map 10..100 cm smoothly along the 3.00u graduated ruler span
  const jockeyX = THREE.MathUtils.clamp(-1.46 + (lengthCm / 100) * 2.86, -1.28, 1.38)

  return (
    <group>
      <RubberFeet width={3.4} depth={0.58} radius={0.03} height={0.018} inset={0.12} />

      {/* Varnished hardwood resistivity bench board (top at y = 0.118) */}
      <ChamferedBox
        width={3.4}
        height={0.1}
        depth={0.58}
        bevel={0.016}
        position={[0, 0.068, 0]}
        color="#a87442"
        metalness={0.06}
        roughness={0.46}
      />

      {/* Dark phenolic end-trim bars & corner mounting screws */}
      {([-1.64, 1.64] as const).map((ex, i) => (
        <mesh key={i} position={[ex, 0.072, 0]} castShadow>
          <boxGeometry args={[0.07, 0.106, 0.56]} />
          <meshStandardMaterial color="#3b2618" roughness={0.52} />
        </mesh>
      ))}
      {[
        [-1.56, -0.22],
        [1.56, -0.22],
        [-1.56, 0.22],
        [1.56, 0.22]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.122, sz]} radius={0.016} color="#d4a23a" />
      ))}

      {/* Embedded brushed-brass graduated ruler strip */}
      <mesh position={[0, 0.121, 0.15]} receiveShadow>
        <boxGeometry args={[3.06, 0.012, 0.145]} />
        <meshStandardMaterial color="#d8c394" metalness={0.68} roughness={0.32} />
      </mesh>
      <GraduatedTicks3D
        length={2.96}
        count={50}
        majorEvery={10}
        midEvery={5}
        tickLength={0.085}
        tickWidth={0.008}
        tickThickness={0.006}
        axis="x"
        spreadAxis="z"
        color="#1e293b"
        majorColor="#b91c1c"
        position={[0, 0.129, 0.082]}
      />

      {/* Rear stainless guide rail for sliding contact jockey */}
      <mesh position={[0, 0.182, -0.19]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.016, 0.016, 2.98, 14]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      {([-1.48, 1.48] as const).map((px, i) => (
        <mesh key={i} position={[px, 0.155, -0.19]} castShadow>
          <boxGeometry args={[0.056, 0.08, 0.068]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
      ))}

      {/* Dual machined brass wire-clamping anchor saddles beside binding posts */}
      {([-1.42, 1.42] as const).map((cx, i) => (
        <group key={i} position={[cx, 0.118, 0]}>
          <mesh position={[0, 0.036, 0]} castShadow>
            <boxGeometry args={[0.088, 0.072, 0.11]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {/* Knurled clamping thumbscrew on top */}
          <mesh position={[0, 0.095, 0]} castShadow>
            <cylinderGeometry args={[0.034, 0.034, 0.048, 16]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        </group>
      ))}

      {/* Taut metallic resistance wire reflecting diameterMm & material */}
      <mesh position={[0, 0.186, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[wireRadius, wireRadius, 2.98, 14]} />
        <meshStandardMaterial {...wireMat} />
      </mesh>

      {/* Sliding brass knife-edge contact jockey positioned by lengthCm */}
      <group position={[jockeyX, 0.118, 0]}>
        {/* Rear bronze linear slider sleeve riding on guide rail */}
        <mesh position={[0, 0.064, -0.19]} castShadow>
          <boxGeometry args={[0.14, 0.072, 0.082]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Cantilever brass jockey bridge reaching forward to wire */}
        <mesh position={[0, 0.11, -0.095]} castShadow>
          <boxGeometry args={[0.084, 0.026, 0.22]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Insulated bakelite press cap on top */}
        <mesh position={[0, 0.145, -0.05]} castShadow>
          <cylinderGeometry args={[0.042, 0.048, 0.048, 16]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
        {/* Brass knife-edge contact blade touching the taut wire */}
        <mesh position={[0, 0.082, 0]} castShadow>
          <boxGeometry args={[0.018, 0.046, 0.048]} />
          <meshStandardMaterial {...MAT.copper} />
        </mesh>
        {/* Red anodized scale index needle extending over ruler */}
        <mesh position={[0, 0.032, 0.095]} rotation={[0.42, 0, 0]}>
          <boxGeometry args={[0.012, 0.012, 0.15]} />
          <meshStandardMaterial color="#dc2626" roughness={0.32} />
        </mesh>
      </group>

      {/* 2 KnurledBindingPosts aligned with t1 (-1.52, 0.22, 0) & t2 (1.52, 0.22, 0) */}
      <KnurledBindingPost position={[-1.52, 0.118, 0]} color="#dc2626" scale={0.62} />
      <KnurledBindingPost position={[1.52, 0.118, 0]} color="#1e293b" scale={0.62} />
    </group>
  )
}
