import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { getMeterDialTexture, getMeterTerminalDeckTexture } from './labTextures'

/**
 * Shared pointer-drag hook for direct 3D sub-part manipulation (knobs, rheostat wiper,
 * syringe plunger, caliper jaw, pendulum bob, polarizer ring).
 * Works uniformly for mouse, stylus, and touchscreen finger while cleanly locking OrbitControls.
 */
export function usePartDrag(opts: {
  onStart?: () => void
  onDrag?: (dxPx: number, dyPx: number, e: PointerEvent) => void
  onTap?: () => void
  onEnd?: (moved: boolean) => void
  onPartDragChange?: (dragging: boolean) => void
}) {
  const optsRef = useRef(opts)
  optsRef.current = opts
  const cleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => () => cleanupRef.current?.(), [])

  return useCallback((e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.stopPropagation()
    const startX = e.nativeEvent.clientX
    const startY = e.nativeEvent.clientY
    const threshold = e.nativeEvent.pointerType === 'touch' ? 7 : 4
    let moved = false

    optsRef.current.onPartDragChange?.(true)
    document.body.style.cursor = 'grabbing'

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!moved) {
        if (Math.hypot(dx, dy) < threshold) return
        moved = true
        optsRef.current.onStart?.()
      }
      optsRef.current.onDrag?.(dx, dy, ev)
    }

    const finish = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      cleanupRef.current = null
      document.body.style.cursor = ''
      optsRef.current.onPartDragChange?.(false)
      if (!moved) {
        optsRef.current.onTap?.()
      }
      optsRef.current.onEnd?.(moved)
    }

    cleanupRef.current = finish
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }, [])
}

/**
 * Shared studio-grade PBR material presets for procedural 3D lab instruments.
 * All geometries built in this module are 100% pure 3D primitives (zero CanvasTexture stickers).
 */
export const MAT = {
  steel: { color: '#cbd5e1', metalness: 0.9, roughness: 0.22 },
  chrome: { color: '#f1f5f9', metalness: 0.96, roughness: 0.08 },
  brushedAlum: { color: '#d8dee9', metalness: 0.82, roughness: 0.28 },
  darkSteel: { color: '#334155', metalness: 0.8, roughness: 0.34 },
  castIron: { color: '#262f3d', metalness: 0.55, roughness: 0.6 },
  brass: { color: '#d4a23a', metalness: 0.88, roughness: 0.22 },
  copper: { color: '#c87137', metalness: 0.9, roughness: 0.24 },
  copperEnamel: { color: '#b4531c', metalness: 0.82, roughness: 0.2 },
  siliconSteel: { color: '#475569', metalness: 0.78, roughness: 0.4 },
  gold: { color: '#eab308', metalness: 0.94, roughness: 0.16 },
  bakelite: { color: '#1b2028', metalness: 0.12, roughness: 0.32 },
  chassisSlate: { color: '#243044', metalness: 0.38, roughness: 0.38 },
  enamelWhite: { color: '#eef2f7', metalness: 0.14, roughness: 0.3 },
  ceramic: { color: '#f4f1ea', metalness: 0.03, roughness: 0.2 },
  rubber: { color: '#14181f', metalness: 0.02, roughness: 0.88 },
  pcb: { color: '#14532d', metalness: 0.18, roughness: 0.34 },
  wood: { color: '#b58351', metalness: 0.04, roughness: 0.62 },
  redBakelite: { color: '#b91c1c', metalness: 0.08, roughness: 0.32 },
  blueBakelite: { color: '#1d4ed8', metalness: 0.08, roughness: 0.32 },
  opticalGlass: {
    color: '#dbeafe',
    transparent: true,
    opacity: 0.36,
    roughness: 0.04,
    metalness: 0.04,
    ior: 1.52,
    clearcoat: 1,
    clearcoatRoughness: 0.04
  },
  clearAcrylic: {
    color: '#f8fafc',
    transparent: true,
    opacity: 0.24,
    roughness: 0.06,
    metalness: 0.03,
    ior: 1.49,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06
  },
  smokedGlass: {
    color: '#0f172a',
    transparent: true,
    opacity: 0.56,
    roughness: 0.08,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08
  }
} as const

/**
 * Chamfered beveled 3D enclosure box built via memoized ExtrudeGeometry.
 * Centered at [0, 0, 0] with exact outer dimensions (width x height x depth).
 */
