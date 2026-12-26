import React, { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Apparatus3DRenderProps } from '@renderer/core/types'
import { useLabStore } from '@renderer/store/useLabStore'
import {
  ChamferedBox,
  GraduatedTicks3D,
  MAT,
  RubberFeet,
  SevenSegmentDisplay3D,
  SlottedScrew,
  usePartDrag
} from '@renderer/apparatus/models/shared/HardwareParts'

/* ============================================================================
 * 1. 精密刻度尺 (Precision Lab Ruler) — True 1:1 Calibrated 1mm / 5mm / 1cm Scale
 *    Active graduated span = exact lengthCm * 0.1 Three.js units (10cm = 1.0u)
 * ============================================================================ */

function createRulerScaleTexture(lengthCm: number, upright = false): THREE.CanvasTexture {
  const width = 2048
  const height = 256
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!

  // Clean high-contrast ivory-silver brushed ruler scale face
  const grad = ctx.createLinearGradient(0, 0, 0, height)
  grad.addColorStop(0, '#f1f5f9')
  grad.addColorStop(0.45, '#fefdf8')
  grad.addColorStop(1, '#f8fafc')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, height)

  // Subtle ridge hairline accent border along bottom (+Z spine side)
  ctx.fillStyle = '#cbd5e1'
  ctx.fillRect(0, height - 6, width, 6)

  const totalMm = Math.round(lengthCm * 10)
  const marginFrac = 0.03
  const drawW = width * (1 - marginFrac * 2)
  const startX = width * marginFrac

  // Draw EVERY 1 mm tick descending from the TOP (-Z / left when upright) measuring knife edge!
  for (let mm = 0; mm <= totalMm; mm++) {
    const x = startX + (mm / totalMm) * drawW
    const isCm = mm % 10 === 0
    const is5Cm = mm % 50 === 0
    const is5Mm = mm % 5 === 0 && !isCm

    const tickH = is5Cm ? 114 : isCm ? 98 : is5Mm ? 70 : 44
    const lineW = is5Cm ? 5.2 : isCm ? 3.8 : is5Mm ? 2.6 : 1.7

    ctx.fillStyle = is5Cm ? '#b91c1c' : '#0f172a'
    ctx.fillRect(x - lineW / 2, 0, lineW, tickH)

    // Crisp centimeter numerals seated cleanly below every 1 cm mark (upright & readable in both flat & vertical modes)
    if (isCm) {
      const cm = mm / 10
      const stepLabel = lengthCm > 45 ? 2 : 1
      if (cm % stepLabel === 0) {
        ctx.fillStyle = is5Cm ? '#b91c1c' : '#0f172a'
        ctx.font = is5Cm ? '700 54px "Consolas", "Segoe UI", sans-serif' : '600 44px "Consolas", "Segoe UI", sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        if (upright) {
          ctx.save()
          ctx.translate(x, 182)
          ctx.rotate(Math.PI / 2)
          ctx.fillText(String(cm), 0, 0)
          ctx.restore()
        } else {
          ctx.fillText(String(cm), x, 180)
        }
      }
    }
  }

  // Unit badge ("cm") neatly placed near 0-1 cm lower margin
  ctx.fillStyle = '#475569'
  ctx.font = '700 30px "Segoe UI", sans-serif'
  if (upright) {
    ctx.save()
    ctx.translate(startX + (drawW / lengthCm) * 0.55, 224)
    ctx.rotate(Math.PI / 2)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('cm', 0, 0)
    ctx.restore()
  } else {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('cm', startX + (drawW / lengthCm) * 0.52, 228)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 16
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

const RulerBeam3D: React.FC<{ lengthCm?: number; upright?: boolean }> = ({
  lengthCm = 30,
  upright = false
}) => {
  const spanLen = Math.max(1.5, Math.min(6.0, lengthCm * 0.1))
  const padEachEnd = spanLen * 0.031
  const bodyLen = spanLen + padEachEnd * 2
  const halfBody = bodyLen / 2

  // Sloped anodized aluminum ruler cross-section: measuring knife bevel on TOP/FAR (-Z), finger-grip spine on NEAR (+Z)
  const rulerGeo = useMemo(() => {
    const shape = new THREE.Shape()
    // After rotateY(+PI/2), z' = -sx, so sx = +0.16 maps to -Z (top measuring lip) and sx = -0.16 maps to +Z (near grip spine)
    shape.moveTo(-0.16, 0)
    shape.lineTo(0.16, 0)
    shape.lineTo(0.16, 0.014)
    shape.lineTo(-0.02, 0.052)
    shape.lineTo(-0.15, 0.052)
    shape.lineTo(-0.16, 0.044)
    shape.closePath()

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: bodyLen,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.004,
      bevelSegments: 2
    })
    g.translate(0, 0, -halfBody)
    g.rotateY(Math.PI / 2)
    g.computeVertexNormals()
    return g
  }, [bodyLen, halfBody])

  const scaleTex = useMemo(() => createRulerScaleTexture(lengthCm, upright), [lengthCm, upright])

  useEffect(() => {
    return () => {
      rulerGeo.dispose()
      scaleTex.dispose()
    }
  }, [rulerGeo, scaleTex])

  // Top (-Z) bevel descends from ridge (y=0.052, z=+0.02) toward measuring knife edge (y=0.014, z=-0.16)
  const slopeAngle = Math.atan2(0.038, 0.18)
  const bevelWidth = Math.hypot(0.18, 0.038)

  return (
    <group>
      {/* Main beveled anodized satin-aluminum body */}
      <mesh geometry={rulerGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#cbd5e1" metalness={0.72} roughness={0.28} />
      </mesh>

      {/* Razor-sharp high-DPI 1mm / 5mm / 1cm & numeral scale plate flush on TOP (-Z) measuring bevel */}
      <mesh
        position={[0, 0.042, -0.072]}
        rotation={[-Math.PI / 2 - slopeAngle, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[bodyLen - 0.01, bevelWidth - 0.006]} />
        <meshStandardMaterial
          map={scaleTex}
          roughness={0.34}
          metalness={0.04}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      {/* Physical 3D raised crimson datum pips every 5 cm along ridge */}
      {Array.from({ length: Math.floor(lengthCm / 5) + 1 }, (_, i) => i * 5).map((cm) => {
        const px = -spanLen / 2 + cm * 0.1
        return (
          <mesh key={cm} position={[px, 0.06, 0.02]}>
            <boxGeometry args={[0.009, 0.004, 0.022]} />
            <meshStandardMaterial color="#b91c1c" roughness={0.4} />
          </mesh>
        )
      })}

      {/* Recessed dark-anodized finger-grip spine channel (+Z near side) */}
      <mesh position={[0, 0.058, 0.092]} receiveShadow>
        <boxGeometry args={[Math.max(1.0, bodyLen - 0.28), 0.006, 0.11]} />
        <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.42} />
      </mesh>
      {/* 3 milled anti-slip aluminum grip ribs along spine */}
      {[-0.028, 0, 0.028].map((rz, idx) => (
        <mesh key={idx} position={[0, 0.062, 0.092 + rz]}>
          <boxGeometry args={[Math.max(0.9, bodyLen - 0.36), 0.004, 0.008]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
      ))}

      {/* Precision brass end datum caps */}
      <mesh position={[-(halfBody + 0.006), 0.026, 0]}>
        <boxGeometry args={[0.012, 0.048, 0.31]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[halfBody + 0.006, 0.026, 0]}>
        <boxGeometry args={[0.012, 0.048, 0.31]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Brass hanging eyelet ferrule at far (+X) spine end */}
      <group position={[halfBody - 0.075, 0.054, 0.092]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.04, 0.01, 10, 20]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>
    </group>
  )
}

export const LabRuler3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const upright = Boolean(instance.params.upright)
  const lengthCm = Math.max(15, Math.min(60, Number(instance.params.lengthCm ?? 30)))

  if (!upright) {
    return <RulerBeam3D lengthCm={lengthCm} upright={false} />
  }

  // Upright vertical-height measuring mode: weighted cast-iron stand grounded at y = 0, scale facing +Z viewer
  return (
    <group>
      <RubberFeet width={0.4} depth={0.42} radius={0.032} height={0.016} inset={0.055} />
      <ChamferedBox
        width={0.4}
        height={0.072}
        depth={0.42}
        bevel={0.014}
        position={[0, 0.052, 0]}
        color="#262f3d"
        metalness={0.55}
        roughness={0.52}
      />
      {/* Machined stainless vertical ruler clamp saddle */}
      <ChamferedBox
        width={0.38}
        height={0.11}
        depth={0.14}
        bevel={0.012}
        position={[0, 0.14, 0]}
        color="#475569"
        metalness={0.78}
        roughness={0.3}
      />
      {/* Knurled brass clamping thumbscrew */}
      <mesh position={[0, 0.14, -0.105]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.036, 0.036, 0.06, 16]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <SlottedScrew position={[-0.13, 0.092, 0.14]} radius={0.018} />
      <SlottedScrew position={[0.13, 0.092, 0.14]} radius={0.018} />

      {/* Ruler mounted vertically: 0->lengthCm upward (+Y), measuring ticks on left (-X) next to spring, upright numerals facing +Z camera! */}
      <group position={[0, (lengthCm * 0.1) / 2 + 0.09, 0]} rotation={[0, Math.PI / 2, Math.PI / 2]}>
        <RulerBeam3D lengthCm={lengthCm} upright />
      </group>
    </group>
  )
}

