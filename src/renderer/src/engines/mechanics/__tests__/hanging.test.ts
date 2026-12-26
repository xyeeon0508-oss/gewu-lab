import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('react-konva', () => ({}))

import { apparatusRegistry } from '@renderer/core/registry'
import { registerAllApparatus } from '@renderer/apparatus'
import {
  DEFAULT_GRAVITY,
  findNearestHangParentAny,
  findNearestHangSnap,
  listAvailableHangParents,
  solveMechanicalHanging
} from '@renderer/engines/mechanics/hanging'
import type { Connection } from '@renderer/core/types'

describe('Mechanics 3D Hanging & Hooke Law Solver', () => {
  beforeAll(() => {
    registerAllApparatus()
  })

  it('registers all 19 true-scale apparatus across categories', () => {
    expect(apparatusRegistry.getAll().length).toBeGreaterThanOrEqual(19)
    expect(apparatusRegistry.has('retort-stand')).toBe(true)
    expect(apparatusRegistry.has('hooked-weight')).toBe(true)
    expect(apparatusRegistry.has('coil-spring')).toBe(true)
    expect(apparatusRegistry.has('spring-scale')).toBe(true)
  })

  it('computes exact Hooke elongation ΔL = mg/k and aligns stacked weights under retort stand', () => {
    const stand = apparatusRegistry.createInstance('retort-stand', 0, 0, {
      id: 'stand_1',
      params: { clampHeightCm: 48 }
    })
    const spring = apparatusRegistry.createInstance('coil-spring', 0, 0, {
      id: 'spring_1',
      params: { stiffness: 20, lengthCm: 12, maxStretchCm: 20 }
    })
    const w1 = apparatusRegistry.createInstance('hooked-weight', 0, 0, {
      id: 'w1',
      params: { massGrams: '100' }
    })
    const w2 = apparatusRegistry.createInstance('hooked-weight', 0, 0, {
      id: 'w2',
      params: { massGrams: '200' }
    })

    const connections: Connection[] = [
      {
        id: 'c1',
        fromApparatusId: 'stand_1',
        fromPortId: 'clamp-hook',
        toApparatusId: 'spring_1',
        toPortId: 'hook-top',
        type: 'mechanical'
      },
      {
        id: 'c2',
        fromApparatusId: 'spring_1',
        fromPortId: 'hook-bottom',
        toApparatusId: 'w1',
        toPortId: 'hook-top',
        type: 'mechanical'
      },
      {
        id: 'c3',
        fromApparatusId: 'w1',
        fromPortId: 'hook-bottom',
        toApparatusId: 'w2',
        toPortId: 'hook-top',
        type: 'mechanical'
      }
    ]

    const sol = solveMechanicalHanging([stand, spring, w1, w2], connections, DEFAULT_GRAVITY)

    // Total suspended mass = 0.1 + 0.2 = 0.3 kg => F = 0.3 * 9.8 = 2.94 N
    const springOut = sol.byId['spring_1']
    expect(springOut.tensionN).toBeCloseTo(2.94, 5)
    // ΔL = F / k = 2.94 / 20 = 0.147 m = 147 px (14.7 cm)
    expect(springOut.stretchM).toBeCloseTo(0.147, 5)
    expect(springOut.stretchPx).toBeCloseTo(147, 3)

    // Stand clamp hook is at x = +68, z = 48*10 - 12 = 468
    expect(springOut.x).toBeCloseTo(68, 3)
    // Spring length = 120 + 147 = 267 px => spring base z = 468 - 267 = 201 px
    expect(springOut.z).toBeCloseTo(201, 2)

    // w1 hangs below spring bottom hook (z = 201 + 4 = 205), w1 top hook at 58 px => w1 z = 147 px
    expect(sol.byId['w1'].x).toBeCloseTo(68, 3)
    expect(sol.byId['w1'].z).toBeCloseTo(147, 2)
    // w2 hangs below w1 bottom hook (z = 147 + 4 = 151), w2 top hook at 64 px => w2 z = 87 px
    expect(sol.byId['w2'].z).toBeCloseTo(87, 2)
    expect(sol.byId['w2'].z).toBeGreaterThan(0)
  })

  it('finds nearby retort stand hook within 80px horizontal tolerance and rejects far drops', () => {
    const stand = apparatusRegistry.createInstance('retort-stand', 0, 0, { id: 's1' })
    // Retort stand clamp hook sits at x = +68, y = 0
    const springNear = apparatusRegistry.createInstance('coil-spring', 142, 0, { id: 'sp_near' }) // dx = 74 <= 80px
    const springFar = apparatusRegistry.createInstance('coil-spring', 200, 0, { id: 'sp_far' }) // dx = 132 > 80px
    const sol = solveMechanicalHanging([stand, springNear, springFar], [])

    const snapNear = findNearestHangSnap(
      springNear,
      { x: 142, y: 0, z: 0 },
      [stand, springNear],
      [],
      sol
    )
    expect(snapNear).not.toBeNull()
    expect(snapNear!.parentApparatusId).toBe('s1')
    expect(snapNear!.parentPortId).toBe('clamp-hook')
    expect(snapNear!.childPortId).toBe('hook-top')

    const snapFar = findNearestHangSnap(
      springFar,
      { x: 200, y: 0, z: 0 },
      [stand, springFar],
      [],
      sol
    )
    expect(snapFar).toBeNull()
  })

  it('lists all available parent hooks, skips occupied ones, and locates nearest global hook', () => {
    const stand = apparatusRegistry.createInstance('retort-stand', 0, 0, { id: 's1' })
    const spring = apparatusRegistry.createInstance('coil-spring', 68, 0, { id: 'sp1' })
    const w1 = apparatusRegistry.createInstance('hooked-weight', 300, 200, { id: 'w1' })
    const conns: Connection[] = [
      {
        id: 'c1',
        fromApparatusId: 's1',
        fromPortId: 'clamp-hook',
        toApparatusId: 'sp1',
        toPortId: 'hook-top',
        type: 'mechanical'
      }
    ]
    const sol = solveMechanicalHanging([stand, spring, w1], conns)

    // stand's clamp-hook is occupied by sp1, so ONLY sp1's hook-bottom should be available for w1
    const available = listAvailableHangParents(w1, [stand, spring, w1], conns, sol)
    expect(available).toHaveLength(1)
    expect(available[0].parentApparatusId).toBe('sp1')
    expect(available[0].parentPortId).toBe('hook-bottom')

    // Even when w1 is far away on the bench, Inspector's findNearestHangParentAny finds sp1!
    const nearest = findNearestHangParentAny(w1, [stand, spring, w1], conns, sol)
    expect(nearest).not.toBeNull()
    expect(nearest!.parentApparatusId).toBe('sp1')
  })
})