export const ChamferedBox: React.FC<{
  width: number
  height: number
  depth: number
  bevel?: number
  position?: [number, number, number]
  rotation?: [number, number, number]
  color?: string
  metalness?: number
  roughness?: number
  castShadow?: boolean
  receiveShadow?: boolean
}> = ({
  width,
  height,
  depth,
  bevel = 0.022,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  color = '#243044',
  metalness = 0.35,
  roughness = 0.38,
  castShadow = true,
  receiveShadow = true
}) => {
  const b = Math.min(bevel, width * 0.18, height * 0.18, depth * 0.18)
  const geo = useMemo(() => {
    const hw = Math.max(0.01, width / 2 - b)
    const hd = Math.max(0.01, depth / 2 - b)
    const r = Math.min(b * 1.1, hw * 0.5, hd * 0.5)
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

    const extrudeDepth = Math.max(0.01, height - b * 2)
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 2,
      curveSegments: 6
    })
    g.rotateX(Math.PI / 2)
    g.center()
    g.computeVertexNormals()
    return g
  }, [width, height, depth, b])

  useEffect(() => () => geo.dispose(), [geo])

  return (
    <mesh
      geometry={geo}
      position={position}
      rotation={rotation}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} />
    </mesh>
  )
}

/** 4 rubber chassis feet placed flush at y = 0 */
export const RubberFeet: React.FC<{
  width: number
  depth: number
  radius?: number
  height?: number
  inset?: number
}> = ({ width, depth, radius = 0.055, height = 0.035, inset = 0.1 }) => {
  const x = Math.max(0.05, width / 2 - inset)
  const z = Math.max(0.05, depth / 2 - inset)
  const coords: [number, number][] = [
    [-x, -z],
    [x, -z],
    [-x, z],
    [x, z]
  ]
  return (
    <group>
      {coords.map(([fx, fz], i) => (
        <mesh key={i} position={[fx, height / 2, fz]} castShadow receiveShadow>
          <cylinderGeometry args={[radius * 0.88, radius, height, 14]} />
          <meshStandardMaterial {...MAT.rubber} />
        </mesh>
      ))}
    </group>
  )
}

/** Precision slotted stainless chassis screw */
export const SlottedScrew: React.FC<{
  position: [number, number, number]
  rotation?: [number, number, number]
  radius?: number
  color?: string
}> = ({ position, rotation = [0, 0, 0], radius = 0.022, color = '#cbd5e1' }) => (
  <group position={position} rotation={rotation}>
    <mesh>
      <cylinderGeometry args={[radius, radius, radius * 0.5, 12]} />
      <meshStandardMaterial color={color} metalness={0.88} roughness={0.22} />
    </mesh>
    <mesh position={[0, radius * 0.26, 0]}>
      <boxGeometry args={[radius * 1.45, radius * 0.14, radius * 0.24]} />
      <meshStandardMaterial color="#1e293b" roughness={0.6} />
    </mesh>
  </group>
)

/**
 * Authentic fluted Chinese physics lab binding post (接线柱):
 * beveled insulating collar, machined brass hex locknut, threaded brass stud,
 * 8-flute molded vermilion/charcoal thumbnut cap & deeply recessed brass banana socket.
 */
export const KnurledBindingPost: React.FC<{
  position?: [number, number, number]
  rotation?: [number, number, number]
  color?: string
  scale?: number
}> = ({ position = [0, 0, 0], rotation = [0, 0, 0], color = '#dc2626', scale = 1 }) => {
  // Harmonize standard red/black terminals to authentic studio vermilion-orange / satin charcoal
  const capColor =
    color === '#dc2626' || color === '#ef4444'
      ? '#e0501f'
      : color === '#111827' || color === '#1e293b'
        ? '#242830'
        : color
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Insulated seating flange + satin washer */}
      <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.072, 0.078, 0.03, 20]} />
        <meshStandardMaterial color={capColor} roughness={0.3} metalness={0.06} />
      </mesh>
      {/* Machined brass hex locknut & contact washer */}
      <mesh position={[0, 0.039, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 0.018, 6]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      {/* Threaded brass center stud */}
      <mesh position={[0, 0.084, 0]} castShadow>
        <cylinderGeometry args={[0.033, 0.033, 0.082, 16]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      {[0.058, 0.076, 0.094].map((ty, i) => (
        <mesh key={i} position={[0, ty, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.034, 0.004, 6, 16]} />
          <meshStandardMaterial {...MAT.brass} />
        </mesh>
      ))}
      {/* Molded fluted thumbnut cap with beveled crown */}
      <mesh position={[0, 0.145, 0]} castShadow>
        <cylinderGeometry args={[0.064, 0.066, 0.082, 20]} />
        <meshStandardMaterial color={capColor} roughness={0.28} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.189, 0]}>
        <cylinderGeometry args={[0.054, 0.064, 0.012, 20]} />
        <meshStandardMaterial color={capColor} roughness={0.26} metalness={0.05} />
      </mesh>
      {/* 8 molded vertical finger-grip flutes */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const a = (k * Math.PI) / 4
        return (
          <mesh key={k} position={[Math.cos(a) * 0.064, 0.145, Math.sin(a) * 0.064]} rotation={[0, -a, 0]}>
            <cylinderGeometry args={[0.009, 0.009, 0.074, 8]} />
            <meshStandardMaterial color={capColor} roughness={0.34} metalness={0.05} />
          </mesh>
        )
      })}
      {/* Deeply recessed bright brass banana-jack collar & dark socket bore */}
      <mesh position={[0, 0.194, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.01, 18]} />
        <meshStandardMaterial {...MAT.brass} />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 0.006, 14]} />
        <meshStandardMaterial color="#090c12" roughness={0.95} />
      </mesh>
    </group>
  )
}

