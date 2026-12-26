import React, { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { Apparatus3DRenderProps } from '@renderer/core/types'
import { useLabStore } from '@renderer/store/useLabStore'
import {
  ChamferedBox,
  GraduatedTicks3D,
  HelicalCoil3D,
  MAT,
  RotaryKnob3D,
  RubberFeet,
  SevenSegmentDisplay3D,
  SlottedScrew,
  ToggleSwitch3D,
  usePartDrag
} from '@renderer/apparatus/models/shared/HardwareParts'

/* ============================================================================
 * 1. 密封刻度注射器 (Graduated Gas Syringe) — 15 × 3.6 × 4.4 cm
 *    Port: nozzle (+0.78, 0.28, 0)
 * ============================================================================ */

export const GasSyringe3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  simOutput,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const volMl = Math.min(60, Math.max(0, Number(instance.params.volumeMl ?? 30)))
  const tempC = Number(simOutput?.coupledTempC ?? instance.params.temperatureC ?? 25)
  const frac = volMl / 60
  const startVolRef = useRef(volMl)

  const handlePlungerDown = usePartDrag({
    onStart: () => {
      startVolRef.current = volMl
      onCommitHistory?.()
    },
    onDrag: (dx) => {
      // Pulling left (-X) increases volume; pushing right (+X) compresses gas
      const next = Math.max(5, Math.min(60, Math.round(startVolRef.current - dx * 0.25)))
      onParamChange?.('volumeMl', next, false)
    },
    onPartDragChange
  })
  // Front inner barrel end at x = +0.56, 60mL mark at x = -0.36 (0.92u stroke)
  const pistonX = 0.56 - frac * 0.92
  const barrelY = 0.28

  // Winged borosilicate rear finger-flange collar around barrel (extruded along X)
  const flangeGeo = useMemo(() => {
    const s = new THREE.Shape()
    // Outer winged oval in (z, y) plane
    const w = 0.26
    const h = 0.21
    const r = 0.08
    s.moveTo(-w + r, -h)
    s.lineTo(w - r, -h)
    s.quadraticCurveTo(w, -h, w, -h + r)
    s.lineTo(w, h - r)
    s.quadraticCurveTo(w, h, w - r, h)
    s.lineTo(-w + r, h)
    s.quadraticCurveTo(-w, h, -w, h - r)
    s.lineTo(-w, -h + r)
    s.quadraticCurveTo(-w, -h, -w + r, -h)

    // Central bore matching syringe barrel inner radius
    const hole = new THREE.Path()
    hole.absarc(0, 0, 0.16, 0, Math.PI * 2, true)
    s.holes.push(hole)

    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 20
    })
    g.translate(0, 0, -0.016)
    g.rotateY(Math.PI / 2)
    g.computeVertexNormals()
    return g
  }, [])

  useEffect(() => () => flangeGeo.dispose(), [flangeGeo])

  const gasLen = Math.max(0.02, 0.565 - pistonX)
  const gasWarm = Math.min(1, Math.max(0, (tempC - 25) / 75))
  const gasColor = gasWarm > 0.35 ? '#fdba74' : '#7dd3fc'

  // Live animated kinetic-theory 3D gas molecules bouncing inside the enclosed syringe volume!
  const molSeeds = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        fx: ((i * 37) % 100) / 100,
        fy: ((((i * 53) % 100) / 100) - 0.5) * 0.21,
        fz: ((((i * 71) % 100) / 100) - 0.5) * 0.21,
        vx: (i % 2 === 0 ? 1 : -1) * (0.42 + (i % 5) * 0.12),
        vy: ((i % 3) - 1) * 0.32 + 0.14,
        vz: (((i + 1) % 3) - 1) * 0.3 - 0.12
      })),
    []
  )
  const molPosRef = useRef<{ x: number; y: number; z: number; vx: number; vy: number; vz: number }[]>(
    molSeeds.map((s) => ({
      x: pistonX + 0.04 + s.fx * Math.max(0.04, gasLen - 0.08),
      y: s.fy,
      z: s.fz,
      vx: s.vx,
      vy: s.vy,
      vz: s.vz
    }))
  )
  const molMeshRefs = useRef<(THREE.Mesh | null)[]>([])

  useFrame((_s, rawDt) => {
    const dt = Math.min(0.04, rawDt)
    const speedGain = Math.sqrt(Math.max(240, tempC + 273.15) / 298.15) * (1 + (1 - frac) * 0.55)
    const xMin = pistonX + 0.032
    const xMax = 0.545
    const rMax = 0.122
    for (let i = 0; i < molPosRef.current.length; i++) {
      const m = molPosRef.current[i]
      m.x += m.vx * speedGain * dt
      m.y += m.vy * speedGain * dt
      m.z += m.vz * speedGain * dt
      if (m.x < xMin) {
        m.x = xMin
        m.vx = Math.abs(m.vx)
      } else if (m.x > xMax) {
        m.x = xMax
        m.vx = -Math.abs(m.vx)
      }
      const rSq = m.y * m.y + m.z * m.z
      if (rSq > rMax * rMax) {
        const r = Math.sqrt(rSq)
        m.y = (m.y / r) * rMax
        m.z = (m.z / r) * rMax
        m.vy = -m.vy
        m.vz = -m.vz
      }
      const mesh = molMeshRefs.current[i]
      if (mesh) mesh.position.set(m.x, barrelY + m.y, m.z)
    }
  })

  return (
    <group>
      {/* Slotted anodized aluminum bench cradle grounded cleanly at y = 0 */}
      <RubberFeet width={1.08} depth={0.42} radius={0.034} height={0.018} inset={0.07} />
      <ChamferedBox
        width={1.1}
        height={0.056}
        depth={0.42}
        bevel={0.012}
        position={[0.08, 0.046, 0]}
        color="#334155"
        metalness={0.62}
        roughness={0.38}
      />
      {/* Central machined lightening slot along cradle rail */}
      <mesh position={[0.08, 0.076, 0]}>
        <boxGeometry args={[0.64, 0.006, 0.11]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} />
      </mesh>
      {/* Twin U-shaped anodized aluminum cradle saddles with rubber V-liners */}
      {[-0.31, 0.44].map((cx, i) => (
        <group key={i} position={[cx, 0, 0]}>
          {/* Left & right cheek posts */}
          <ChamferedBox
            width={0.1}
            height={0.19}
            depth={0.065}
            bevel={0.008}
            position={[0, 0.165, -0.175]}
            color="#94a3b8"
            metalness={0.78}
            roughness={0.28}
          />
          <ChamferedBox
            width={0.1}
            height={0.19}
            depth={0.065}
            bevel={0.008}
            position={[0, 0.165, 0.175]}
            color="#94a3b8"
            metalness={0.78}
            roughness={0.28}
          />
          {/* Lower curved saddle cradle */}
          <mesh position={[0, 0.105, 0]}>
            <boxGeometry args={[0.1, 0.045, 0.34]} />
            <meshStandardMaterial {...MAT.brushedAlum} />
          </mesh>
          {/* Black elastomer cradle cushion pads */}
          <mesh position={[0, 0.145, -0.135]} rotation={[0.45, 0, 0]}>
            <boxGeometry args={[0.085, 0.016, 0.09]} />
            <meshStandardMaterial {...MAT.rubber} />
          </mesh>
          <mesh position={[0, 0.145, 0.135]} rotation={[-0.45, 0, 0]}>
            <boxGeometry args={[0.085, 0.016, 0.09]} />
            <meshStandardMaterial {...MAT.rubber} />
          </mesh>
          <SlottedScrew position={[0, 0.078, 0.175]} radius={0.016} />
        </group>
      ))}
      {/* Stainless clamping strap + brass locking thumbscrew on front saddle */}
      <mesh position={[0.44, barrelY, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.184, 0.01, 8, 24, Math.PI]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>
      <mesh position={[0.44, barrelY + 0.215, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.032, 0.042, 16]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Clear borosilicate glass barrel (x = -0.46 to +0.58) */}
      <mesh position={[0.06, barrelY, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.175, 0.175, 1.04, 28, 1, true]} />
        <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.34} side={THREE.DoubleSide} />
      </mesh>
      {/* Front glass barrel end-wall & tapered borosilicate shoulder */}
      <mesh position={[0.615, barrelY, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.064, 0.175, 0.072, 24]} />
        <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.44} />
      </mesh>
      {/* Molded borosilicate rear finger flanges */}
      <mesh geometry={flangeGeo} position={[-0.46, barrelY, 0]} castShadow>
        <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.5} />
      </mesh>
      {/* Stainless reinforcement ring at barrel collar */}
      <mesh position={[-0.44, barrelY, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.178, 0.008, 8, 24]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>

      {/* Machined stainless Luer-lock pressure nozzle terminating at x = +0.78 (nozzle port) */}
      <group position={[0.65, barrelY, 0]}>
        <mesh position={[0.025, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.072, 0.076, 0.048, 18]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
        <mesh position={[0.092, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.036, 0.052, 0.11, 16]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        {/* Hose barb lock ring */}
        <mesh position={[0.115, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.042, 0.008, 8, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>

      {/* Physical 3D volume graduation marks along upper front barrel surface (0–60 mL) */}
      <group position={[0.1, barrelY + 0.178, -0.028]}>
        <GraduatedTicks3D
          length={0.92}
          count={30}
          majorEvery={5}
          midEvery={1}
          tickLength={0.064}
          tickWidth={0.0055}
          tickThickness={0.004}
          axis="x"
          spreadAxis="z"
          color="#0f172a"
          majorColor="#dc2626"
        />
      </group>

      {/* Subtle translucent enclosed gas volume inside barrel */}
      <mesh position={[pistonX + gasLen / 2, barrelY, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.15, 0.15, gasLen, 22]} />
        <meshStandardMaterial
          color={gasColor}
          transparent
          opacity={0.14 + (1 - frac) * 0.12}
          roughness={0.2}
          depthWrite={false}
        />
      </mesh>

      {/* Live animated bouncing 3D gas molecules visibly compressing as plunger pushes in! */}
      {molSeeds.map((_, i) => (
        <mesh
          key={`mol-${i}`}
          ref={(el) => {
            molMeshRefs.current[i] = el
          }}
          position={[pistonX + gasLen * 0.5, barrelY, 0]}
        >
          <sphereGeometry args={[0.017, 10, 10]} />
          <meshStandardMaterial
            color={gasWarm > 0.35 ? '#fb923c' : '#38bdf8'}
            emissive={gasWarm > 0.35 ? '#ea580c' : '#0284c7'}
            emissiveIntensity={0.85}
          />
        </mesh>
      ))}

      {/* Internal dynamic piston assembly: dual-ring black rubber seal + stainless plunger + thumb pad */}
      <group position={[pistonX, barrelY, 0]}>
        {/* Conical elastomer nose */}
        <mesh position={[0.015, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.11, 0.15, 0.032, 24]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
        {/* Main piston elastomer core */}
        <mesh position={[-0.068, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.144, 0.144, 0.135, 24]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
        {/* Dual raised black rubber O-ring sealing beads */}
        <mesh position={[-0.022, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.145, 0.019, 10, 26]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
        <mesh position={[-0.105, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.145, 0.019, 10, 26]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
        {/* Machined aluminum piston backing retainer */}
        <mesh position={[-0.148, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.125, 0.125, 0.022, 20]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>

        {/* Stainless cruciform-ribbed plunger rod */}
        <mesh position={[-0.6, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.038, 0.038, 0.9, 16]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[-0.58, 0, 0]}>
          <boxGeometry args={[0.84, 0.14, 0.014]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        <mesh position={[-0.58, 0, 0]}>
          <boxGeometry args={[0.84, 0.014, 0.14]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>

        {/* Ergonomic stepped aluminum thumb pad flange — drag left/right directly to compress/expand gas */}
        <mesh position={[-1.06, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.165, 0.155, 0.042, 24]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
        <mesh
          position={[-1.02, 0, 0]}
          onPointerOver={(e) => {
            e.stopPropagation()
            document.body.style.cursor = 'ew-resize'
          }}
          onPointerOut={(e) => {
            e.stopPropagation()
            document.body.style.cursor = ''
          }}
          onPointerDown={handlePlungerDown}
        >
          <sphereGeometry args={[0.26, 12, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <mesh position={[-1.084, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.135, 0.012, 8, 24]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 2. 数字压强传感器 (Digital Pressure Sensor) — 11.8 × 7.8 × 3.4 cm
 *    Port: gas-in (-0.66, 0.16, 0)
 * ============================================================================ */

export const PressureSensor3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const kPa = Number(simOutput?.coupledPressureKPa ?? instance.params.pressureKPa ?? 101.3)

  return (
    <group>
      <RubberFeet width={1.12} depth={0.74} radius={0.04} height={0.026} inset={0.1} />

      {/* Chamfered dark-slate DIS laboratory housing */}
      <ChamferedBox
        width={1.14}
        height={0.285}
        depth={0.76}
        bevel={0.022}
        position={[0, 0.168, 0]}
        color="#1f2937"
        metalness={0.34}
        roughness={0.38}
      />

      {/* Anodized burnt-orange front/rear protective trim bumpers */}
      <mesh position={[0, 0.168, 0.376]}>
        <boxGeometry args={[1.04, 0.055, 0.018]} />
        <meshStandardMaterial color="#ea580c" metalness={0.42} roughness={0.34} />
      </mesh>
      <mesh position={[0, 0.168, -0.376]}>
        <boxGeometry args={[1.04, 0.055, 0.018]} />
        <meshStandardMaterial color="#ea580c" metalness={0.42} roughness={0.34} />
      </mesh>

      {/* Recessed top brushed dark bezel plate */}
      <mesh position={[0, 0.312, 0]} receiveShadow>
        <boxGeometry args={[1.04, 0.008, 0.66]} />
        <meshStandardMaterial color="#111827" roughness={0.44} metalness={0.26} />
      </mesh>
      {/* 4 corner housing screws */}
      {[
        [-0.47, -0.28],
        [0.47, -0.28],
        [-0.47, 0.28],
        [0.47, 0.28]
      ].map(([sx, sz], i) => (
        <SlottedScrew key={i} position={[sx, 0.318, sz]} radius={0.017} />
      ))}

      {/* Live amber pure-3D SevenSegmentDisplay3D readout */}
      <SevenSegmentDisplay3D
        value={kPa.toFixed(1)}
        position={[0.16, 0.322, -0.05]}
        rotation={[-Math.PI / 2, 0, 0]}
        bezelWidth={0.58}
        bezelHeight={0.22}
        color="#fb923c"
        bgColor="#070b12"
        emissive
      />

      {/* Tactile ZERO / HOLD buttons + active telemetry LED */}
      <mesh position={[0.02, 0.324, 0.18]} castShadow>
        <cylinderGeometry args={[0.036, 0.04, 0.022, 16]} />
        <meshStandardMaterial color="#334155" roughness={0.38} />
      </mesh>
      <mesh position={[0.16, 0.324, 0.18]} castShadow>
        <cylinderGeometry args={[0.036, 0.04, 0.022, 16]} />
        <meshStandardMaterial color="#ea580c" roughness={0.35} />
      </mesh>
      <mesh position={[0.31, 0.322, 0.18]}>
        <sphereGeometry args={[0.02, 12, 12]} />
        <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.8} />
      </mesh>

      {/* Small top transparent window revealing internal silicon MEMS pressure diaphragm chip */}
      <group position={[-0.33, 0.312, -0.03]}>
        {/* Metallic inspection frame */}
        <mesh position={[0, 0.004, 0]}>
          <boxGeometry args={[0.31, 0.014, 0.31]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {/* Recessed sensor cavity */}
        <mesh position={[0, -0.008, 0]}>
          <boxGeometry args={[0.26, 0.018, 0.26]} />
          <meshStandardMaterial color="#090d14" roughness={0.85} />
        </mesh>
        {/* Internal green MEMS daughterboard PCB */}
        <mesh position={[0, -0.002, 0]}>
          <boxGeometry args={[0.22, 0.008, 0.22]} />
          <meshStandardMaterial {...MAT.pcb} />
        </mesh>
        {/* Ceramic chip carrier + glossy silicon MEMS pressure diaphragm die */}
        <mesh position={[0, 0.005, 0]}>
          <boxGeometry args={[0.135, 0.008, 0.135]} />
          <meshStandardMaterial {...MAT.ceramic} />
        </mesh>
        <mesh position={[0, 0.01, 0]}>
          <boxGeometry args={[0.095, 0.005, 0.095]} />
          <meshStandardMaterial color="#1e1b4b" metalness={0.85} roughness={0.14} />
        </mesh>
        {/* Central micromachined pressure diaphragm ring */}
        <mesh position={[0, 0.014, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.026, 0.004, 8, 18]} />
          <meshStandardMaterial {...MAT.gold} />
        </mesh>
        {/* Gold wirebond contact pads around die */}
        {[-0.056, 0.056].map((px, i) =>
          [-0.03, 0, 0.03].map((pz, j) => (
            <mesh key={`${i}-${j}`} position={[px, 0.01, pz]}>
              <boxGeometry args={[0.012, 0.004, 0.012]} />
              <meshStandardMaterial {...MAT.gold} />
            </mesh>
          ))
        )}
        {/* Internal brass capillary pressure duct running toward -X inlet */}
        <mesh position={[-0.09, 0.004, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.014, 0.014, 0.09, 12]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Clear acrylic inspection lens */}
        <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.265, 0.265]} />
          <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.28} />
        </mesh>
      </group>

      {/* Machined brass barbed hose fitting with silicone collar at x = -0.66, y = 0.16 (gas-in port) */}
      <group position={[-0.57, 0.16, 0]}>
        {/* Hexagonal brass bulkhead nut */}
        <mesh position={[-0.016, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.072, 0.072, 0.034, 6]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* Smooth brass shank */}
        <mesh position={[-0.085, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.036, 0.036, 0.14, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* 3 machined conical hose barb serrations */}
        {[-0.055, -0.095, -0.135].map((bx, i) => (
          <mesh key={i} position={[bx, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <cylinderGeometry args={[0.052, 0.034, 0.026, 16]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
        ))}
        {/* Dark internal air bore opening */}
        <mesh position={[-0.156, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.02, 0.02, 0.008, 12]} />
          <meshStandardMaterial color="#090d14" roughness={0.9} />
        </mesh>
        {/* Translucent silicone sealing collar sleeve */}
        <mesh position={[-0.072, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.058, 0.058, 0.085, 18, 1, true]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} color="#e0f2fe" opacity={0.46} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 3. 实验室温度计 (Lab Thermometer) — -10 ~ 110 °C, Height 24 cm
 *    Port: bulb (0, 0.10, 0)
 * ============================================================================ */

export const Thermometer3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput, darkRoom }) => {
  const t = Number(simOutput?.coupledTempC ?? instance.params.temperatureC ?? 25)
  const frac = Math.min(1, Math.max(0.02, (t + 10) / 120))
  const colTopY = 0.36 + frac * 1.8
  const colBaseY = 0.18
  const colH = Math.max(0.08, colTopY - colBaseY)

  return (
    <group>
      {/* Crimson glass sensing bulb centered around y = 0.10 (matches bulb port) */}
      <group position={[0, 0.1, 0]}>
        {/* Inner crimson alcohol/mercury reservoir capsule */}
        <mesh castShadow>
          <capsuleGeometry args={[0.052, 0.085, 10, 18]} />
          <meshStandardMaterial
            color="#dc2626"
            roughness={0.18}
            metalness={0.15}
            emissive="#dc2626"
            emissiveIntensity={darkRoom ? 0.4 : 0.08}
          />
        </mesh>
        {/* Outer clear borosilicate glass sensing bulb wall */}
        <mesh>
          <capsuleGeometry args={[0.065, 0.095, 10, 18]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.34} />
        </mesh>
      </group>

      {/* Tapered constricted glass bulb-to-stem neck */}
      <mesh position={[0, 0.245, 0]}>
        <cylinderGeometry args={[0.052, 0.044, 0.09, 18]} />
        <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.4} />
      </mesh>

      {/* White enameled internal backing scale strip */}
      <mesh position={[0, 1.26, -0.015]}>
        <boxGeometry args={[0.068, 1.88, 0.008]} />
        <meshStandardMaterial {...MAT.enamelWhite} />
      </mesh>

      {/* Vertical physical 3D graduation ticks (-10..110 °C across 1.80u span) */}
      <group position={[0.01, 1.26, -0.009]}>
        <GraduatedTicks3D
          length={1.8}
          count={48}
          majorEvery={4}
          midEvery={2}
          tickLength={0.023}
          tickWidth={0.0042}
          tickThickness={0.004}
          axis="y"
          spreadAxis="x"
          color="#1e293b"
          majorColor="#dc2626"
        />
      </group>

      {/* Fine inner capillary bore tube */}
      <mesh position={[0, 1.26, 0.008]}>
        <cylinderGeometry args={[0.017, 0.017, 1.92, 12]} />
        <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.28} />
      </mesh>

      {/* Dynamic crimson liquid column rising with temperatureC */}
      <mesh position={[0, colBaseY + colH / 2, 0.008]}>
        <cylinderGeometry args={[0.013, 0.013, colH, 12]} />
        <meshStandardMaterial
          color="#dc2626"
          roughness={0.2}
          emissive="#ef4444"
          emissiveIntensity={darkRoom ? 0.55 : 0.12}
        />
      </mesh>
      {/* Meniscus bead at top of liquid column */}
      <mesh position={[0, colTopY, 0.008]}>
        <sphereGeometry args={[0.0135, 10, 10]} />
        <meshStandardMaterial color="#ef4444" roughness={0.18} />
      </mesh>

      {/* Outer borosilicate glass stem */}
      <mesh position={[0, 1.28, 0]} castShadow>
        <cylinderGeometry args={[0.052, 0.052, 1.98, 22, 1, true]} />
        <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.32} side={THREE.DoubleSide} />
      </mesh>

      {/* Hexagonal crimson silicone anti-roll safety collar near top */}
      <mesh position={[0, 2.2, 0]} castShadow>
        <cylinderGeometry args={[0.072, 0.072, 0.052, 6]} />
        <meshStandardMaterial color="#dc2626" roughness={0.55} metalness={0.05} />
      </mesh>

      {/* Sealed glass dome cap & top hanging eyelet ring (total height ≈ 2.40u) */}
      <mesh position={[0, 2.275, 0]}>
        <sphereGeometry args={[0.052, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.44} />
      </mesh>
      <mesh position={[0, 2.355, 0]} castShadow>
        <torusGeometry args={[0.036, 0.01, 10, 20]} />
        <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.58} />
      </mesh>
    </group>
  )
}

/* ============================================================================
 * 4. 水浴加热器 (Water-Bath Heater & Beaker) — 14.5 × 14.5 × 15.0 cm
 *    Port: bath (0, 0.88, 0)
 * ============================================================================ */

interface BubbleSeed {
  angle: number
  radius: number
  phase: number
  speed: number
  size: number
}

export const WaterBathHeater3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const targetTempC = Math.min(100, Math.max(20, Number(instance.params.targetTempC ?? 60)))
  const on = Boolean(instance.params.heaterOn ?? true)
  const startTempRef = useRef(targetTempC)

  const heatFrac = (targetTempC - 20) / 80
  const dialAngle = -2.1 + heatFrac * 4.2
  const coilEmissive = on ? 0.85 + heatFrac * 1.65 : 0

  // Deterministic seed layout for rising thermal convection micro-bubbles
  const bubbleSeeds = useMemo<BubbleSeed[]>(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        angle: i * 2.39996, // golden angle spread
        radius: 0.06 + ((i * 37) % 100) * 0.0033,
        phase: (i / 16) % 1,
        speed: 0.28 + (i % 5) * 0.08,
        size: 0.011 + (i % 3) * 0.0045
      })),
    []
  )
  const bubbleRefs = useRef<(THREE.Mesh | null)[]>([])

  useFrame(({ clock }) => {
    if (!on) return
    const t = clock.getElapsedTime()
    const rate = 0.55 + heatFrac * 1.65
    for (let i = 0; i < bubbleSeeds.length; i++) {
      const m = bubbleRefs.current[i]
      if (!m) continue
      const s = bubbleSeeds[i]
      const prog = (s.phase + t * s.speed * rate) % 1
      const y = 0.5 + prog * 0.72
      const wobble = Math.sin(t * 4 + i * 1.7) * 0.018
      m.position.set(
        Math.cos(s.angle) * s.radius + wobble,
        y,
        Math.sin(s.angle) * s.radius + wobble * 0.7
      )
      const scale = Math.sin(prog * Math.PI) * (0.7 + heatFrac * 0.5)
      m.scale.setScalar(Math.max(0.001, scale))
    }
  })

  return (
    <group>
      {/* 4 heat-resistant rubber base feet grounded at y = 0 */}
      <RubberFeet width={1.4} depth={1.4} radius={0.058} height={0.036} inset={0.14} />

      {/* Chamfered enameled electric hotplate chassis */}
      <ChamferedBox
        width={1.44}
        height={0.34}
        depth={1.44}
        bevel={0.024}
        position={[0, 0.206, 0]}
        color="#e5eaf0"
        metalness={0.18}
        roughness={0.3}
      />

      {/* Side stainless ventilation louvers */}
      {[-0.724, 0.724].map((sx, sideIdx) => (
        <group key={sideIdx} position={[sx, 0.19, 0]}>
          {[-0.28, -0.14, 0, 0.14, 0.28].map((lz, i) => (
            <mesh key={i} position={[0, 0, lz]}>
              <boxGeometry args={[0.012, 0.12, 0.036]} />
              <meshStandardMaterial color="#334155" roughness={0.6} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Dark recessed front control fascia panel */}
      <ChamferedBox
        width={1.24}
        height={0.23}
        depth={0.03}
        bevel={0.008}
        position={[0, 0.195, 0.712]}
        color="#1e293b"
        metalness={0.32}
        roughness={0.38}
      />
      <SlottedScrew position={[-0.57, 0.275, 0.73]} rotation={[Math.PI / 2, 0, 0]} radius={0.014} />
      <SlottedScrew position={[0.57, 0.275, 0.73]} rotation={[Math.PI / 2, 0, 0]} radius={0.014} />
      <SlottedScrew position={[-0.57, 0.115, 0.73]} rotation={[Math.PI / 2, 0, 0]} radius={0.014} />
      <SlottedScrew position={[0.57, 0.115, 0.73]} rotation={[Math.PI / 2, 0, 0]} radius={0.014} />

      {/* Front RotaryKnob3D temperature controller — tap or drag to dial water temp */}
      <RotaryKnob3D
        position={[-0.36, 0.195, 0.728]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.088}
        height={0.085}
        angleRad={dialAngle}
        color="#0f172a"
        accentColor="#f97316"
        ticks={9}
        onTap={() => onParamChange?.('targetTempC', targetTempC >= 100 ? 20 : Math.min(100, targetTempC + 10), true)}
        onDragStart={() => {
          startTempRef.current = targetTempC
          onCommitHistory?.()
        }}
        onDragDelta={(dx, dy) => {
          const next = Math.max(20, Math.min(100, Math.round(startTempRef.current + (dx - dy) * 0.35)))
          onParamChange?.('targetTempC', next, false)
        }}
        onPartDragChange={onPartDragChange}
      />

      {/* Front live SevenSegmentDisplay3D target temperature readout */}
      <SevenSegmentDisplay3D
        value={on ? `${Math.round(targetTempC)}C` : '---'}
        position={[0.02, 0.22, 0.73]}
        bezelWidth={0.34}
        bezelHeight={0.12}
        color="#fb923c"
        bgColor="#070b12"
        emissive={on}
      />
      {/* Amber heating element pilot jewel */}
      <mesh position={[0.02, 0.12, 0.73]}>
        <sphereGeometry args={[0.02, 12, 12]} />
        <meshStandardMaterial
          color={on ? '#f97316' : '#475569'}
          emissive={on ? '#ea580c' : '#000000'}
          emissiveIntensity={on ? 2.2 : 0}
        />
      </mesh>

      {/* Front ToggleSwitch3D power switch — tap directly to turn heater on/off */}
      <ToggleSwitch3D
        position={[0.37, 0.195, 0.728]}
        rotation={[Math.PI / 2, 0, 0]}
        on={on}
        scale={0.85}
        onToggle={() => onParamChange?.('heaterOn', !on, true)}
      />

      {/* Top burner assembly: recessed ceramic well + glowing HelicalCoil3D elements + smoked ceramic-glass plate */}
      <group position={[0, 0.376, 0]}>
        {/* Brushed stainless burner surround collar */}
        <mesh position={[0, 0.018, 0]} castShadow>
          <cylinderGeometry args={[0.61, 0.635, 0.036, 36]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {/* Dark ceramic thermal reflector cavity */}
        <mesh position={[0, 0.016, 0]}>
          <cylinderGeometry args={[0.56, 0.56, 0.022, 32]} />
          <meshStandardMaterial color="#18181b" roughness={0.82} />
        </mesh>
        {/* 3 radial ceramic coil support ribs */}
        {[0, 1, 2].map((k) => (
          <mesh key={k} position={[0, 0.028, 0]} rotation={[0, (k * Math.PI) / 3, 0]}>
            <boxGeometry args={[1.02, 0.012, 0.028]} />
            <meshStandardMaterial {...MAT.ceramic} />
          </mesh>
        ))}

        {/* Concentric glowing HelicalCoil3D electric burner heating elements */}
        <HelicalCoil3D
          turns={3}
          radius={0.4}
          length={0.022}
          wireRadius={0.021}
          axis="y"
          position={[0, 0.036, 0]}
          color={on ? '#ff6b35' : '#475569'}
          metalness={0.5}
          roughness={0.35}
          emissive={on ? '#ff3b00' : '#000000'}
          emissiveIntensity={coilEmissive}
          tubularSegments={72}
        />
        <HelicalCoil3D
          turns={2.5}
          radius={0.21}
          length={0.022}
          wireRadius={0.02}
          axis="y"
          position={[0, 0.036, 0]}
          color={on ? '#ff7847' : '#475569'}
          metalness={0.5}
          roughness={0.35}
          emissive={on ? '#ff4500' : '#000000'}
          emissiveIntensity={coilEmissive * 1.1}
          tubularSegments={56}
        />

        {/* Translucent smoked ceramic-glass cooktop plate over heating coils */}
        <mesh position={[0, 0.056, 0]} receiveShadow>
          <cylinderGeometry args={[0.575, 0.575, 0.02, 36]} />
          <meshPhysicalMaterial {...MAT.smokedGlass} opacity={0.44} />
        </mesh>
        <mesh position={[0, 0.066, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.578, 0.012, 10, 36]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      </group>

      {/* Borosilicate glass beaker seated centrally on cooktop (y = 0.44..1.48) */}
      <group>
        {/* Thick glass beaker base */}
        <mesh position={[0, 0.456, 0]}>
          <cylinderGeometry args={[0.478, 0.47, 0.028, 32]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.44} />
        </mesh>

        {/* Tinted heated water volume inside beaker (bath port at y = 0.88 sits in center) */}
        <mesh position={[0, 0.86, 0]}>
          <cylinderGeometry args={[0.452, 0.452, 0.78, 32]} />
          <meshPhysicalMaterial
            color={heatFrac > 0.6 ? '#7dd3fc' : '#38bdf8'}
            transparent
            opacity={0.36}
            roughness={0.08}
            ior={1.33}
            clearcoat={0.8}
          />
        </mesh>
        {/* Water surface meniscus highlight ring */}
        <mesh position={[0, 1.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.446, 0.008, 8, 32]} />
          <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.55} roughness={0.05} />
        </mesh>

        {/* Rising micro-bubbles when heaterOn */}
        {on &&
          bubbleSeeds.map((b, idx) => (
            <mesh
              key={idx}
              ref={(el) => {
                bubbleRefs.current[idx] = el
              }}
              position={[Math.cos(b.angle) * b.radius, 0.55 + b.phase * 0.65, Math.sin(b.angle) * b.radius]}
            >
              <sphereGeometry args={[b.size, 8, 8]} />
              <meshPhysicalMaterial
                color="#f0f9ff"
                transparent
                opacity={0.72}
                roughness={0.05}
                clearcoat={1}
              />
            </mesh>
          ))}

        {/* Open cylindrical borosilicate glass beaker wall */}
        <mesh position={[0, 0.96, 0]} castShadow>
          <cylinderGeometry args={[0.482, 0.478, 1.02, 32, 1, true]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.3} side={THREE.DoubleSide} />
        </mesh>

        {/* Rolled borosilicate rim & pouring spout lip */}
        <mesh position={[0, 1.472, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.484, 0.015, 10, 36]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.55} />
        </mesh>
        <mesh position={[0.495, 1.468, 0]} rotation={[0, 0, -0.45]}>
          <cylinderGeometry args={[0.022, 0.036, 0.065, 12, 1, true, -Math.PI / 2, Math.PI]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.5} side={THREE.DoubleSide} />
        </mesh>

        {/* Physical ceramic-fired graduated volume tick bands on front glass wall */}
        <group position={[-0.035, 0.96, 0.486]}>
          <GraduatedTicks3D
            length={0.7}
            count={10}
            majorEvery={5}
            midEvery={1}
            tickLength={0.075}
            tickWidth={0.008}
            tickThickness={0.005}
            axis="y"
            spreadAxis="x"
            color="#f8fafc"
            majorColor="#bae6fd"
          />
        </group>
      </group>
    </group>
  )
}

/* ============================================================================
 * 5. 油膜法浅水盘 (Oil-Film Shallow Tray) — 30 × 30 × 3.4 cm
 *    Port: surface (0, 0.24, 0)
 * ============================================================================ */

export const OilFilmTray3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const area = Math.max(10, Number(instance.params.filmAreaCm2 ?? 120))
  const areaKey = Math.round(area)
  const rFilm = Math.min(1.22, Math.max(0.26, Math.sqrt(areaKey / Math.PI) * 0.1))
  const simStatus = useLabStore((s) => s.simStatus)
  const spreadGroupRef = useRef<THREE.Group>(null)
  const dropMeshRef = useRef<THREE.Mesh>(null)
  const spreadClockRef = useRef(2.0)

  useEffect(() => {
    if (simStatus === 'running') {
      spreadClockRef.current = 0
    }
  }, [simStatus])

  useFrame((_s, rawDt) => {
    const dt = Math.min(0.05, rawDt)
    if (simStatus === 'running' && spreadClockRef.current < 2.2) {
      spreadClockRef.current += dt
    }
    const t = spreadClockRef.current
    if (dropMeshRef.current) {
      if (t < 0.42) {
        dropMeshRef.current.visible = true
        const frac = t / 0.42
        dropMeshRef.current.position.y = 1.15 - frac * frac * 0.9
      } else {
        dropMeshRef.current.visible = false
      }
    }
    if (spreadGroupRef.current) {
      const s = t < 0.42 ? 0.08 : Math.min(1, 0.08 + 0.92 * (1 - Math.exp(-(t - 0.42) * 2.8)))
      spreadGroupRef.current.scale.set(s, 1, s)
    }
  })

  // Build complementary organic monolayer oleic-acid film + matte talcum-powder ring + pushed powder border
  const { filmGeo, powderGeo, ridgeGeo } = useMemo(() => {
    const pts: THREE.Vector2[] = []
    const steps = 48
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2
      // Subtle authentic organic monolayer edge modulation (preserves mean radius rFilm)
      const wobble =
        1 +
        0.045 * Math.sin(a * 3 + 0.6) +
        0.03 * Math.cos(a * 5 - 0.9) +
        0.018 * Math.sin(a * 7 + 1.4)
      const r = Math.min(1.26, rFilm * wobble)
      pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r))
    }

    // Glossy oleic-acid monolayer film shape
    const filmShape = new THREE.Shape(pts)
    const fGeo = new THREE.ShapeGeometry(filmShape, 24)
    fGeo.rotateX(-Math.PI / 2)

    // Matte white talcum-powder sheet covering water with organic cleared hole matching the film
    const half = 1.36
    const pShape = new THREE.Shape()
    pShape.moveTo(-half, -half)
    pShape.lineTo(half, -half)
    pShape.lineTo(half, half)
    pShape.lineTo(-half, half)
    pShape.closePath()
    const hole = new THREE.Path(pts.slice().reverse())
    pShape.holes.push(hole)
    const pGeo = new THREE.ShapeGeometry(pShape, 24)
    pGeo.rotateX(-Math.PI / 2)

    // Delicate pushed talcum-powder meniscus border ridge encircling the oil film
    const ridgePts = pts.map((p) => new THREE.Vector3(p.x, 0, -p.y))
    const ridgeCurve = new THREE.CatmullRomCurve3(ridgePts, true)
    const rGeo = new THREE.TubeGeometry(ridgeCurve, 56, 0.014, 8, true)

    return { filmGeo: fGeo, powderGeo: pGeo, ridgeGeo: rGeo }
  }, [rFilm])

  useEffect(() => {
    return () => {
      filmGeo.dispose()
      powderGeo.dispose()
      ridgeGeo.dispose()
    }
  }, [filmGeo, powderGeo, ridgeGeo])

  return (
    <group>
      {/* Low anti-slip corner bumper feet grounded at y = 0 */}
      <RubberFeet width={2.82} depth={2.82} radius={0.075} height={0.018} inset={0.18} />

      {/* Molded shallow tray bottom slab */}
      <ChamferedBox
        width={2.86}
        height={0.055}
        depth={2.86}
        bevel={0.014}
        position={[0, 0.045, 0]}
        color="#eef2f7"
        metalness={0.08}
        roughness={0.34}
      />

      {/* 4 stepped hollow perimeter basin walls (inner cavity 2.74 × 2.74) */}
      <mesh position={[0, 0.175, -1.41]} castShadow receiveShadow>
        <boxGeometry args={[2.9, 0.24, 0.08]} />
        <meshStandardMaterial {...MAT.enamelWhite} />
      </mesh>
      <mesh position={[0, 0.175, 1.41]} castShadow receiveShadow>
        <boxGeometry args={[2.9, 0.24, 0.08]} />
        <meshStandardMaterial {...MAT.enamelWhite} />
      </mesh>
      <mesh position={[-1.41, 0.175, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.24, 2.74]} />
        <meshStandardMaterial {...MAT.enamelWhite} />
      </mesh>
      <mesh position={[1.41, 0.175, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.24, 2.74]} />
        <meshStandardMaterial {...MAT.enamelWhite} />
      </mesh>

      {/* Stepped inner depth ledge inside basin walls */}
      {[
        { pos: [0, 0.12, -1.355] as [number, number, number], size: [2.74, 0.04, 0.035] as [number, number, number] },
        { pos: [0, 0.12, 1.355] as [number, number, number], size: [2.74, 0.04, 0.035] as [number, number, number] },
        { pos: [-1.355, 0.12, 0] as [number, number, number], size: [0.035, 0.04, 2.74] as [number, number, number] },
        { pos: [1.355, 0.12, 0] as [number, number, number], size: [0.035, 0.04, 2.74] as [number, number, number] }
      ].map((ledge, i) => (
        <mesh key={i} position={ledge.pos}>
          <boxGeometry args={ledge.size} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.42} />
        </mesh>
      ))}

      {/* Molded flared reinforced top rim (outer 3.00 × 3.00u) */}
      <ChamferedBox
        width={3.0}
        height={0.044}
        depth={0.14}
        bevel={0.012}
        position={[0, 0.308, -1.43]}
        color="#f1f5f9"
        metalness={0.08}
        roughness={0.28}
      />
      <ChamferedBox
        width={3.0}
        height={0.044}
        depth={0.14}
        bevel={0.012}
        position={[0, 0.308, 1.43]}
        color="#f1f5f9"
        metalness={0.08}
        roughness={0.28}
      />
      <ChamferedBox
        width={0.14}
        height={0.044}
        depth={2.74}
        bevel={0.012}
        position={[-1.43, 0.308, 0]}
        color="#f1f5f9"
        metalness={0.08}
        roughness={0.28}
      />
      <ChamferedBox
        width={0.14}
        height={0.044}
        depth={2.74}
        bevel={0.012}
        position={[1.43, 0.308, 0]}
        color="#f1f5f9"
        metalness={0.08}
        roughness={0.28}
      />

      {/* Side ergonomic rubberized lift grip tabs */}
      {[-1.505, 1.505].map((gx, i) => (
        <mesh key={i} position={[gx, 0.304, 0]} castShadow>
          <boxGeometry args={[0.045, 0.032, 0.64]} />
          <meshStandardMaterial color="#64748b" roughness={0.62} />
        </mesh>
      ))}

      {/* Subtle translucent water depth layer filling tray up to y = 0.24 (matches surface port) */}
      <mesh position={[0, 0.156, 0]}>
        <boxGeometry args={[2.74, 0.168, 2.74]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          transparent
          opacity={0.42}
          roughness={0.06}
          ior={1.33}
          clearcoat={0.9}
        />
      </mesh>

      {/* Matte white talcum-powder ring border floating on water surface */}
      <mesh geometry={powderGeo} position={[0, 0.243, 0]} receiveShadow>
        <meshStandardMaterial color="#f8fafc" roughness={0.96} metalness={0} />
      </mesh>

      {/* Falling oleic-acid droplet animated when running oil-film experiment */}
      <mesh ref={dropMeshRef} position={[0, 1.15, 0]} visible={false}>
        <sphereGeometry args={[0.042, 14, 14]} />
        <meshPhysicalMaterial color="#f59e0b" roughness={0.12} clearcoat={1} />
      </mesh>

      {/* Pushed talcum-powder ridge rim & glossy iridescent monolayer oil film (organically spreads outward!) */}
      <group ref={spreadGroupRef}>
        <mesh geometry={ridgeGeo} position={[0, 0.246, 0]}>
          <meshStandardMaterial color="#ffffff" roughness={0.94} metalness={0} />
        </mesh>

        <mesh geometry={filmGeo} position={[0, 0.244, 0]}>
          <meshPhysicalMaterial
            color="#38bdf8"
            transparent
            opacity={0.46}
            roughness={0.04}
            metalness={0.05}
            clearcoat={1}
            clearcoatRoughness={0.03}
            iridescence={0.7}
          />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 6. 透明方格坐标板 (Transparent 1cm Coordinate Grid Plate) — 24 × 24 cm
 *    Pure physical 3D coordinate grid bars in chamfered aluminum frame (zero flat textures)
 *    Port: center (0, 0.04, 0)
 * ============================================================================ */

export const GridPlate3D: React.FC<Apparatus3DRenderProps> = () => {
  // 1cm = 0.10u grid bars across -1.10..+1.10 (22cm usable optical glass aperture)
  const gridIndices = useMemo(() => Array.from({ length: 23 }, (_, idx) => idx - 11), [])

  return (
    <group>
      {/* 4 micro rubber bumper pads underneath frame corners so it rests cleanly on tray rim */}
      <RubberFeet width={2.36} depth={2.36} radius={0.036} height={0.012} inset={0.08} />

      {/* Chamfered brushed-aluminum outer edge frame (2.40 × 2.40u) */}
      <ChamferedBox
        width={2.4}
        height={0.048}
        depth={0.09}
        bevel={0.01}
        position={[0, 0.036, -1.155]}
        color="#d8dee9"
        metalness={0.82}
        roughness={0.28}
      />
      <ChamferedBox
        width={2.4}
        height={0.048}
        depth={0.09}
        bevel={0.01}
        position={[0, 0.036, 1.155]}
        color="#d8dee9"
        metalness={0.82}
        roughness={0.28}
      />
      <ChamferedBox
        width={0.09}
        height={0.048}
        depth={2.22}
        bevel={0.01}
        position={[-1.155, 0.036, 0]}
        color="#d8dee9"
        metalness={0.82}
        roughness={0.28}
      />
      <ChamferedBox
        width={0.09}
        height={0.048}
        depth={2.22}
        bevel={0.01}
        position={[1.155, 0.036, 0]}
        color="#d8dee9"
        metalness={0.82}
        roughness={0.28}
      />

      {/* 4 anodized dark corner gusset brackets with slotted screws */}
      {[
        [-1.155, -1.155],
        [1.155, -1.155],
        [-1.155, 1.155],
        [1.155, 1.155]
      ].map(([cx, cz], i) => (
        <group key={i} position={[cx, 0.038, cz]}>
          <mesh>
            <boxGeometry args={[0.105, 0.052, 0.105]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
          <SlottedScrew position={[0, 0.028, 0]} radius={0.018} />
        </group>
      ))}

      {/* Perimeter 1cm graduation pips engraved along top aluminum frame rails */}
      <GraduatedTicks3D
        length={2.2}
        count={22}
        majorEvery={5}
        midEvery={1}
        tickLength={0.034}
        tickWidth={0.006}
        tickThickness={0.004}
        axis="x"
        spreadAxis="z"
        color="#334155"
        majorColor="#0284c7"
        position={[0, 0.062, -1.175]}
      />
      <GraduatedTicks3D
        length={2.2}
        count={22}
        majorEvery={5}
        midEvery={1}
        tickLength={0.034}
        tickWidth={0.006}
        tickThickness={0.004}
        axis="z"
        spreadAxis="x"
        color="#334155"
        majorColor="#0284c7"
        position={[-1.175, 0.062, 0]}
      />

      {/* Clear optical glass substrate pane (centered at y = 0.036 matching center port) */}
      <mesh position={[0, 0.036, 0]}>
        <boxGeometry args={[2.24, 0.016, 2.24]} />
        <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.22} />
      </mesh>

      {/* Crisp physical 3D fine cyan/blue 1cm coordinate grid bars */}
      {gridIndices.map((idx) => {
        const offset = idx * 0.1
        const isAxis = idx === 0
        const isMajor = idx % 5 === 0
        const barW = isAxis ? 0.009 : isMajor ? 0.0068 : 0.0042
        const barColor = isAxis ? '#0369a1' : isMajor ? '#0284c7' : '#38bdf8'
        return (
          <group key={idx}>
            {/* Bar running along Z */}
            <mesh position={[offset, 0.046, 0]}>
              <boxGeometry args={[barW, 0.004, 2.22]} />
              <meshStandardMaterial color={barColor} roughness={0.35} metalness={0.2} />
            </mesh>
            {/* Bar running along X */}
            <mesh position={[0, 0.046, offset]}>
              <boxGeometry args={[2.22, 0.004, barW]} />
              <meshStandardMaterial color={barColor} roughness={0.35} metalness={0.2} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/* ============================================================================
 * 7. 滴管与油酸瓶 (Dropper & Oleic Acid Solution Bottle) — Ø5.2 × 12.0 cm
 *    Port: tip (0, 1.18, 0)
 * ============================================================================ */

export const OilDropper3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const [bulbHovered, setBulbHovered] = useState(false)
  const [squeezing, setSqueezing] = useState(false)

  const handleSqueezeDrop = () => {
    const store = useLabStore.getState()
    const tray = store.apparatus
      .filter((a) => a.type === 'oil-film-tray')
      .sort(
        (a, b) =>
          Math.hypot(a.x - instance.x, a.y - instance.y) -
          Math.hypot(b.x - instance.x, b.y - instance.y)
      )[0]
    setSqueezing(true)
    window.setTimeout(() => setSqueezing(false), 260)
    if (!tray) {
      store.showToast('请先在实验台上放置「油膜浅水盘」再滴入油酸溶液', 'info')
      return
    }
    const nextDrops = Math.min(5, Number(tray.params.dropCount ?? 1) + 1)
    store.updateApparatusParam(tray.id, 'dropCount', nextDrops, true)
    store.showToast(`已向浅水盘滴入第 ${nextDrops} 滴油酸溶液，油膜扩散面积同步增大`, 'success')
  }
  // Stepped amber borosilicate reagent bottle profile (LatheGeometry)
  const bottleGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.012),
      new THREE.Vector2(0.215, 0.0),
      new THREE.Vector2(0.245, 0.015),
      new THREE.Vector2(0.255, 0.055),
      new THREE.Vector2(0.255, 0.5),
      new THREE.Vector2(0.242, 0.535),
      new THREE.Vector2(0.205, 0.575),
      new THREE.Vector2(0.145, 0.615),
      new THREE.Vector2(0.105, 0.655),
      new THREE.Vector2(0.102, 0.77),
      new THREE.Vector2(0.112, 0.785),
      new THREE.Vector2(0.095, 0.785)
    ]
    const g = new THREE.LatheGeometry(pts, 28)
    g.computeVertexNormals()
    return g
  }, [])

  // Ergonomic pear/teardrop crimson rubber squeeze bulb profile (LatheGeometry)
  const bulbGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.088, 0.0),
      new THREE.Vector2(0.092, 0.018),
      new THREE.Vector2(0.072, 0.032),
      new THREE.Vector2(0.064, 0.055),
      new THREE.Vector2(0.092, 0.105),
      new THREE.Vector2(0.118, 0.165),
      new THREE.Vector2(0.114, 0.215),
      new THREE.Vector2(0.085, 0.258),
      new THREE.Vector2(0.042, 0.282),
      new THREE.Vector2(0.0, 0.29)
    ]
    const g = new THREE.LatheGeometry(pts, 24)
    g.computeVertexNormals()
    return g
  }, [])

  useEffect(() => {
    return () => {
      bottleGeo.dispose()
      bulbGeo.dispose()
    }
  }, [bottleGeo, bulbGeo])

  return (
    <group>
      {/* Internal golden oleic-acid / alcohol solution column + concave meniscus */}
      <mesh position={[0, 0.23, 0]}>
        <cylinderGeometry args={[0.222, 0.222, 0.37, 24]} />
        <meshPhysicalMaterial
          color="#f59e0b"
          transparent
          opacity={0.54}
          roughness={0.08}
          ior={1.36}
          clearcoat={0.85}
        />
      </mesh>
      {/* Glistening concave liquid meniscus ring */}
      <mesh position={[0, 0.418, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.212, 0.012, 8, 24]} />
        <meshPhysicalMaterial color="#fde68a" transparent opacity={0.68} roughness={0.06} />
      </mesh>

      {/* Internal borosilicate glass pipette stem extending deep into the reagent bottle */}
      <group>
        {/* Main capillary pipette barrel */}
        <mesh position={[0, 0.52, 0]}>
          <cylinderGeometry args={[0.026, 0.026, 0.72, 16]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.44} />
        </mesh>
        {/* Tapered drawn glass dropper tip */}
        <mesh position={[0, 0.125, 0]}>
          <cylinderGeometry args={[0.026, 0.009, 0.075, 14]} />
          <meshPhysicalMaterial {...MAT.opticalGlass} opacity={0.48} />
        </mesh>
        {/* Solution drawn up inside lower pipette capillary */}
        <mesh position={[0, 0.285, 0]}>
          <cylinderGeometry args={[0.015, 0.012, 0.35, 12]} />
          <meshStandardMaterial color="#fbbf24" transparent opacity={0.78} roughness={0.12} />
        </mesh>
      </group>

      {/* Stepped translucent amber glass reagent bottle */}
      <mesh geometry={bottleGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#b45309"
          transparent
          opacity={0.54}
          roughness={0.06}
          metalness={0.04}
          ior={1.52}
          clearcoat={1}
          clearcoatRoughness={0.05}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Partial matte-ivory reagent label band (leaves clear front/rear sight window into liquid) */}
      <mesh position={[0, 0.275, 0]} rotation={[0, Math.PI * 0.28, 0]}>
        <cylinderGeometry args={[0.258, 0.258, 0.23, 24, 1, true, 0, Math.PI * 1.44]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.72} side={THREE.DoubleSide} />
      </mesh>
      {/* Amber/crimson chemical stripe bands on label */}
      <mesh position={[0, 0.365, 0]} rotation={[0, Math.PI * 0.28, 0]}>
        <cylinderGeometry args={[0.26, 0.26, 0.026, 24, 1, true, 0, Math.PI * 1.44]} />
        <meshStandardMaterial color="#b45309" roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.185, 0]} rotation={[0, Math.PI * 0.28, 0]}>
        <cylinderGeometry args={[0.26, 0.26, 0.018, 24, 1, true, 0, Math.PI * 1.44]} />
        <meshStandardMaterial color="#dc2626" roughness={0.5} side={THREE.DoubleSide} />
      </mesh>

      {/* Ribbed dark bakelite screw cap (y = 0.72..0.90) */}
      <group position={[0, 0.81, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.118, 0.122, 0.175, 22]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
        {/* 12 crisp vertical knurl gripping ribs around screw cap */}
        {Array.from({ length: 12 }).map((_, k) => {
          const a = (k / 12) * Math.PI * 2
          return (
            <mesh
              key={k}
              position={[Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12]}
              rotation={[0, -a, 0]}
            >
              <boxGeometry args={[0.012, 0.155, 0.012]} />
              <meshStandardMaterial color="#111827" roughness={0.45} />
            </mesh>
          )
        })}
        {/* Stepped upper retaining collar for dropper bulb */}
        <mesh position={[0, 0.095, 0]}>
          <cylinderGeometry args={[0.092, 0.108, 0.026, 20]} />
          <meshStandardMaterial {...MAT.bakelite} />
        </mesh>
      </group>

      {/* Interactive crimson rubber squeeze bulb on top — tap to dispense 1 drop into oil-film-tray! */}
      <mesh
        geometry={bulbGeo}
        position={[0, 0.905, 0]}
        scale={squeezing ? [0.84, 1.06, 0.84] : [1, 1, 1]}
        castShadow
        onPointerOver={(e) => {
          e.stopPropagation()
          setBulbHovered(true)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={(e) => {
          e.stopPropagation()
          setBulbHovered(false)
          document.body.style.cursor = ''
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          handleSqueezeDrop()
        }}
      >
        <meshStandardMaterial
          color={bulbHovered ? '#ef4444' : '#dc2626'}
          emissive={bulbHovered ? '#dc2626' : '#000000'}
          emissiveIntensity={bulbHovered ? 0.35 : 0}
          roughness={0.58}
          metalness={0.04}
        />
      </mesh>
    </group>
  )
}
