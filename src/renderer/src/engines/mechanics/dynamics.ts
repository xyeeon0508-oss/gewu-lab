import { DEFAULT_GRAVITY, PX_PER_METER } from './hanging'

/** Standard lab tabletop footprint in logical px (160cm × 95cm) and lab floor elevation (-78cm) */
export const BENCH_HALF_X_PX = 800
export const BENCH_HALF_Y_PX = 475
export const LAB_FLOOR_Z_PX = -780

/** Returns tabletop elevation (0 px) over the desk, or lab floor (-780 px) outside the desk footprint */
export function getSurfaceFloorZPx(xPx: number, yPx: number): number {
  return Math.abs(xPx) <= BENCH_HALF_X_PX && Math.abs(yPx) <= BENCH_HALF_Y_PX ? 0 : LAB_FLOOR_Z_PX
}

const OFF_BENCH_DROP_TYPES = new Set(['hooked-weight', 'pendulum-bob', 'collision-ball'])
const DESK_EDGE_OVERHANG_TYPES = new Set(['hooked-weight', 'pendulum-bob', 'collision-ball', 'inclined-track'])

/** Only hanging/dropping masses may fall below the desk surface; benchtop instruments always stay supported at z >= 0 */
export function getFloorZForApparatus(type: string, xPx: number, yPx: number): number {
  if (!OFF_BENCH_DROP_TYPES.has(type)) return 0
  return getSurfaceFloorZPx(xPx, yPx)
}

/** Usable XY drag bounds: benchtop instruments stay safely on the tabletop while hanging weights & desk-edge tracks can reach the edge */
export function getDragBoundsXY(type: string): { minX: number; maxX: number; minY: number; maxY: number } {
  if (OFF_BENCH_DROP_TYPES.has(type)) {
    return { minX: -1080, maxX: 1080, minY: -660, maxY: 660 }
  }
  if (DESK_EDGE_OVERHANG_TYPES.has(type)) {
    // Allow inclined-track to sit flush on right/left desk edge so its end pulley overhangs x = ±800
    return { minX: -760, maxX: 760, minY: -435, maxY: 435 }
  }
  return { minX: -755, maxX: 755, minY: -435, maxY: 435 }
}

export interface SpringOscState {
  /** Current dynamic elongation in logical px (10px = 1cm) */
  stretchPx: number
  /** Current elongation velocity in px/s */
  velocityPx: number
}

export interface FallBodyState {
  /** Current elevation z in logical px */
  z: number
  /** Vertical velocity vz in px/s (positive upward) */
  vz: number
}

export interface PendulumOscState {
  /** Current angular displacement from vertical in radians */
  angleRad: number
  /** Current angular velocity in rad/s */
  omegaRadS: number
}

/**
 * Advances a damped harmonic oscillator (m x'' + c x' + k x = m g) toward target equilibrium stretch.
 * Uses fixed sub-stepping for unconditional stability even at high stiffness k.
 */
export function stepSpringOscillation(
  current: SpringOscState,
  targetStretchPx: number,
  stiffnessNpm: number,
  suspendedMassKg: number,
  dtSeconds: number
): { state: SpringOscState; settled: boolean } {
  const dt = Math.min(0.05, Math.max(0.001, dtSeconds))
  // Effective mass includes tiny spring inertia (0.015 kg) so unloaded springs snap back smoothly without dividing by 0
  const mEff = Math.max(0.015, suspendedMassKg + 0.015)
  const k = Math.max(2, stiffnessNpm)
  const omega0 = Math.sqrt(k / mEff)
  // Underdamped realistic classroom spring (ζ ≈ 0.16 => ~3–4 clear visible oscillations)
  const zeta = 0.16
  const damping = 2 * zeta * omega0

  let x = current.stretchPx
  let v = current.velocityPx
  const subSteps = 6
  const h = dt / subSteps

  for (let i = 0; i < subSteps; i++) {
    const disp = x - targetStretchPx
    const acc = -omega0 * omega0 * disp - damping * v
    v += acc * h
    x += v * h
    if (x < 0) {
      x = 0
      if (v < 0) v = -v * 0.25
    }
  }

  const settled = Math.abs(x - targetStretchPx) < 0.25 && Math.abs(v) < 1.0
  if (settled) {
    return { state: { stretchPx: targetStretchPx, velocityPx: 0 }, settled: true }
  }
  return { state: { stretchPx: x, velocityPx: v }, settled: false }
}

/**
 * Advances an unsupported elevated apparatus falling freely under gravity g = 9.8 m/s²
 * until it settles smoothly onto its supporting floor (0 on tabletop, -780 on lab floor outside desk).
 */
export function stepGravityFall(
  current: FallBodyState,
  dtSeconds: number,
  gravity = DEFAULT_GRAVITY,
  floorZPx = 0
): { state: FallBodyState; landed: boolean } {
  const dt = Math.min(0.05, Math.max(0.001, dtSeconds))
  const gPx = gravity * PX_PER_METER // 9800 px/s^2
  let z = current.z
  let vz = current.vz

  const subSteps = 4
  const h = dt / subSteps
  for (let i = 0; i < subSteps; i++) {
    vz -= gPx * h
    z += vz * h
    if (z <= floorZPx) {
      z = floorZPx
      // Mild contact restitution so landing feels physical without endless bouncing
      if (Math.abs(vz) < 280) {
        vz = 0
        return { state: { z: floorZPx, vz: 0 }, landed: true }
      }
      vz = -vz * 0.18
    }
  }
  return { state: { z, vz }, landed: z === floorZPx && vz === 0 }
}

/**
 * Advances a simple pendulum obeying exact nonlinear gravity torque θ'' = -(g/L) sin(θ) - 2ζω0 θ'.
 * Uses 6 semi-implicit Euler sub-steps per frame for stable real-time 3D swinging.
 */
export function stepPendulumOscillation(
  current: PendulumOscState,
  lengthCm: number,
  dtSeconds: number,
  gravity = DEFAULT_GRAVITY
): { state: PendulumOscState; settled: boolean } {
  const dt = Math.min(0.05, Math.max(0.001, dtSeconds))
  const L = Math.max(0.08, lengthCm / 100)
  const omega0 = Math.sqrt(gravity / L)
  // Light air resistance so teacher can count 10+ crisp swings in class
  const damping = 2 * 0.012 * omega0

  let theta = current.angleRad
  let omega = current.omegaRadS
  const subSteps = 6
  const h = dt / subSteps

  for (let i = 0; i < subSteps; i++) {
    const alpha = -(gravity / L) * Math.sin(theta) - damping * omega
    omega += alpha * h
    theta += omega * h
  }

  const settled = Math.abs(theta) < 0.004 && Math.abs(omega) < 0.012
  if (settled) {
    return { state: { angleRad: 0, omegaRadS: 0 }, settled: true }
  }
  return { state: { angleRad: theta, omegaRadS: omega }, settled: false }
}
