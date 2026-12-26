import { describe, expect, it } from 'vitest'
import { calcDoubleSlitFringeMm, solvePhotoelectric } from '@renderer/engines/modern'
import { calcIdealGasPressureKPa, calcOilFilmDiameterNm } from '@renderer/engines/thermo'
import { calcCentripetalForce, calcPendulumPeriod } from '@renderer/engines/mechanics'

describe('Modern, Thermo & Mechanics Extended Physics Engines', () => {
  it('solves Einstein photoelectric equation Ek_max = hν - W0 and cutoff wavelength', () => {
    // 365 nm UV on Sodium (W0 = 2.29 eV): hν ≈ 3.397 eV => Uc ≈ 1.107 V
    const uv = solvePhotoelectric(365, 'sodium', 50)
    expect(uv.emitsElectrons).toBe(true)
    expect(uv.photonEnergyEv).toBeCloseTo(3.397, 2)
    expect(uv.stoppingVoltageV).toBeCloseTo(1.107, 2)
    expect(uv.cutoffWavelengthNm).toBeCloseTo(541.4, 0)
    expect(uv.saturationCurrentMicroA).toBeGreaterThan(0)

    // 650 nm red light is below Sodium threshold (λ > λ0)
    const red = solvePhotoelectric(650, 'sodium', 100)
    expect(red.emitsElectrons).toBe(false)
    expect(red.stoppingVoltageV).toBe(0)
    expect(red.saturationCurrentMicroA).toBe(0)
  })

  it('computes double-slit fringe spacing Δx = (L/d)λ in mm', () => {
    // λ=600nm, d=0.2mm, L=80cm (800mm) => Δx = (800/0.2)*6e-4 = 2.4 mm
    expect(calcDoubleSlitFringeMm(600, 0.2, 80)).toBeCloseTo(2.4, 4)
  })

  it('computes ideal gas PV/T pressure and oil-film molecular diameter d = V/S', () => {
    // Boyle isothermal compression: halving volume doubles pressure
    expect(calcIdealGasPressureKPa(15, 25, 30, 25, 101.325)).toBeCloseTo(202.65, 2)
    // Oil film: 1 drop of 0.012 mL at 1:1000 dilution over 120 cm² => d = 1e-7 cm = 1.0 nm
    expect(calcOilFilmDiameterNm(1, 0.012, 1000, 120)).toBeCloseTo(1.0, 4)
  })

  it('computes simple pendulum period T = 2π√(L/g) and centripetal force F = mω²r', () => {
    // L = 98 cm, g = 9.8 m/s² => T = 2π√0.1 ≈ 1.9869 s
    expect(calcPendulumPeriod(98, 9.8)).toBeCloseTo(2 * Math.PI * Math.sqrt(0.1), 4)
    // m = 200g (0.2kg), r = 10cm (0.1m), ω = 10 rad/s => F = 0.2 * 100 * 0.1 = 2.0 N
    expect(calcCentripetalForce(200, 10, 10)).toBeCloseTo(2.0, 5)
  })
})
