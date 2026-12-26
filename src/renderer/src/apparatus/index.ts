import { apparatusRegistry } from '@renderer/core/registry'
import { MECHANICS_APPARATUS } from './mechanics'
import { EXTRA_MECHANICS_APPARATUS } from './mechanics/extra'
import { ELECTRICITY_APPARATUS } from './electricity'
import { EXTRA_ELECTRICITY_APPARATUS } from './electricity/extra'
import { OPTICS_APPARATUS } from './optics'
import { EXTRA_OPTICS_APPARATUS } from './optics/extra'
import { MEASUREMENT_THERMO_APPARATUS } from './measurement'
import { EXTRA_MEASUREMENT_APPARATUS } from './measurement/extra'
import { EXTRA_THERMO_APPARATUS } from './thermo'
import { MODERN_APPARATUS } from './modern'

let registered = false

export function registerAllApparatus(): void {
  if (registered && apparatusRegistry.getAll().length > 0) return
  apparatusRegistry.registerMany([
    ...MEASUREMENT_THERMO_APPARATUS,
    ...EXTRA_MEASUREMENT_APPARATUS,
    ...MECHANICS_APPARATUS,
    ...EXTRA_MECHANICS_APPARATUS,
    ...ELECTRICITY_APPARATUS,
    ...EXTRA_ELECTRICITY_APPARATUS,
    ...OPTICS_APPARATUS,
    ...EXTRA_OPTICS_APPARATUS,
    ...EXTRA_THERMO_APPARATUS,
    ...MODERN_APPARATUS
  ])
  registered = true
}

export {
  MECHANICS_APPARATUS,
  EXTRA_MECHANICS_APPARATUS,
  ELECTRICITY_APPARATUS,
  EXTRA_ELECTRICITY_APPARATUS,
  OPTICS_APPARATUS,
  EXTRA_OPTICS_APPARATUS,
  MEASUREMENT_THERMO_APPARATUS,
  EXTRA_MEASUREMENT_APPARATUS,
  EXTRA_THERMO_APPARATUS,
  MODERN_APPARATUS
}
