import { DEFAULT_GRAVITY } from './hanging'

export * from './hanging'
export * from './dynamics'
export * from './mounting'
export * from './kinematics'

/** Ideal simple pendulum period T = 2π √(L / g) */
export function calcPendulumPeriod(lengthCm: number, g = DEFAULT_GRAVITY): number {
  const L = Math.max(0.05, lengthCm / 100)
  return 2 * Math.PI * Math.sqrt(L / g)
}

/** Centripetal force F = m ω² r */
export function calcCentripetalForce(
  massGrams: number,
  radiusCm: number,
  omegaRadS: number
): number {
  return (Math.max(0, massGrams) / 1000) * omegaRadS * omegaRadS * (Math.max(0, radiusCm) / 100)
}

/** Parallelogram law of force composition: F_res = √(F1² + F2² + 2 F1 F2 cos θ) */
export function calcForceComposition(
  f1N: number,
  f2N: number,
  angleBetweenDeg: number
): { resultantN: number; f1N: number; f2N: number; angleBetweenDeg: number } {
  const rad = (angleBetweenDeg * Math.PI) / 180
  const f1 = Math.max(0, f1N)
  const f2 = Math.max(0, f2N)
  const resultantN = Math.sqrt(Math.max(0, f1 * f1 + f2 * f2 + 2 * f1 * f2 * Math.cos(rad)))
  return { resultantN, f1N: f1, f2N: f2, angleBetweenDeg }
}

export interface PaperTapeAnalysis {
  dotCount: number
  /** Positions (cm) of every 5th dot (textbook 计数点 0, 1, 2, ..., T = 0.1 s at 50 Hz) */
  countingPointsCm: number[]
  /** Consecutive counting-point displacements x1, x2, x3... (cm) */
  intervalsCm: number[]
  /** Instantaneous velocities at counting points 1..n-1 via v_k = (x_k + x_{k+1}) / (2T) (m/s) */
  velocitiesMs: number[]
  /** Successive-difference acceleration a (m/s²) */
  accelMs2: number
}

/** Textbook counting-point & successive-difference analysis of punched ticker-tape dots */
export function analyzePaperTapeDots(dotsCm: number[], freqHz = 50): PaperTapeAnalysis {
  const f = Math.max(10, freqHz)
  const dtDot = 1 / f
  const countingPointsCm: number[] = []
  for (let i = 0; i < dotsCm.length; i += 5) {
    countingPointsCm.push(Number(dotsCm[i].toFixed(2)))
  }
  const intervalsCm: number[] = []
  for (let i = 1; i < countingPointsCm.length; i++) {
    intervalsCm.push(Number((countingPointsCm[i] - countingPointsCm[i - 1]).toFixed(2)))
  }
  const bigT = dtDot * 5
  const velocitiesMs: number[] = []
  for (let i = 0; i + 1 < intervalsCm.length; i++) {
    const v = ((intervalsCm[i] + intervalsCm[i + 1]) / 100) / (2 * bigT)
    velocitiesMs.push(Number(v.toFixed(3)))
  }
  let accelMs2 = 0
  if (intervalsCm.length >= 4) {
    const half = Math.floor(intervalsCm.length / 2)
    let sumHigh = 0
    let sumLow = 0
    for (let i = 0; i < half; i++) {
      sumLow += intervalsCm[i]
      sumHigh += intervalsCm[i + half]
    }
    accelMs2 = Math.max(0, ((sumHigh - sumLow) / 100) / (half * half * bigT * bigT))
  } else if (intervalsCm.length >= 2) {
    accelMs2 = Math.max(0, ((intervalsCm[1] - intervalsCm[0]) / 100) / (bigT * bigT))
  } else if (dotsCm.length >= 3) {
    const n = dotsCm.length
    const dx1 = (dotsCm[n - 2] - dotsCm[n - 3]) / 100
    const dx2 = (dotsCm[n - 1] - dotsCm[n - 2]) / 100
    accelMs2 = Math.max(0, (dx2 - dx1) / (dtDot * dtDot))
  }
  return {
    dotCount: dotsCm.length,
    countingPointsCm,
    intervalsCm,
    velocitiesMs,
    accelMs2
  }
}

export function parsePaperTapeDotsCsv(raw: unknown): number[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  return raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n))
}

export function formatPaperTapeDotsCsv(dotsCm: number[]): string {
  return dotsCm.map((d) => d.toFixed(2)).join(',')
}