/* ============================================================================
 * 2. 游标卡尺 (Vernier Caliper) — 10 / 20 / 50 分度, 22 × 7.5 cm
 * ============================================================================ */

export const VernierCaliper3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  onParamChange,
  onCommitHistory,
  onPartDragChange
}) => {
  const mm = Math.min(
    150,
    Math.max(0, Number(instance.params.openingMm ?? instance.params.jawOpenMm ?? 24.6))
  )
  const divisions = Number(instance.params.divisions ?? 20)
  const slideOffset = mm / 100 // 1 Three.js unit = 100mm (10cm)
  const startMmRef = useRef(mm)

  const handleJawDown = usePartDrag({
    onStart: () => {
      startMmRef.current = mm
      onCommitHistory?.()
    },
    onDrag: (dx) => {
      const next = Math.max(0, Math.min(120, Math.round((startMmRef.current + dx * 0.45) * 10) / 10))
      onParamChange?.('openingMm', next, false)
    },
    onPartDragChange
  })

  // Sculpted outside jaw blade (extends toward +Z)
  const outerJawGeo = useMemo(() => {
    const s = new THREE.Shape()
    // X = local X, Y = -Z after rotateX(PI/2); measuring face flush at x = 0
    s.moveTo(0, 0.08)
    s.lineTo(0, 0.62)
    s.lineTo(-0.04, 0.62)
    s.lineTo(-0.15, 0.36)
    s.lineTo(-0.16, 0.08)
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2
    })
    g.rotateX(Math.PI / 2)
    g.translate(0, 0.052, 0)
    g.computeVertexNormals()
    return g
  }, [])

  // Sculpted inside-diameter jaw blade (extends toward -Z)
  const innerJawGeo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0, -0.08)
    s.lineTo(0, -0.36)
    s.lineTo(-0.025, -0.36)
    s.lineTo(-0.115, -0.18)
    s.lineTo(-0.12, -0.08)
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 2
    })
    g.rotateX(Math.PI / 2)
    g.translate(0, 0.049, 0)
    g.computeVertexNormals()
    return g
  }, [])

  useEffect(() => {
    return () => {
      outerJawGeo.dispose()
      innerJawGeo.dispose()
    }
  }, [outerJawGeo, innerJawGeo])

  const vernierTickCount = divisions === 10 ? 10 : divisions === 50 ? 25 : 20

  return (
    <group>
      {/* Main hardened stainless steel beam (22 cm) */}
      <ChamferedBox
        width={2.2}
        height={0.048}
        depth={0.21}
        bevel={0.008}
        position={[0, 0.032, 0]}
        color="#d1d9e2"
        metalness={0.88}
        roughness={0.2}
      />

      {/* Recessed matte satin scale band along main beam */}
      <mesh position={[0.04, 0.057, 0.005]}>
        <boxGeometry args={[1.92, 0.004, 0.145]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.62} roughness={0.34} />
      </mesh>

      {/* Main beam physical 3D graduation ticks (0–150mm) */}
      <group position={[-0.02, 0.06, -0.068]}>
        <GraduatedTicks3D
          length={1.6}
          count={40}
          majorEvery={10}
          midEvery={5}
          tickLength={0.072}
          tickWidth={0.0055}
          tickThickness={0.004}
          axis="x"
          spreadAxis="z"
          color="#0f172a"
          majorColor="#0f172a"
        />
      </group>

      {/* Beam rear end-stop plate & screw */}
      <mesh position={[1.085, 0.032, 0]}>
        <boxGeometry args={[0.024, 0.054, 0.215]} />
        <meshStandardMaterial {...MAT.darkSteel} />
      </mesh>
      <SlottedScrew position={[1.04, 0.058, 0]} radius={0.018} />

      {/* Fixed left jaws (measuring face aligned at x = -0.96, matching jaw-a port) */}
      <group position={[-0.96, 0, 0]}>
        <mesh geometry={outerJawGeo} castShadow receiveShadow>
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        <mesh geometry={innerJawGeo} castShadow receiveShadow>
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        {/* Hardened mirror-ground measuring face insert */}
        <mesh position={[0.003, 0.031, 0.35]}>
          <boxGeometry args={[0.006, 0.042, 0.51]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      </group>

      {/* Sliding vernier carriage assembly translating dynamically by slideOffset (directly draggable!) */}
      <group
        position={[-0.96 + slideOffset, 0, 0]}
        onPointerOver={(e) => {
          e.stopPropagation()
          document.body.style.cursor = 'ew-resize'
        }}
        onPointerOut={(e) => {
          e.stopPropagation()
          document.body.style.cursor = ''
        }}
        onPointerDown={handleJawDown}
      >
        {/* Movable mirrored outside & inside jaws */}
        <group scale={[-1, 1, 1]}>
          <mesh geometry={outerJawGeo} castShadow receiveShadow>
            <meshStandardMaterial color="#bcc7d4" metalness={0.86} roughness={0.22} />
          </mesh>
          <mesh geometry={innerJawGeo} castShadow receiveShadow>
            <meshStandardMaterial color="#bcc7d4" metalness={0.86} roughness={0.22} />
          </mesh>
        </group>

        {/* Carriage bridge framing above & below the main beam */}
        {/* Upper rail (-Z side) */}
        <ChamferedBox
          width={0.56}
          height={0.078}
          depth={0.064}
          bevel={0.007}
          position={[0.28, 0.042, -0.118]}
          color="#64748b"
          metalness={0.78}
          roughness={0.28}
        />
        {/* Lower vernier scale rail (+Z side) */}
        <ChamferedBox
          width={0.56}
          height={0.076}
          depth={0.088}
          bevel={0.007}
          position={[0.28, 0.042, 0.115]}
          color="#78889b"
          metalness={0.8}
          roughness={0.26}
        />
        {/* Right bridge cap */}
        <ChamferedBox
          width={0.12}
          height={0.074}
          depth={0.295}
          bevel={0.007}
          position={[0.51, 0.042, 0]}
          color="#64748b"
          metalness={0.78}
          roughness={0.28}
        />
        {/* Underside gib strap tying carriage around beam */}
        <mesh position={[0.28, 0.006, 0]}>
          <boxGeometry args={[0.52, 0.012, 0.28]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>

        {/* Sloped satin vernier scale plate inside reading window */}
        <mesh position={[0.25, 0.068, 0.07]} rotation={[0.26, 0, 0]}>
          <boxGeometry args={[0.42, 0.012, 0.065]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.68} roughness={0.28} />
        </mesh>
        {/* Physical 3D vernier graduation ticks */}
        <group position={[0.24, 0.076, 0.044]} rotation={[0.26, 0, 0]}>
          <GraduatedTicks3D
            length={0.36}
            count={vernierTickCount}
            majorEvery={5}
            midEvery={0}
            tickLength={0.044}
            tickWidth={0.0045}
            tickThickness={0.0035}
            axis="x"
            spreadAxis="z"
            color="#0f172a"
            majorColor="#dc2626"
          />
        </group>

        {/* Knurled brass thumb roller in front lower boss */}
        <group position={[0.47, 0.036, 0.175]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.046, 0.046, 0.042, 18]} />
            <meshStandardMaterial {...MAT.brass} />
          </mesh>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
            const a = (k * Math.PI) / 4
            return (
              <mesh key={k} position={[Math.cos(a) * 0.046, 0, Math.sin(a) * 0.046]} rotation={[0, -a, 0]}>
                <boxGeometry args={[0.007, 0.038, 0.007]} />
                <meshStandardMaterial {...MAT.brass} />
              </mesh>
            )
          })}
          <mesh>
            <cylinderGeometry args={[0.016, 0.016, 0.056, 12]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
        </group>

        {/* Top locking thumbscrew on -Z saddle */}
        <group position={[0.28, 0.048, -0.175]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.016, 0.016, 0.055, 12]} />
            <meshStandardMaterial {...MAT.steel} />
          </mesh>
          <mesh position={[0, 0.058, 0]} castShadow>
            <cylinderGeometry args={[0.038, 0.038, 0.036, 16]} />
            <meshStandardMaterial {...MAT.chrome} />
          </mesh>
        </group>

        {/* Carriage gib retainer screws */}
        <SlottedScrew position={[0.14, 0.083, -0.118]} radius={0.014} />
        <SlottedScrew position={[0.42, 0.083, -0.118]} radius={0.014} />
      </group>

      {/* Internal extending stainless depth rod protruding from right tail by slideOffset */}
      {slideOffset > 0.008 && (
        <mesh position={[1.1 + slideOffset / 2, 0.022, 0]} castShadow>
          <boxGeometry args={[slideOffset, 0.014, 0.038]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      )}
    </group>
  )
}

