import { describe, expect, it } from 'vitest'
import {
  stepGravityFall,
  stepPendulumOscillation,
  stepSpringOscillation
} from '@renderer/engines/mechanics/dynamics'

describe('Mechanics Dynamics (Gravity Free-Fall & Damped Spring Oscillation)', () => {
  it('drops an unsupported elevated body under g=9.8m/s² cleanly to tabletop z=0', () => {
    let body = { z: 250, vz: 0 } // 25 cm above bench
    let landed = false
    for (let i = 0; i < 120; i++) {
      const res = stepGravityFall(body, 1 / 60)
      body = res.state
      landed = res.landed
      if (landed) break
    }
    expect(landed).toBe(true)
    expect(body.z).toBe(0)
    expect(body.vz).toBe(0)
  })

  it('oscillates underdamped spring past equilibrium and settles accurately at target mg/k', () => {
    let osc = { stretchPx: 0, velocityPx: 0 }
    const target = 49 // 100g on k=20 N/m => 4.9 cm
    let peak = 0
    let settled = false

    for (let i = 0; i < 300; i++) {
      const res = stepSpringOscillation(osc, target, 20, 0.1, 1 / 60)
      osc = res.state
      if (osc.stretchPx > peak) peak = osc.stretchPx
      settled = res.settled
      if (settled) break
    }

    // Must overshoot target on first bounce (real harmonic oscillation, not instant jump!)
    expect(peak).toBeGreaterThan(target * 1.35)
    expect(settled).toBe(true)
    expect(osc.stretchPx).toBeCloseTo(target, 1)
  })

  it('swings a released pendulum bob across zero with textbook period T = 2π√(L/g)', () => {
    // L = 30 cm => T = 2π√(0.3 / 9.8) ≈ 1.099 s => half-period ≈ 0.55 s
    const startAngle = (25 * Math.PI) / 180
    let pend = { angleRad: startAngle, omegaRadS: 0 }
    let minAngle = startAngle
    let crossedZeroAt = -1
    const dt = 1 / 60

    for (let i = 1; i <= 120; i++) {
      const prev = pend.angleRad
      const res = stepPendulumOscillation(pend, 30, dt)
      pend = res.state
      if (pend.angleRad < minAngle) minAngle = pend.angleRad
      if (crossedZeroAt < 0 && prev > 0 && pend.angleRad <= 0) {
        crossedZeroAt = i * dt
      }
    }

    // Quarter-period zero crossing should be near T/4 ≈ 0.275 s (within ~0.04 s for 25° finite amplitude)
    expect(crossedZeroAt).toBeGreaterThan(0.24)
    expect(crossedZeroAt).toBeLessThan(0.32)
    // Should swing cleanly to opposite negative side
    expect(minAngle).toBeLessThan(-startAngle * 0.85)
  })
})