/**
 * Parametric helical wire/spring coil using memoized & auto-disposed TubeGeometry.
 * Centered at origin along the chosen axis.
 */
export const HelicalCoil3D: React.FC<{
  turns: number
  radius: number
  length: number
  wireRadius: number
  axis?: 'y' | 'x' | 'z'
  position?: [number, number, number]
  rotation?: [number, number, number]
  color?: string
  metalness?: number
  roughness?: number
  emissive?: string
  emissiveIntensity?: number
  tubularSegments?: number
  radialSegments?: number
}> = ({
  turns,
  radius,
  length,
  wireRadius,
  axis = 'y',
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  color = '#c87137',
  metalness = 0.88,
  roughness = 0.24,
  emissive = '#000000',
  emissiveIntensity = 0,
  tubularSegments,
  radialSegments = 7
}) => {
  const segs = tubularSegments ?? Math.min(260, Math.max(48, Math.round(turns * 14)))
  const geo = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const half = length / 2
    for (let i = 0; i <= segs; i++) {
      const t = i / segs
      const angle = t * turns * Math.PI * 2
      const axial = -half + t * length
      const c = Math.cos(angle) * radius
      const s = Math.sin(angle) * radius
      if (axis === 'x') pts.push(new THREE.Vector3(axial, c, s))
      else if (axis === 'z') pts.push(new THREE.Vector3(c, s, axial))
      else pts.push(new THREE.Vector3(c, axial, s))
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    return new THREE.TubeGeometry(curve, segs, wireRadius, radialSegments, false)
  }, [turns, radius, length, wireRadius, axis, segs, radialSegments])

  useEffect(() => () => geo.dispose(), [geo])

  return (
    <mesh geometry={geo} position={position} rotation={rotation} castShadow>
      <meshStandardMaterial
        color={color}
        metalness={metalness}
        roughness={roughness}
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
      />
    </mesh>
  )
}

