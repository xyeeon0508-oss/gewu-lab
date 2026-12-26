/** Textbook physical constants for Einstein's photoelectric equation */
const PLANCK_H = 6.62607015e-34 // J·s
const LIGHT_C = 2.99792458e8 // m/s
const CHARGE_E = 1.602176634e-19 // C

export const CATHODE_WORK_FUNCTIONS_EV: Record<string, { name: string; workFunctionEv: number }> = {
  potassium: { name: '钾 (K)', workFunctionEv: 2.25 },
  sodium: { name: '钠 (Na)', workFunctionEv: 2.29 },
  calcium: { name: '钙 (Ca)', workFunctionEv: 2.87 },
  zinc: { name: '锌 (Zn)', workFunctionEv: 3.34 },
  tungsten: { name: '钨 (W)', workFunctionEv: 4.54 }
}

export interface PhotoelectricResult {
  frequencyTHz: number
  photonEnergyEv: number
  workFunctionEv: number
  maxKineticEv: number
  stoppingVoltageV: number
  cutoffWavelengthNm: number
  emitsElectrons: boolean
  saturationCurrentMicroA: number
}

export function solvePhotoelectric(
  wavelengthNm: number,
  cathodeKey: string,
  intensityPercent = 50
): PhotoelectricResult {
  const wlM = Math.max(100, wavelengthNm) * 1e-9
  const freqHz = LIGHT_C / wlM
  const photonEnergyEv = (PLANCK_H * freqHz) / CHARGE_E
  const cathode = CATHODE_WORK_FUNCTIONS_EV[cathodeKey] ?? CATHODE_WORK_FUNCTIONS_EV.sodium
  const w0 = cathode.workFunctionEv
  const maxKineticEv = Math.max(0, photonEnergyEv - w0)
  const emitsElectrons = photonEnergyEv > w0
  const cutoffWavelengthNm = ((PLANCK_H * LIGHT_C) / (w0 * CHARGE_E)) * 1e9

  return {
    frequencyTHz: freqHz / 1e12,
    photonEnergyEv,
    workFunctionEv: w0,
    maxKineticEv,
    stoppingVoltageV: maxKineticEv, // e·Uc = Ek_max => Uc (V) == Ek_max (eV)
    cutoffWavelengthNm,
    emitsElectrons,
    saturationCurrentMicroA: emitsElectrons ? Math.max(0, intensityPercent) * 1.6 : 0
  }
}

/** Double-slit interference fringe spacing Δx = (L / d) · λ in mm */
export function calcDoubleSlitFringeMm(
  wavelengthNm: number,
  slitSeparationMm: number,
  screenDistanceCm: number
): number {
  const lambdaMm = Math.max(100, wavelengthNm) * 1e-6
  const dMm = Math.max(0.05, slitSeparationMm)
  const lMm = Math.max(50, screenDistanceCm * 10)
  return (lMm / dMm) * lambdaMm
}
