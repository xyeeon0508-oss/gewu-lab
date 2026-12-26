/** Ideal gas law PV = nRT relative to standard initial state (P0 = 101.325 kPa, V0 = 30 mL, T0 = 25 °C) */
export function calcIdealGasPressureKPa(
  volumeMl: number,
  tempC: number,
  refVolMl = 30,
  refTempC = 25,
  refPressureKPa = 101.325
): number {
  const v = Math.max(2, volumeMl)
  const tK = Math.max(200, tempC + 273.15)
  const t0K = Math.max(200, refTempC + 273.15)
  return refPressureKPa * (refVolMl / v) * (tK / t0K)
}

/** Oil-film molecular diameter d = V_pure / S returned in nanometers (nm) */
export function calcOilFilmDiameterNm(
  drops: number,
  dropVolMl: number,
  concentrationDenominator: number,
  areaCm2: number
): number {
  const pureVolCm3 = (Math.max(1, drops) * Math.max(0.001, dropVolMl)) / Math.max(1, concentrationDenominator)
  const area = Math.max(1, areaCm2)
  const dCm = pureVolCm3 / area
  return dCm * 1e7 // 1 cm = 1e7 nm
}