/** Fluted laboratory rotary dial knob with pointer ridge, 3D tick pips, and optional direct tap/drag control */
export const RotaryKnob3D: React.FC<{
  position?: [number, number, number]
  rotation?: [number, number, number]
  radius?: number
  height?: number
  angleRad?: number
  color?: string
  accentColor?: string
  ticks?: number
  onTap?: () => void
  onDragStart?: () => void
  onDragDelta?: (dxPx: number, dyPx: number) => void
  onPartDragChange?: (dragging: boolean) => void
}> = ({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  radius = 0.12,
  height = 0.11,
  angleRad = 0,
  color = '#1e293b',
  accentColor = '#f8fafc',
  ticks = 9,
  onTap,
  onDragStart,
  onDragDelta,
  onPartDragChange
}) => {
  const interactive = Boolean(onTap || onDragDelta)
  const [hovered, setHovered] = useState(false)
  const handleDown = usePartDrag({
    onStart: onDragStart,
    onDrag: onDragDelta,
    onTap,
    onPartDragChange
  })

  return (
    <group position={position} rotation={rotation}>
      {/* Perimeter calibration pips */}
      {ticks > 0 &&
        Array.from({ length: ticks }).map((_, i) => {
          const frac = ticks === 1 ? 0.5 : i / (ticks - 1)
          const a = -Math.PI * 0.75 + frac * Math.PI * 1.5
          const rPip = radius + 0.032
          return (
            <mesh key={i} position={[Math.sin(a) * rPip, 0.006, -Math.cos(a) * rPip]} rotation={[0, -a, 0]}>
              <boxGeometry args={[0.008, 0.008, i % 2 === 0 ? 0.026 : 0.016]} />
              <meshStandardMaterial color={i === 0 || i === ticks - 1 ? '#f59e0b' : '#94a3b8'} />
            </mesh>
          )
        })}
      {/* Subtle cyan interactive halo when hovered */}
      {interactive && hovered && (
        <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[radius * 1.08, radius * 1.28, 24]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* Brushed skirt */}
      <mesh position={[0, height * 0.16, 0]} castShadow>
        <cylinderGeometry args={[radius * 1.04, radius * 1.12, height * 0.32, 22]} />
        <meshStandardMaterial {...MAT.brushedAlum} />
      </mesh>
      {/* Rotating fluted body */}
      <group rotation={[0, -angleRad, 0]}>
        <mesh position={[0, height * 0.62, 0]} castShadow>
          <cylinderGeometry args={[radius * 0.86, radius * 0.96, height * 0.74, 20]} />
          <meshStandardMaterial color={color} roughness={0.34} metalness={0.18} />
        </mesh>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
          const a = (k * Math.PI) / 4
          return (
            <mesh
              key={k}
              position={[Math.cos(a) * radius * 0.9, height * 0.62, Math.sin(a) * radius * 0.9]}
              rotation={[0, -a, 0]}
            >
              <boxGeometry args={[0.012, height * 0.64, 0.012]} />
              <meshStandardMaterial color={color} roughness={0.42} />
            </mesh>
          )
        })}
        {/* Raised pointer line */}
        <mesh position={[0, height * 0.98, -radius * 0.36]}>
          <boxGeometry args={[0.016, 0.018, radius * 0.56]} />
          <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={hovered ? 0.8 : 0.25} />
        </mesh>
      </group>
      {/* Generous invisible touch/mouse hitbox */}
      {interactive && (
        <mesh
          position={[0, height * 0.55, 0]}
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
          onPointerDown={handleDown}
        >
          <cylinderGeometry args={[Math.max(radius * 1.35, 0.11), Math.max(radius * 1.35, 0.11), height * 1.5, 14]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

/** Metallic industrial toggle switch with mounting nut, status LED, and direct click/touch toggle */
export const ToggleSwitch3D: React.FC<{
  position?: [number, number, number]
  rotation?: [number, number, number]
  on: boolean
  scale?: number
  onToggle?: () => void
}> = ({ position = [0, 0, 0], rotation = [0, 0, 0], on, scale = 1, onToggle }) => {
  const [hovered, setHovered] = useState(false)
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {onToggle && hovered && (
        <mesh position={[0.02, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.095, 0.125, 22]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
      <mesh position={[0, 0.014, 0]}>
        <cylinderGeometry args={[0.045, 0.045, 0.028, 6]} />
        <meshStandardMaterial {...MAT.chrome} />
      </mesh>
      <mesh position={[0, 0.036, 0]}>
        <cylinderGeometry args={[0.028, 0.032, 0.026, 14]} />
        <meshStandardMaterial {...MAT.steel} />
      </mesh>
      <group position={[0, 0.04, 0]} rotation={[on ? -0.42 : 0.42, 0, 0]}>
        <mesh position={[0, 0.06, 0]} castShadow>
          <cylinderGeometry args={[0.018, 0.011, 0.12, 12]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
        <mesh position={[0, 0.12, 0]}>
          <sphereGeometry args={[0.02, 12, 12]} />
          <meshStandardMaterial {...MAT.chrome} />
        </mesh>
      </group>
      <mesh position={[0.085, 0.014, 0]}>
        <sphereGeometry args={[0.022, 12, 12]} />
        <meshStandardMaterial
          color={on ? '#22c55e' : '#334155'}
          emissive={on ? '#22c55e' : '#000000'}
          emissiveIntensity={on ? 2.2 : 0}
        />
      </mesh>
      {/* Generous invisible fingertip tap hitbox */}
      {onToggle && (
        <mesh
          position={[0.02, 0.07, 0]}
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
          onPointerDown={(e) => {
            e.stopPropagation()
          }}
          onClick={(e) => {
            e.stopPropagation()
            onToggle()
          }}
        >
          <sphereGeometry args={[0.145, 12, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

/** Physical 3D tick graduation bar — zero blurry textures at any zoom */
export const GraduatedTicks3D: React.FC<{
  length: number
  count: number
  majorEvery?: number
  midEvery?: number
  tickLength?: number
  tickWidth?: number
  tickThickness?: number
  axis?: 'x' | 'y' | 'z'
  spreadAxis?: 'x' | 'y' | 'z'
  color?: string
  majorColor?: string
  position?: [number, number, number]
}> = ({
  length,
  count,
  majorEvery = 10,
  midEvery = 5,
  tickLength = 0.08,
  tickWidth = 0.008,
  tickThickness = 0.006,
  axis = 'x',
  spreadAxis = 'z',
  color = '#1e293b',
  majorColor = '#dc2626',
  position = [0, 0, 0]
}) => {
  const ticks = useMemo(() => {
    const out: { offset: number; len: number; isMajor: boolean }[] = []
    const half = length / 2
    for (let i = 0; i <= count; i++) {
      const offset = -half + (i / Math.max(1, count)) * length
      const isMajor = i % majorEvery === 0
      const isMid = !isMajor && midEvery > 0 && i % midEvery === 0
      const len = isMajor ? tickLength : isMid ? tickLength * 0.72 : tickLength * 0.45
      out.push({ offset, len, isMajor })
    }
    return out
  }, [length, count, majorEvery, midEvery, tickLength])

  return (
    <group position={position}>
      {ticks.map((t, i) => {
        const pos: [number, number, number] = [0, 0, 0]
        const dims: [number, number, number] = [tickThickness, tickThickness, tickThickness]
        if (axis === 'x') {
          pos[0] = t.offset
          dims[0] = t.isMajor ? tickWidth * 1.45 : tickWidth
        } else if (axis === 'y') {
          pos[1] = t.offset
          dims[1] = t.isMajor ? tickWidth * 1.45 : tickWidth
        } else {
          pos[2] = t.offset
          dims[2] = t.isMajor ? tickWidth * 1.45 : tickWidth
        }
        if (spreadAxis === 'x') {
          dims[0] = t.len
          pos[0] += t.len / 2
        } else if (spreadAxis === 'y') {
          dims[1] = t.len
          pos[1] += t.len / 2
        } else {
          dims[2] = t.len
          pos[2] += t.len / 2
        }
        return (
          <mesh key={i} position={pos}>
            <boxGeometry args={dims} />
            <meshStandardMaterial color={t.isMajor ? majorColor : color} roughness={0.5} />
          </mesh>
        )
      })}
    </group>
  )
}

/** 7-segment bitmap: [a(top), b(tr), c(br), d(bot), e(bl), f(tl), g(mid)] */
const SEG7_MAP: Record<string, number[]> = {
  '0': [1, 1, 1, 1, 1, 1, 0],
  '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1],
  '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
  '-': [0, 0, 0, 0, 0, 0, 1],
  'A': [1, 1, 1, 0, 1, 1, 1],
  'C': [1, 0, 0, 1, 1, 1, 0],
  'E': [1, 0, 0, 1, 1, 1, 1],
  'F': [1, 0, 0, 0, 1, 1, 1],
  'H': [0, 1, 1, 0, 1, 1, 1],
  'L': [0, 0, 0, 1, 1, 1, 0],
  'P': [1, 1, 0, 0, 1, 1, 1],
  'U': [0, 1, 1, 1, 1, 1, 0],
  ' ': [0, 0, 0, 0, 0, 0, 0]
}

/**
 * Pure-3D 7-segment digital readout module (recessed bezel + smoked cover + physical glowing 3D bars).
 * Renders crisp live numeric readouts with ZERO CanvasTexture usage.
 */
export const SevenSegmentDisplay3D: React.FC<{
  value: string
  position?: [number, number, number]
  rotation?: [number, number, number]
  bezelWidth?: number
  bezelHeight?: number
  color?: string
  bgColor?: string
  emissive?: boolean
}> = ({
  value,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  bezelWidth = 0.72,
  bezelHeight = 0.24,
  color = '#22c55e',
  bgColor = '#070b12',
  emissive = true
}) => {
  // Parse characters, folding '.' onto the preceding digit
  const tokens = useMemo(() => {
    const out: { ch: string; dot: boolean }[] = []
    for (const raw of value.toUpperCase()) {
      if (raw === '.') {
        if (out.length > 0) out[out.length - 1].dot = true
        else out.push({ ch: ' ', dot: true })
      } else if (SEG7_MAP[raw]) {
        out.push({ ch: raw, dot: false })
      }
    }
    return out.slice(0, 7)
  }, [value])

  const n = Math.max(1, tokens.length)
  const padX = bezelWidth * 0.08
  const slotW = (bezelWidth - padX * 2) / n
  const dW = Math.min(slotW * 0.68, bezelHeight * 0.44)
  const dH = bezelHeight * 0.64
  const thick = Math.max(0.009, dW * 0.16)
  const hLen = Math.max(0.01, dW - thick * 0.8)
  const vLen = Math.max(0.01, dH / 2 - thick * 0.7)

  const dimColor = emissive ? '#172030' : '#9aa69b'

  return (
    <group position={position} rotation={rotation}>
      {/* Recessed metallic outer frame */}
      <mesh position={[0, 0, -0.008]}>
        <boxGeometry args={[bezelWidth + 0.04, bezelHeight + 0.04, 0.022]} />
        <meshStandardMaterial color="#0f172a" roughness={0.42} metalness={0.4} />
      </mesh>
      {/* Backplate */}
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[bezelWidth, bezelHeight]} />
        <meshStandardMaterial color={bgColor} roughness={0.65} />
      </mesh>

      {/* Physical 3D segment bars */}
      {tokens.map((tok, idx) => {
        const mask = SEG7_MAP[tok.ch] ?? SEG7_MAP[' ']
        const cx = -bezelWidth / 2 + padX + (idx + 0.5) * slotW
        const segDefs: { x: number; y: number; w: number; h: number }[] = [
          { x: 0, y: dH / 2, w: hLen, h: thick }, // a
          { x: dW / 2, y: dH / 4, w: thick, h: vLen }, // b
          { x: dW / 2, y: -dH / 4, w: thick, h: vLen }, // c
          { x: 0, y: -dH / 2, w: hLen, h: thick }, // d
          { x: -dW / 2, y: -dH / 4, w: thick, h: vLen }, // e
          { x: -dW / 2, y: dH / 4, w: thick, h: vLen }, // f
          { x: 0, y: 0, w: hLen, h: thick } // g
        ]
        return (
          <group key={idx} position={[cx, 0, 0.007]}>
            {segDefs.map((s, si) => {
              const lit = mask[si] === 1
              return (
                <mesh key={si} position={[s.x, s.y, 0]}>
                  <boxGeometry args={[s.w, s.h, 0.005]} />
                  {lit && emissive ? (
                    <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.6} roughness={0.2} />
                  ) : (
                    <meshStandardMaterial color={lit ? color : dimColor} roughness={0.5} />
                  )}
                </mesh>
              )
            })}
            {tok.dot && (
              <mesh position={[dW / 2 + thick * 1.15, -dH / 2, 0]}>
                <boxGeometry args={[thick, thick, 0.005]} />
                {emissive ? (
                  <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.6} />
                ) : (
                  <meshStandardMaterial color={color} />
                )}
              </mesh>
            )}
          </group>
        )
      })}

      {/* Clear protective lens over segments */}
      <mesh position={[0, 0, 0.015]}>
        <planeGeometry args={[bezelWidth, bezelHeight]} />
        <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.18} />
      </mesh>
    </group>
  )
}

/**
 * Authentic studio-grade Chinese high-school teaching analog meter (J0407 A / J0408 V / J0409 G / J0411 μA):
 * - Matte-black bakelite sloped housing + iconic cobalt-blue silkscreened terminal deck
 * - High-DPI 1024x768 dual-scale enameled white dial with anti-parallax mirror arc & IEC 2.5 badges
 * - Crystal-clear beveled acrylic front cover hood, 4 corner pins, translucent central zero-adjuster knob
 * - Spring-damped tapered red knife-edge needle casting a subtle shadow onto the dial plate
 * - Visible internal D'Arsonval magnet-coil movement behind rear clear inspection cover
 */
export const AnalogMeter3D: React.FC<{
  symbol: 'A' | 'V' | 'G' | 'uA'
  ratio: number
  centerZero?: boolean
  accentColor?: string
  overload?: boolean
  posts: { x: number; z?: number; color: string; label?: string }[]
  width?: number
  depth?: number
}> = ({
  symbol,
  ratio,
  centerZero = false,
  overload = false,
  posts,
  width = 1.24,
  depth = 0.96
}) => {
  const clamped = centerZero ? Math.max(-1.06, Math.min(1.06, ratio)) : Math.max(0, Math.min(1.06, ratio))
  const sweepHalf = 0.78
  const targetAngle = centerZero ? -clamped * sweepHalf : sweepHalf - clamped * (sweepHalf * 2)

  // Exact 4:3 dial face matching 1024x768 CanvasTexture aspect ratio (zero circular distortion!)
  const dialW = width - 0.12
  const dialH = dialW * 0.75
  const pivotY = -0.355 * dialH
  const needleLen = 0.562 * dialH

  const dialTex = useMemo(() => getMeterDialTexture(symbol, overload), [symbol, overload])

  const deckW = width - 0.12
  const deckTex = useMemo(() => {
    const labels = posts.map((p, idx) => {
      if (p.label) return p.label
      if (idx === 0) return '—'
      if (symbol === 'A') return idx === 1 ? '0.6A' : '3A'
      if (symbol === 'V') return idx === 1 ? '3V' : '15V'
      if (symbol === 'G') return 'G'
      return 'μA'
    })
    const normX = posts.map((p) => (p.x / deckW) + 0.5)
    return getMeterTerminalDeckTexture(labels, normX)
  }, [posts, deckW, symbol])

  // Damped spring pointer inertia + subtle shadow needle
  const needleGroupRef = useRef<THREE.Group>(null)
  const shadowNeedleRef = useRef<THREE.Group>(null)
  const coilRef = useRef<THREE.Mesh>(null)
  const animState = useRef({ angle: targetAngle, vel: 0 })

  useFrame((_s, rawDt) => {
    const dt = Math.min(0.04, rawDt)
    const st = animState.current
    const omega = 18
    const zeta = 0.62
    const acc = omega * omega * (targetAngle - st.angle) - 2 * zeta * omega * st.vel
    st.vel += acc * dt
    st.angle += st.vel * dt
    if (needleGroupRef.current) needleGroupRef.current.rotation.z = st.angle
    if (shadowNeedleRef.current) shadowNeedleRef.current.rotation.z = st.angle
    if (coilRef.current) coilRef.current.rotation.z = st.angle * 0.6
  })

  return (
    <group>
      <RubberFeet width={width} depth={depth} radius={0.045} height={0.026} inset={0.12} />

      {/* Matte-black molded phenolic lower terminal base */}
      <ChamferedBox
        width={width}
        height={0.25}
        depth={depth}
        bevel={0.02}
        position={[0, 0.148, 0.04]}
        color="#1a1e25"
        metalness={0.1}
        roughness={0.4}
      />

      {/* Iconic cobalt-blue silkscreened terminal nameplate (— / 0.6A / 3A, etc.) */}
      <mesh position={[0, 0.276, depth * 0.32]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[deckW, 0.34]} />
        <meshStandardMaterial map={deckTex} roughness={0.34} metalness={0.06} />
      </mesh>

      {/* Sloped dark bakelite rear instrument body + crystal-clear beveled acrylic cover hood */}
      <group position={[0, 0.62, -0.09]} rotation={[-0.36, 0, 0]}>
        {/* Matte-black phenolic instrument body behind dial */}
        <ChamferedBox
          width={width - 0.04}
          height={dialH + 0.08}
          depth={0.42}
          bevel={0.022}
          position={[0, 0, -0.02]}
          color="#1d2129"
          metalness={0.12}
          roughness={0.42}
        />

        {/* Visible rear D'Arsonval magnet-coil movement */}
        <group position={[0, -0.02, -0.15]}>
          <mesh position={[-0.17, 0.04, 0]}>
            <boxGeometry args={[0.095, 0.25, 0.12]} />
            <meshStandardMaterial color="#dc2626" metalness={0.42} roughness={0.36} />
          </mesh>
          <mesh position={[0.17, 0.04, 0]}>
            <boxGeometry args={[0.095, 0.25, 0.12]} />
            <meshStandardMaterial color="#2563eb" metalness={0.42} roughness={0.36} />
          </mesh>
          <mesh position={[0, -0.1, 0]}>
            <boxGeometry args={[0.44, 0.075, 0.12]} />
            <meshStandardMaterial {...MAT.siliconSteel} />
          </mesh>
          <mesh position={[0, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.082, 0.082, 0.13, 16]} />
            <meshStandardMaterial {...MAT.darkSteel} />
          </mesh>
          <mesh ref={coilRef} position={[0, 0.05, 0]} rotation={[0, 0, targetAngle * 0.6]}>
            <boxGeometry args={[0.19, 0.19, 0.15]} />
            <meshStandardMaterial {...MAT.copperEnamel} />
          </mesh>
          <mesh position={[0, 0.02, -0.085]}>
            <planeGeometry args={[width - 0.24, dialH - 0.12]} />
            <meshPhysicalMaterial {...MAT.clearAcrylic} opacity={0.28} />
          </mesh>
        </group>

        {/* Front Instrument Dial Assembly */}
        <group position={[0, 0, 0.196]}>
          {/* High-DPI 1024x768 Satin-White Enameled Dial Plate */}
          <mesh position={[0, 0, 0]} receiveShadow>
            <planeGeometry args={[dialW, dialH]} />
            <meshStandardMaterial map={dialTex} roughness={0.42} metalness={0.04} />
          </mesh>

          {/* 4 corner machined silver mounting pins (matching real J0407/J0408/J0409 dial corners) */}
          {[
            [-dialW * 0.43, dialH * 0.41],
            [dialW * 0.43, dialH * 0.41],
            [-dialW * 0.43, -dialH * 0.41],
            [dialW * 0.43, -dialH * 0.41]
          ].map(([sx, sy], i) => (
            <mesh key={i} position={[sx, sy, 0.008]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.017, 0.017, 0.012, 12]} />
              <meshStandardMaterial {...MAT.chrome} />
            </mesh>
          ))}

          {/* Recessed silver-grey internal movement bridge arch behind pivot */}
          <mesh position={[0, pivotY + 0.03, 0.004]}>
            <boxGeometry args={[0.32, 0.13, 0.006]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.55} roughness={0.38} />
          </mesh>

          {/* Subtle cast needle shadow on white dial face */}
          <group ref={shadowNeedleRef} position={[0.01, pivotY - 0.01, 0.006]} rotation={[0, 0, targetAngle]}>
            <mesh position={[0, needleLen * 0.5, 0]}>
              <boxGeometry args={[0.009, needleLen, 0.002]} />
              <meshBasicMaterial color="#0f172a" transparent opacity={0.18} depthWrite={false} />
            </mesh>
          </group>

          {/* Razor-sharp tapered crimson-tipped knife-edge pointer needle */}
          <group ref={needleGroupRef} position={[0, pivotY, 0.022]} rotation={[0, 0, targetAngle]}>
            {/* Lower black aluminum needle shaft */}
            <mesh position={[0, needleLen * 0.34, 0]}>
              <boxGeometry args={[0.008, needleLen * 0.68, 0.005]} />
              <meshStandardMaterial color="#1f2937" metalness={0.5} roughness={0.35} />
            </mesh>
            {/* Bright red fine knife tip riding over the scale ticks */}
            <mesh position={[0, needleLen * 0.84, 0]}>
              <coneGeometry args={[0.007, needleLen * 0.36, 4]} />
              <meshStandardMaterial color="#dc2626" metalness={0.22} roughness={0.28} />
            </mesh>
            {/* Rear slender balance tail */}
            <mesh position={[0, -0.045, 0]}>
              <boxGeometry args={[0.012, 0.075, 0.006]} />
              <meshStandardMaterial {...MAT.steel} />
            </mesh>
            {/* Precision jewel pivot hub */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.03, 0.034, 0.016, 16]} />
              <meshStandardMaterial {...MAT.chrome} />
            </mesh>
          </group>

          {/* Crystal-clear molded acrylic cover box with bright beveled glass walls (iconic HE/J0407 look!) */}
          <group position={[0, 0, 0.038]}>
            {/* Clear front acrylic pane */}
            <mesh position={[0, 0, 0.018]}>
              <planeGeometry args={[dialW + 0.04, dialH + 0.04]} />
              <meshPhysicalMaterial
                color="#ffffff"
                transparent
                opacity={0.14}
                roughness={0.04}
                metalness={0.02}
                clearcoat={1}
                clearcoatRoughness={0.03}
                ior={1.49}
                depthWrite={false}
              />
            </mesh>
            {/* Crisp bright translucent acrylic perimeter side-walls catching studio rim highlights */}
            <mesh position={[0, (dialH + 0.036) / 2, -0.005]}>
              <boxGeometry args={[dialW + 0.05, 0.026, 0.056]} />
              <meshPhysicalMaterial color="#f1f5f9" transparent opacity={0.62} roughness={0.1} metalness={0.05} clearcoat={1} />
            </mesh>
            <mesh position={[0, -(dialH + 0.036) / 2, -0.005]}>
              <boxGeometry args={[dialW + 0.05, 0.026, 0.056]} />
              <meshPhysicalMaterial color="#e2e8f0" transparent opacity={0.62} roughness={0.1} metalness={0.05} clearcoat={1} />
            </mesh>
            <mesh position={[-(dialW + 0.036) / 2, 0, -0.005]}>
              <boxGeometry args={[0.026, dialH + 0.03, 0.056]} />
              <meshPhysicalMaterial color="#f1f5f9" transparent opacity={0.62} roughness={0.1} metalness={0.05} clearcoat={1} />
            </mesh>
            <mesh position={[(dialW + 0.036) / 2, 0, -0.005]}>
              <boxGeometry args={[0.026, dialH + 0.03, 0.056]} />
              <meshPhysicalMaterial color="#f1f5f9" transparent opacity={0.62} roughness={0.1} metalness={0.05} clearcoat={1} />
            </mesh>

            {/* Molded translucent frosted-acrylic central slotted zero-adjuster knob right on front cover */}
            <group position={[0, pivotY + 0.015, 0.022]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.072, 0.082, 0.022, 22]} />
                <meshPhysicalMaterial
                  color="#e2e8f0"
                  transparent
                  opacity={0.72}
                  roughness={0.18}
                  metalness={0.08}
                  clearcoat={0.9}
                />
              </mesh>
              <mesh position={[0, 0, 0.013]}>
                <boxGeometry args={[0.095, 0.014, 0.008]} />
                <meshStandardMaterial color="#64748b" roughness={0.5} />
              </mesh>
            </group>
          </group>
        </group>
      </group>

      {/* Fluted front terminal binding posts seated cleanly over the blue nameplate */}
      {posts.map((p, i) => (
        <KnurledBindingPost
          key={i}
          position={[p.x, 0.278, p.z ?? depth * 0.36]}
          color={p.color}
          scale={0.92}
        />
      ))}
    </group>
  )
}

/** Precision optical rail rider base + chrome post + anodized thumbscrew collar */
export const OpticalHolder3D: React.FC<{
  height?: number
  baseWidth?: number
  baseDepth?: number
  color?: string
}> = ({ height = 0.28, baseWidth = 0.42, baseDepth = 0.56, color = '#1f2937' }) => (
  <group>
    <ChamferedBox
      width={baseWidth}
      height={0.12}
      depth={baseDepth}
      bevel={0.015}
      position={[0, 0.06, 0]}
      color={color}
      metalness={0.55}
      roughness={0.42}
    />
    {/* Anodized post clamping barrel */}
    <mesh position={[0, 0.16, 0]} castShadow>
      <cylinderGeometry args={[0.068, 0.075, 0.1, 18]} />
      <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.3} />
    </mesh>
    {/* Knurled brass lock thumbscrew on side */}
    <mesh position={[0.095, 0.16, 0]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.028, 0.028, 0.07, 14]} />
      <meshStandardMaterial {...MAT.brass} />
    </mesh>
    {/* Vertical polished stainless optical post */}
    <mesh position={[0, 0.12 + height / 2, 0]} castShadow>
      <cylinderGeometry args={[0.032, 0.032, height, 16]} />
      <meshStandardMaterial {...MAT.chrome} />
    </mesh>
  </group>
)