/* ============================================================================
 * 3. 螺旋测微器 / 千分尺 (Micrometer Screw Gauge) — 0–25 mm, 0.01 mm 精度
 * ============================================================================ */

export const Micrometer3D: React.FC<Apparatus3DRenderProps> = ({ instance }) => {
  const mm = Math.min(
    25,
    Math.max(0, Number(instance.params.openingMm ?? instance.params.readingMm ?? 0.452))
  )
  const spindleShift = (mm / 25) * 0.25 // 25mm = 0.25u (1:1 real scale)
  const thimbleAngle = (mm / 0.5) * Math.PI * 2 // 0.5mm screw pitch per revolution

  // Sculpted forged enameled C-frame (extruded along Y, centered at y = 0.08)
  const frameGeo = useMemo(() => {
    const s = new THREE.Shape()
    // Shape (x, y_s) maps to world (x, y_world, -y_s) after rotateX(-PI/2)
    // Wait: using rotateX(+PI/2) maps (x, y_s, z_e) -> (x, -z_e, y_s), so y_s = z_world!
    // Outer C contour from anvil boss (-0.54, -0.23) around lower belly (z = +0.25) to barrel boss (+0.04, -0.23)
    s.moveTo(-0.54, -0.23)
    s.lineTo(-0.42, -0.23)
    s.lineTo(-0.42, -0.09)
    // Inner C arch
    s.bezierCurveTo(-0.42, 0.13, -0.09, 0.13, -0.09, -0.09)
    s.lineTo(-0.09, -0.23)
    s.lineTo(0.05, -0.23)
    s.lineTo(0.05, -0.06)
    // Outer forged sweeping curve
    s.bezierCurveTo(0.05, 0.29, -0.56, 0.29, -0.56, -0.06)
    s.closePath()

    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 3,
      curveSegments: 24
    })
    g.rotateX(Math.PI / 2)
    g.translate(0, 0.125, 0)
    g.computeVertexNormals()
    return g
  }, [])

  // Insulated matte-black grip plate inlaid onto the C-frame curve
  const gripPlateGeo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-0.46, 0.0)
    s.bezierCurveTo(-0.45, 0.17, -0.06, 0.17, -0.05, 0.0)
    s.lineTo(0.0, 0.0)
    s.bezierCurveTo(0.0, 0.24, -0.51, 0.24, -0.51, 0.0)
    s.closePath()

    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 20
    })
    g.rotateX(Math.PI / 2)
    g.computeVertexNormals()
    return g
  }, [])

  useEffect(() => {
    return () => {
      frameGeo.dispose()
      gripPlateGeo.dispose()
    }
  }, [frameGeo, gripPlateGeo])

  const axisY = 0.08
  const axisZ = -0.18

  return (
    <group>
      {/* Forged hammertone enameled C-frame */}
      <mesh geometry={frameGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#1e324a" metalness={0.52} roughness={0.42} />
      </mesh>

      {/* Top & bottom insulated thermal grip plates */}
      <mesh geometry={gripPlateGeo} position={[0, 0.146, 0]} castShadow>
        <meshStandardMaterial {...MAT.bakelite} />
      </mesh>
      <mesh geometry={gripPlateGeo} position={[0, 0.028, 0]}>
        <meshStandardMaterial {...MAT.bakelite} />
      </mesh>
      {/* Brass grip plate rivets */}
      <mesh position={[-0.41, 0.149, 0.12]}>
        <cylinderGeometry args={[0.012, 0.012, 0.008, 12]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[-0.1, 0.149, 0.12]}>
        <cylinderGeometry args={[0.012, 0.012, 0.008, 12]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>

      {/* Fixed anvil boss + tungsten-carbide tip (flush at x = -0.325, matching anvil port) */}
      <mesh position={[-0.4, axisY, axisZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.036, 0.04, 0.13, 18]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      <mesh position={[-0.33, axisY, axisZ]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.034, 0.034, 0.014, 18]} />
        <meshStandardMaterial {...MAT.darkSteel} />
      </mesh>

      {/* Moving hardened measuring spindle driven by openingMm */}
      <group position={[spindleShift, 0, 0]}>
        <mesh position={[-0.318, axisY, axisZ]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.034, 0.034, 0.014, 18]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        <mesh position={[-0.13, axisY, axisZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.034, 0.034, 0.36, 18]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      </group>

      {/* Spindle locking collar + eccentric locking lever */}
      <group position={[0.068, axisY, axisZ]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.072, 0.072, 0.042, 20]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0.062, -0.035]} rotation={[0.4, 0, 0]}>
          <boxGeometry args={[0.022, 0.068, 0.018]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
        <mesh position={[0, 0.094, -0.052]}>
          <sphereGeometry args={[0.018, 12, 12]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      </group>

      {/* Fixed graduated satin-chrome sleeve barrel */}
      <group position={[0.24, axisY, axisZ]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.064, 0.064, 0.32, 24]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
        {/* Horizontal datum index line along top of sleeve */}
        <mesh position={[0, 0.065, 0]}>
          <boxGeometry args={[0.28, 0.004, 0.005]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        {/* Upper mm graduation ticks & lower 0.5mm ticks */}
        <group position={[0, 0.065, 0.003]}>
          <GraduatedTicks3D
            length={0.25}
            count={25}
            majorEvery={5}
            midEvery={0}
            tickLength={0.026}
            tickWidth={0.0035}
            tickThickness={0.0035}
            axis="x"
            spreadAxis="z"
            color="#1e293b"
            majorColor="#dc2626"
          />
        </group>
        <group position={[0.005, 0.065, -0.026]}>
          <GraduatedTicks3D
            length={0.24}
            count={24}
            majorEvery={5}
            midEvery={0}
            tickLength={0.022}
            tickWidth={0.0032}
            tickThickness={0.0032}
            axis="x"
            spreadAxis="z"
            color="#334155"
            majorColor="#334155"
          />
        </group>
      </group>

      {/* Rotating knurled thimble & stepped ratchet stop (translates & rotates with pitch) */}
      <group position={[0.37 + spindleShift, axisY, axisZ]} rotation={[thimbleAngle, 0, 0]}>
        {/* Tapered satin-chrome beveled vernier reading cone */}
        <mesh position={[0.036, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.092, 0.067, 0.072, 24]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
        {/* Circumferential 3D thimble graduation ticks around beveled cone */}
        {Array.from({ length: 20 }).map((_, i) => {
          const a = (i / 20) * Math.PI * 2
          const isMajor = i % 5 === 0
          return (
            <mesh
              key={i}
              position={[isMajor ? 0.032 : 0.024, Math.cos(a) * 0.078, Math.sin(a) * 0.078]}
              rotation={[a, 0, 0.34]}
            >
              <boxGeometry args={[isMajor ? 0.044 : 0.028, 0.004, 0.0045]} />
              <meshStandardMaterial color={isMajor ? '#dc2626' : '#0f172a'} />
            </mesh>
          )
        })}

        {/* Main knurled thimble sleeve */}
        <mesh position={[0.19, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.092, 0.092, 0.24, 24]} />
          <meshStandardMaterial color="#475569" metalness={0.78} roughness={0.34} />
        </mesh>
        {/* Knurled grip flutes */}
        {Array.from({ length: 16 }).map((_, k) => {
          const a = (k / 16) * Math.PI * 2
          return (
            <mesh
              key={k}
              position={[0.21, Math.cos(a) * 0.093, Math.sin(a) * 0.093]}
              rotation={[a, 0, 0]}
            >
              <boxGeometry args={[0.18, 0.006, 0.007]} />
              <meshStandardMaterial {...MAT.steel} />
            </mesh>
          )
        })}
        {/* Rear chrome collar transition */}
        <mesh position={[0.32, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.072, 0.092, 0.028, 22]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>

        {/* Stepped friction ratchet stop */}
        <mesh position={[0.375, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.05, 0.054, 0.088, 20]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
          const a = (k * Math.PI) / 4
          return (
            <mesh
              key={k}
              position={[0.382, Math.cos(a) * 0.052, Math.sin(a) * 0.052]}
              rotation={[a, 0, 0]}
            >
              <boxGeometry args={[0.068, 0.005, 0.006]} />
              <meshStandardMaterial {...MAT.steel} />
            </mesh>
          )
        })}
        {/* Rounded chrome end tip */}
        <mesh position={[0.422, 0, 0]} scale={[0.5, 1, 1]}>
          <sphereGeometry args={[0.048, 16, 16]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 4. 电子秒表 (Digital Stopwatch) — 7.2 × 8.6 cm, Live 7-Segment Synced Clock
 * ============================================================================ */

export const Stopwatch3D: React.FC<Apparatus3DRenderProps> = ({
  instance,
  darkRoom,
  onParamChange
}) => {
  const simTime = useLabStore((s) => s.simTime)
  const toggleSimRunning = useLabStore((s) => s.toggleSimRunning)
  const offset = Number(instance.params.offsetSec ?? 0)
  const elapsed =
    instance.params.elapsedSec !== undefined
      ? Math.max(0, Number(instance.params.elapsedSec))
      : Math.max(0, simTime - offset)

  // Ergonomic chamfered handheld sports-lab timer shell
  const bodyGeo = useMemo(() => {
    const s = new THREE.Shape()
    const w = 0.34
    const h = 0.41
    const r = 0.13
    s.moveTo(-w + r, -h)
    s.lineTo(w - r, -h)
    s.quadraticCurveTo(w, -h, w, -h + r)
    s.lineTo(w, h - r)
    s.quadraticCurveTo(w, h, w - r, h)
    s.lineTo(-w + r, h)
    s.quadraticCurveTo(-w, h, -w, h - r)
    s.lineTo(-w, -h + r)
    s.quadraticCurveTo(-w, -h, -w + r, -h)

    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.125,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 3,
      curveSegments: 10
    })
    g.rotateX(Math.PI / 2)
    g.translate(0, 0.155, 0)
    g.computeVertexNormals()
    return g
  }, [])

  useEffect(() => () => bodyGeo.dispose(), [bodyGeo])

  const formatted = elapsed < 100 ? elapsed.toFixed(2).padStart(5, '0') : elapsed.toFixed(1)

  return (
    <group>
      {/* Low anti-slip elastomer base pads */}
      <RubberFeet width={0.6} depth={0.72} radius={0.032} height={0.012} inset={0.1} />

      {/* Chamfered main timer chassis */}
      <mesh geometry={bodyGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#1e293b" metalness={0.28} roughness={0.36} />
      </mesh>

      {/* Left & right contoured elastomer grip bumpers */}
      {[-0.365, 0.365].map((gx, i) => (
        <mesh key={i} position={[gx, 0.095, 0.04]} castShadow>
          <boxGeometry args={[0.032, 0.1, 0.48]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
      ))}

      {/* Metallic faceplate trim surround */}
      <ChamferedBox
        width={0.6}
        height={0.018}
        depth={0.68}
        bevel={0.008}
        position={[0, 0.175, 0.01]}
        color="#334155"
        metalness={0.52}
        roughness={0.32}
      />

      {/* Recessed bezel with live pure-3D SevenSegmentDisplay3D */}
      <SevenSegmentDisplay3D
        value={formatted}
        position={[0, 0.188, -0.07]}
        rotation={[-Math.PI / 2, 0, 0]}
        bezelWidth={0.51}
        bezelHeight={0.21}
        color={darkRoom ? '#34d399' : '#0f172a'}
        bgColor={darkRoom ? '#051e16' : '#c9ddc5'}
        emissive={darkRoom}
      />

      {/* Secondary lower tactile MODE/SPLIT button + acoustic buzzer vents */}
      <mesh position={[0, 0.192, 0.155]} castShadow>
        <boxGeometry args={[0.2, 0.022, 0.068]} />
        <meshStandardMaterial {...MAT.brushedAlum} />
      </mesh>
      {[-0.06, 0, 0.06].map((vx, i) => (
        <mesh key={i} position={[vx, 0.186, 0.255]}>
          <boxGeometry args={[0.036, 0.006, 0.014]} />
          <meshStandardMaterial color="#0f172a" roughness={0.85} />
        </mesh>
      ))}

      {/* Corner faceplate screws */}
      <SlottedScrew position={[-0.25, 0.186, 0.29]} radius={0.015} />
      <SlottedScrew position={[0.25, 0.186, 0.29]} radius={0.015} />

      {/* Left START/STOP chrome crown button — tap directly to start/pause lab timer */}
      <group
        position={[-0.225, 0.105, -0.405]}
        rotation={[-Math.PI / 2, 0, 0.42]}
        onPointerOver={(e) => {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={(e) => {
          e.stopPropagation()
          document.body.style.cursor = ''
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          toggleSimRunning()
        }}
      >
        <mesh position={[0, 0.015, 0]}>
          <cylinderGeometry args={[0.058, 0.064, 0.036, 16]} />
          <meshStandardMaterial color="#10b981" metalness={0.45} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.052, 0]} castShadow>
          <cylinderGeometry args={[0.036, 0.038, 0.044, 16]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0.082, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.048, 0.024, 18]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <sphereGeometry args={[0.13, 10, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>

      {/* Right LAP/RESET chrome crown button — tap directly to zero stopwatch offset */}
      <group
        position={[0.225, 0.105, -0.405]}
        rotation={[-Math.PI / 2, 0, -0.42]}
        onPointerOver={(e) => {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={(e) => {
          e.stopPropagation()
          document.body.style.cursor = ''
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          onParamChange?.('offsetSec', Number(simTime.toFixed(2)), true)
        }}
      >
        <mesh position={[0, 0.015, 0]}>
          <cylinderGeometry args={[0.058, 0.064, 0.036, 16]} />
          <meshStandardMaterial color="#ef4444" metalness={0.45} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.052, 0]} castShadow>
          <cylinderGeometry args={[0.036, 0.038, 0.044, 16]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0.082, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.048, 0.024, 18]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <sphereGeometry args={[0.13, 10, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>

      {/* Top center metallic crown stem & stainless lanyard loop */}
      <group position={[0, 0.095, -0.43]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.042, 0.048, 0.056, 16]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0, -0.058]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.052, 0.011, 10, 22]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
 * 5. 电子天平 (Digital Electronic Balance) — 16 × 18 × 4.4 cm
 * ============================================================================ */

export const DigitalScale3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const mountedMass = Number(simOutput?.measuredMassG ?? 0)
  const rawMass = mountedMass + Number(instance.params.sampleMassG ?? instance.params.massGrams ?? 0)
  const tare = Number(instance.params.tareG ?? 0)
  const massG = Math.max(0, rawMass - tare)
  const displayStr = massG >= 1000 ? massG.toFixed(1) : massG.toFixed(2)

  // Slanted ergonomic front console apron wedge
  const consoleGeo = useMemo(() => {
    const s = new THREE.Shape()
    // Cross-section in (z, y) rotated along X
    s.moveTo(0, 0)
    s.lineTo(0.32, 0)
    s.lineTo(0.32, 0.09)
    s.lineTo(0, 0.25)
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.54,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2
    })
    g.translate(0, 0, -0.77)
    g.rotateY(-Math.PI / 2)
    g.computeVertexNormals()
    return g
  }, [])

  useEffect(() => () => consoleGeo.dispose(), [consoleGeo])

  return (
    <group>
      {/* 4 rubber leveling feet with brass leveling locknuts */}
      <RubberFeet width={1.54} depth={1.74} radius={0.064} height={0.042} inset={0.14} />
      {[
        [-0.63, -0.73],
        [0.63, -0.73],
        [-0.63, 0.73],
        [0.63, 0.73]
      ].map(([fx, fz], i) => (
        <mesh key={i} position={[fx, 0.048, fz]}>
          <cylinderGeometry args={[0.046, 0.046, 0.014, 6]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      ))}

      {/* Lower dark ABS chassis sub-skirt */}
      <ChamferedBox
        width={1.56}
        height={0.06}
        depth={1.74}
        bevel={0.014}
        position={[0, 0.072, -0.01]}
        color="#334155"
        metalness={0.22}
        roughness={0.44}
      />

      {/* Main chamfered white laboratory ABS enclosure */}
      <ChamferedBox
        width={1.6}
        height={0.25}
        depth={1.48}
        bevel={0.026}
        position={[0, 0.215, -0.14]}
        color="#eef2f7"
        metalness={0.12}
        roughness={0.28}
      />

      {/* Slanted front display console apron */}
      <mesh geometry={consoleGeo} position={[0, 0.095, 0.56]} castShadow receiveShadow>
        <meshStandardMaterial {...MAT.enamelWhite} />
      </mesh>

      {/* Recessed front lower inspection slit revealing internal stainless load-cell beam */}
      <group position={[0, 0.138, 0.885]}>
        {/* Dark metallic inspection bezel */}
        <mesh position={[0, 0, -0.015]}>
          <boxGeometry args={[0.76, 0.088, 0.024]} />
          <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.35} />
        </mesh>
        {/* Dark internal cavity recess */}
        <mesh position={[0, 0, -0.07]}>
          <boxGeometry args={[0.7, 0.07, 0.11]} />
          <meshStandardMaterial color="#090d14" roughness={0.85} />
        </mesh>
        {/* Internal machined stainless parallel-beam load cell */}
        <mesh position={[0, 0, -0.055]}>
          <boxGeometry args={[0.58, 0.048, 0.05]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        {/* Twin binocular flexure holes */}
        <mesh position={[-0.085, 0, -0.028]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.017, 0.017, 0.012, 14]} />
          <meshStandardMaterial color="#0b1120" roughness={0.9} />
        </mesh>
        <mesh position={[0.085, 0, -0.028]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.017, 0.017, 0.012, 14]} />
          <meshStandardMaterial color="#0b1120" roughness={0.9} />
        </mesh>
        {/* Copper strain-gauge foil bridge & signal leads */}
        <mesh position={[0, 0.025, -0.045]}>
          <boxGeometry args={[0.16, 0.005, 0.032]} />
          <meshStandardMaterial {...MAT.copper} />
        </mesh>
        <mesh position={[0.2, 0.01, -0.035]}>
          <boxGeometry args={[0.14, 0.008, 0.008]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
        <mesh position={[0.2, -0.01, -0.035]}>
          <boxGeometry args={[0.14, 0.008, 0.008]} />
          <meshStandardMaterial color="#22c55e" />
        </mesh>
        {/* Clear acrylic inspection window lens */}
        <mesh position={[0, 0, 0.002]}>
          <planeGeometry args={[0.71, 0.072]} />
          <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.28} />
        </mesh>
      </group>

      {/* Recessed top pan well & machined stainless pedestal spider */}
      <group position={[0, 0.34, -0.14]}>
        <mesh position={[0, 0.005, 0]}>
          <cylinderGeometry args={[0.54, 0.56, 0.014, 32]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.4} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.014, 0]}>
          <cylinderGeometry args={[0.22, 0.24, 0.02, 24]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        {/* Central load pedestal stem */}
        <mesh position={[0, 0.044, 0]} castShadow>
          <cylinderGeometry args={[0.11, 0.13, 0.056, 20]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        {/* Brushed stainless weighing pan (top surface flush at y = 0.44 matching pan port) */}
        <mesh position={[0, 0.075, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.62, 0.6, 0.05, 36]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
        {/* Rolled perimeter rim ring */}
        <mesh position={[0, 0.098, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.608, 0.014, 10, 40]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        {/* Subtle lathe-turned center reference ring */}
        <mesh position={[0, 0.101, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.36, 0.004, 6, 36]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
      </group>

      {/* Front-left optical bullseye spirit level indicator */}
      <group position={[-0.64, 0.343, 0.48]}>
        <mesh>
          <cylinderGeometry args={[0.048, 0.052, 0.016, 18]} />
          <meshStandardMaterial {...MAT.darkSteel} />
        </mesh>
        <mesh position={[0, 0.008, 0]}>
          <cylinderGeometry args={[0.038, 0.038, 0.006, 16]} />
          <meshStandardMaterial color="#86efac" emissive="#22c55e" emissiveIntensity={0.25} />
        </mesh>
        <mesh position={[0.004, 0.012, -0.004]}>
          <sphereGeometry args={[0.012, 10, 10]} />
          <meshStandardMaterial color="#ecfdf5" roughness={0.1} />
        </mesh>
      </group>

      {/* Tilted front pure-3D SevenSegmentDisplay3D readout flush on console slope */}
      <SevenSegmentDisplay3D
        value={displayStr}
        position={[-0.14, 0.278, 0.727]}
        rotation={[-1.107, 0, 0]}
        bezelWidth={0.78}
        bezelHeight={0.2}
        color="#38bdf8"
        bgColor="#060c18"
        emissive
      />

      {/* Tactile membrane/switch console keys flush on right of tilted fascia */}
      {[
        { x: 0.38, y: 0.305, z: 0.665, color: '#ef4444' }, // ON/OFF
        { x: 0.56, y: 0.305, z: 0.665, color: '#2563eb' }, // TARE
        { x: 0.38, y: 0.25, z: 0.775, color: '#475569' }, // UNIT
        { x: 0.56, y: 0.25, z: 0.775, color: '#f59e0b' } // CAL
      ].map((btn, i) => (
        <mesh key={i} position={[btn.x, btn.y, btn.z]} rotation={[0.464, 0, 0]} castShadow>
          <boxGeometry args={[0.13, 0.022, 0.068]} />
          <meshStandardMaterial color={btn.color} roughness={0.35} metalness={0.14} />
        </mesh>
      ))}
    </group>
  )
}

/* ============================================================================
 * 6. 数字力传感器 (Digital Force Sensor) — DIS S-Beam Load Cell + 3D Hanging Ports
 *    Ports: hook-top (0, 1.02, 0), hook-bottom (0, 0.04, 0), data-out (+0.24, 0.56, 0)
 * ============================================================================ */

export const ForceSensor3D: React.FC<Apparatus3DRenderProps> = ({ instance, simOutput }) => {
  const f = Number(simOutput?.tensionN ?? 0)
  const maxRange = Math.max(1, Number(instance.params.maxRangeN ?? 20))
  const overload = Math.abs(f) > maxRange
  const absF = Math.abs(f)
  const displayStr = absF < 10 ? f.toFixed(3) : f.toFixed(2)
  const elasticDeflect = Math.min(0.015, (Math.max(0, f) / maxRange) * 0.012)

  // Internal machined aluminum S-beam strain-gauge load cell geometry
  const sBeamGeo = useMemo(() => {
    const s = new THREE.Shape()
    // Authentic S-profile load cell centered at (0, 0), width 0.22, height 0.24
    s.moveTo(-0.1, -0.12)
    s.lineTo(0.1, -0.12)
    s.lineTo(0.1, 0.03)
    s.lineTo(-0.04, 0.03)
    s.lineTo(-0.04, 0.065)
    s.lineTo(0.1, 0.065)
    s.lineTo(0.1, 0.12)
    s.lineTo(-0.1, 0.12)
    s.lineTo(-0.1, -0.03)
    s.lineTo(0.04, -0.03)
    s.lineTo(0.04, -0.065)
    s.lineTo(-0.1, -0.065)
    s.closePath()

    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2
    })
    g.translate(0, 0, -0.045)
    g.computeVertexNormals()
    return g
  }, [])

  // Curved stainless steel S-hook at bottom (cradle aligns with hook-bottom port at y = 0.04)
  const sHookGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.18, 0),
      new THREE.Vector3(0, 0.135, 0),
      new THREE.Vector3(0.042, 0.105, 0),
      new THREE.Vector3(0.048, 0.055, 0),
      new THREE.Vector3(0.01, 0.022, 0),
      new THREE.Vector3(-0.044, 0.042, 0),
      new THREE.Vector3(-0.048, 0.088, 0)
    ])
    return new THREE.TubeGeometry(curve, 28, 0.014, 10, false)
  }, [])

  // Internal braided copper lead wire from S-beam flexure up to amplifier PCB
  const leadWireGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.03, 0.39, 0.048),
      new THREE.Vector3(0.11, 0.43, 0.055),
      new THREE.Vector3(0.12, 0.54, 0.01),
      new THREE.Vector3(0.06, 0.62, -0.035)
    ])
    return new THREE.TubeGeometry(curve, 18, 0.006, 8, false)
  }, [])

  useEffect(() => {
    return () => {
      sBeamGeo.dispose()
      sHookGeo.dispose()
      leadWireGeo.dispose()
    }
  }, [sBeamGeo, sHookGeo, leadWireGeo])

  return (
    <group>
      {/* Top stainless suspension ring centered near y = 1.00 (matches hook-top port offsetZ = 102) */}
      <group position={[0, 0.905, 0]}>
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.046, 0.052, 0.04, 16]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
        <mesh position={[0, 0.055, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.04, 12]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0.105, 0]} castShadow>
          <torusGeometry args={[0.052, 0.014, 10, 22]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      </group>

      {/* Top anodized aluminum DIS endcap */}
      <ChamferedBox
        width={0.46}
        height={0.075}
        depth={0.28}
        bevel={0.016}
        position={[0, 0.87, 0]}
        color="#1e293b"
        metalness={0.58}
        roughness={0.32}
      />

      {/* Bottom anodized aluminum DIS endcap */}
      <ChamferedBox
        width={0.46}
        height={0.07}
        depth={0.28}
        bevel={0.016}
        position={[0, 0.225, 0]}
        color="#1e293b"
        metalness={0.58}
        roughness={0.32}
      />

      {/* Upper solid display & electronics shroud (y = 0.53..0.84) */}
      <ChamferedBox
        width={0.45}
        height={0.31}
        depth={0.27}
        bevel={0.014}
        position={[0, 0.685, 0]}
        color="#243044"
        metalness={0.45}
        roughness={0.35}
      />

      {/* 4 anodized vertical corner rails framing the lower transparent load-cell bay */}
      {[
        [-0.205, -0.115],
        [0.205, -0.115],
        [-0.205, 0.115],
        [0.205, 0.115]
      ].map(([rx, rz], i) => (
        <mesh key={i} position={[rx, 0.4, rz]} castShadow>
          <boxGeometry args={[0.044, 0.31, 0.044]} />
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
      ))}
      {/* Rear anodized backplate */}
      <mesh position={[0, 0.4, -0.125]} castShadow>
        <boxGeometry args={[0.42, 0.31, 0.022]} />
        <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.38} />
      </mesh>

      {/* Internal green signal-conditioning amplifier PCB visible in upper bay edge */}
      <mesh position={[0, 0.56, -0.055]}>
        <boxGeometry args={[0.32, 0.18, 0.016]} />
        <meshStandardMaterial {...MAT.pcb} />
      </mesh>

      {/* Internal machined aluminum S-beam strain-gauge load cell + copper leads */}
      <group position={[0, 0.4, 0]}>
        {/* Upper anchor bolt into housing crossbeam */}
        <mesh position={[0, 0.132, 0]}>
          <cylinderGeometry args={[0.028, 0.028, 0.032, 6]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
        {/* S-beam aluminum flexure block */}
        <mesh geometry={sBeamGeo} castShadow>
          <meshStandardMaterial {...MAT.brushedAlum} />
        </mesh>
        {/* Orange Kapton foil strain-gauge patches glued to central flexure waist */}
        <mesh position={[0, 0.002, 0.051]}>
          <boxGeometry args={[0.072, 0.034, 0.006]} />
          <meshStandardMaterial color="#d97706" metalness={0.35} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.002, -0.051]}>
          <boxGeometry args={[0.072, 0.034, 0.006]} />
          <meshStandardMaterial color="#d97706" metalness={0.35} roughness={0.3} />
        </mesh>
        {/* Lower load-transfer stud */}
        <mesh position={[0, -0.138, 0]}>
          <cylinderGeometry args={[0.024, 0.024, 0.038, 12]} />
          <meshStandardMaterial {...MAT.steel} />
        </mesh>
      </group>
      {/* Internal copper signal lead wire */}
      <mesh geometry={leadWireGeo}>
        <meshStandardMaterial {...MAT.copper} />
      </mesh>

      {/* Clear acrylic side & front inspection windows revealing the internal S-beam */}
      <mesh position={[-0.222, 0.4, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.2, 0.27]} />
        <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.26} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.222, 0.4, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.2, 0.27]} />
        <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.26} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.4, 0.13]}>
        <planeGeometry args={[0.37, 0.27]} />
        <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.22} />
      </mesh>

      {/* Live front pure-3D SevenSegmentDisplay3D force readout */}
      <SevenSegmentDisplay3D
        value={displayStr}
        position={[0, 0.715, 0.14]}
        bezelWidth={0.36}
        bezelHeight={0.145}
        color={overload ? '#ef4444' : '#38bdf8'}
        bgColor="#060c18"
        emissive
      />

      {/* Front zero/tare button + status indicator LED */}
      <mesh position={[-0.085, 0.585, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.028, 0.03, 0.018, 16]} />
        <meshStandardMaterial color="#2563eb" roughness={0.35} />
      </mesh>
      <mesh position={[0.1, 0.585, 0.14]}>
        <sphereGeometry args={[0.018, 12, 12]} />
        <meshStandardMaterial
          color={overload ? '#ef4444' : '#22c55e'}
          emissive={overload ? '#ef4444' : '#22c55e'}
          emissiveIntensity={1.8}
        />
      </mesh>

      {/* Corner housing screws */}
      <SlottedScrew position={[-0.185, 0.87, 0.142]} rotation={[Math.PI / 2, 0, 0]} radius={0.015} />
      <SlottedScrew position={[0.185, 0.87, 0.142]} rotation={[Math.PI / 2, 0, 0]} radius={0.015} />
      <SlottedScrew position={[-0.185, 0.225, 0.142]} rotation={[Math.PI / 2, 0, 0]} radius={0.015} />
      <SlottedScrew position={[0.185, 0.225, 0.142]} rotation={[Math.PI / 2, 0, 0]} radius={0.015} />

      {/* Right-side DIS data-out connector port aligned at (+0.24, 0.56, 0) */}
      <group position={[0.232, 0.56, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <mesh>
          <cylinderGeometry args={[0.038, 0.042, 0.03, 14]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0.016, 0]}>
          <cylinderGeometry args={[0.022, 0.022, 0.008, 12]} />
          <meshStandardMaterial color="#0f172a" roughness={0.9} />
        </mesh>
      </group>

      {/* Bottom brass bushing + stainless S-hook (cradle at y ≈ 0.04 matching hook-bottom port) */}
      <mesh position={[0, 0.182, 0]}>
        <cylinderGeometry args={[0.034, 0.04, 0.026, 16]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <group position={[0, -elasticDeflect, 0]}>
        <mesh geometry={sHookGeo} castShadow>
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      </group>
    </group>
  )
}
