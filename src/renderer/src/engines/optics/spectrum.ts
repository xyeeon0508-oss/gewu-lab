/**
 * Converts a visible light wavelength (380nm - 780nm) to an approximate sRGB hex color.
 * Lives in engines/optics to maintain strict physics/UI separation.
 */
export function wavelengthToHex(nm: number): string {
  const wl = Math.min(780, Math.max(380, nm))
  let r = 0
  let g = 0
  let b = 0

  if (wl >= 380 && wl < 440) {
    r = -(wl - 440) / (440 - 380)
    b = 1
  } else if (wl >= 440 && wl < 490) {
    g = (wl - 440) / (490 - 440)
    b = 1
  } else if (wl >= 490 && wl < 510) {
    g = 1
    b = -(wl - 510) / (510 - 490)
  } else if (wl >= 510 && wl < 580) {
    r = (wl - 510) / (580 - 510)
    g = 1
  } else if (wl >= 580 && wl < 645) {
    r = 1
    g = -(wl - 645) / (645 - 580)
  } else {
    r = 1
  }

  let factor = 1
  if (wl < 420) factor = 0.35 + (0.65 * (wl - 380)) / 40
  else if (wl > 700) factor = 0.35 + (0.65 * (780 - wl)) / 80

  const toHex = (c: number) =>
    Math.round(Math.pow(Math.max(0, c * factor), 0.8) * 255)
      .toString(16)
      .padStart(2, '0')

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}
