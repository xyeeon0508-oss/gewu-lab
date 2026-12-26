import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('react-konva', () => ({}))

import { apparatusRegistry } from '@renderer/core/registry'
import { registerAllApparatus } from '@renderer/apparatus'
import { findFreeBenchSpot } from '@renderer/core/placement'
import { getApparatusDimensions, type ApparatusInstance } from '@renderer/core/types'

describe('AABB Non-Overlapping Bench Placement', () => {
  beforeAll(() => {
    registerAllApparatus()
  })

  it('places 18 apparatus rapidly without any bounding-box overlaps (past #13+)', () => {
    const placed: ApparatusInstance[] = []
    const types = [
      'dc-power-supply',
      'slide-rheostat',
      'ammeter',
      'voltmeter',
      'fixed-resistor',
      'spst-switch',
      'light-bulb',
      'hooked-weight',
      'retort-stand'
    ]

    for (let i = 0; i < 18; i++) {
      const type = types[i % types.length]
      const def = apparatusRegistry.get(type)!
      const spot = findFreeBenchSpot(def, placed, { gridStep: 20 })
      const inst = apparatusRegistry.createInstance(type, spot.x, spot.y, { id: `p_${i}` })
      placed.push(inst)
    }

    // Check every pair has non-overlapping footprints
    for (let i = 0; i < placed.length; i++) {
      const a = placed[i]
      const da = apparatusRegistry.get(a.type)!
      for (let j = i + 1; j < placed.length; j++) {
        const b = placed[j]
        const db = apparatusRegistry.get(b.type)!
        const overlapX = Math.abs(a.x - b.x) < (da.width + db.width) / 2
        const overlapY = Math.abs(a.y - b.y) < (da.height + db.height) / 2
        expect(overlapX && overlapY).toBe(false)
      }
    }
  })

  it('reports dynamic dimensions for resized optical apparatus and avoids overlapping them', () => {
    const blockDef = apparatusRegistry.get('glass-block')!
    const lensDef = apparatusRegistry.get('convex-lens')!

    const bigBlock = apparatusRegistry.createInstance('glass-block', 0, 0, {
      id: 'big_block',
      params: { widthCm: 22, depthCm: 12, heightCm: 9 }
    })
    expect(getApparatusDimensions(blockDef, bigBlock)).toEqual({
      width: 220,
      height: 120,
      heightZ: 90
    })

    const bigLens = apparatusRegistry.createInstance('convex-lens', 0, 0, {
      id: 'big_lens',
      params: { diameterCm: 12 }
    })
    const lensDims = getApparatusDimensions(lensDef, bigLens)
    expect(lensDims.height).toBeGreaterThan(120)
    expect(lensDims.heightZ).toBeGreaterThan(120)

    const spot = findFreeBenchSpot(lensDef, [bigBlock], { gridStep: 20 })
    const overlapX = Math.abs(spot.x - bigBlock.x) < (220 + lensDef.width) / 2
    const overlapY = Math.abs(spot.y - bigBlock.y) < (120 + lensDef.height) / 2
    expect(overlapX && overlapY).toBe(false)
  })
})
