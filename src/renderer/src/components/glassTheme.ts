import type { GlassStyle } from '@renderer/core/types'

export function getGlassPanelClass(glassStyle: GlassStyle, darkRoom: boolean): string {
  if (darkRoom) {
    return glassStyle === 'clear' ? 'gw-glass-dark-clear' : 'gw-glass-dark-frosted'
  }
  return glassStyle === 'clear' ? 'gw-glass-clear' : 'gw-glass-frosted'
}

export function getSubcardClass(darkRoom: boolean): string {
  return darkRoom ? 'gw-subcard-dark' : 'gw-subcard'
}
