import { describe, expect, it, vi } from 'vitest'

vi.mock('react-konva', () => ({}))

import { traceOpticalRays } from '@renderer/engines/optics/raytracer'
import { PRESET_GLASS_REFRACTION } from '@renderer/presets'
import type { ApparatusInstance } from '@renderer/core/types'

describe('Geometric Optics Snell Law Ray Tracer', () => {
  it('refracts a 30° laser ray through a rectangular glass block obeying n1 sinθ1 = n2 sinθ2', () => {
    const items: ApparatusInstance[] = [
      {
        id: 'l1',
        type: 'laser-pointer',
        x: -200,
        y: -115,
        z: 0,
        rotation: 30,
        params: { wavelengthNm: 650, beamOn: true }
      },
      {
        id: 'g1',
        type: 'glass-block',
        x: 0,
        y: 0,
        z: 0,
        rotation: 0,
        params: { refractiveIndex: 1.5 }
      }
    ]

    const [trace] = traceOpticalRays(items)
    expect(trace.segments.length).toBeGreaterThanOrEqual(3)
    expect(trace.lastIncidenceDeg).toBeDefined()
    expect(trace.lastRefractionDeg).toBeDefined()

    // Snell's law: sin(θ1) / sin(θ2) = 1.50
    const sin1 = Math.sin((trace.lastIncidenceDeg! * Math.PI) / 180)
    const sin2 = Math.sin((trace.lastRefractionDeg! * Math.PI) / 180)
    expect(sin1 / sin2).toBeCloseTo(1.5, 2)

    // Exit ray after parallel-sided glass block must stay parallel to incident ray
    const segIn = trace.segments[0]
    const segOut = trace.segments[2]
    const inDir = Math.atan2(segIn.to.y - segIn.from.y, segIn.to.x - segIn.from.x)
    const outDir = Math.atan2(segOut.to.y - segOut.from.y, segOut.to.x - segOut.from.x)
    expect(Math.abs(inDir - outDir)).toBeLessThan(0.02)
  })

  it('traces refracted segments cleanly on the built-in glass refraction preset', () => {
    const traces = traceOpticalRays(PRESET_GLASS_REFRACTION.apparatus)
    expect(traces).toHaveLength(1)
    expect(traces[0].segments.length).toBeGreaterThanOrEqual(3)
    expect(traces[0].lastIncidenceDeg).toBeGreaterThan(10)
    expect(traces[0].lastRefractionDeg).toBeLessThan(traces[0].lastIncidenceDeg!)
  })

  it('reflects a ray off a plane mirror at 45° by 90° and traces through a semicircular glass block', () => {
    const mirrorItems: ApparatusInstance[] = [
      { id: 'l1', type: 'laser-pointer', x: -160, y: 0, z: 0, rotation: 0, params: { wavelengthNm: 650, beamOn: true } },
      { id: 'm1', type: 'plane-mirror', x: 0, y: 0, z: 0, rotation: 45, params: {} }
    ]
    const [mTrace] = traceOpticalRays(mirrorItems)
    expect(mTrace.segments.length).toBeGreaterThanOrEqual(2)
    const segOut = mTrace.segments[1]
    // Horizontal ray hitting a 45°-tilted mirror reflects vertically (dx ≈ 0)
    expect(Math.abs(segOut.to.x - segOut.from.x)).toBeLessThan(5)
    expect(Math.abs(segOut.to.y - segOut.from.y)).toBeGreaterThan(50)

    const semiItems: ApparatusInstance[] = [
      { id: 'l2', type: 'laser-pointer', x: -180, y: -90, z: 0, rotation: 25, params: { wavelengthNm: 532, beamOn: true } },
      { id: 's1', type: 'semicircle-glass', x: 0, y: 0, z: 0, rotation: 0, params: { refractiveIndex: 1.52 } }
    ]
    const [sTrace] = traceOpticalRays(semiItems)
    expect(sTrace.segments.length).toBeGreaterThanOrEqual(2)
  })

  it('scales glass block lateral ray displacement proportionally when depthCm is resized', () => {
    const makeScene = (depthCm: number): ApparatusInstance[] => [
      {
        id: 'l1',
        type: 'laser-pointer',
        x: -160,
        y: -135,
        z: 0,
        rotation: 45,
        params: { wavelengthNm: 650, beamOn: true }
      },
      {
        id: 'g1',
        type: 'glass-block',
        x: 0,
        y: 0,
        z: 0,
        rotation: 0,
        params: { refractiveIndex: 1.5, widthCm: 20, depthCm }
      }
    ]

    const [thin] = traceOpticalRays(makeScene(4))
    const [thick] = traceOpticalRays(makeScene(10))
    expect(thin.segments.length).toBeGreaterThanOrEqual(3)
    expect(thick.segments.length).toBeGreaterThanOrEqual(3)

    // Longer path inside thicker glass block => proportionally larger travel inside segment [1]
    const len = (seg: { from: { x: number; y: number }; to: { x: number; y: number } }) =>
      Math.hypot(seg.to.x - seg.from.x, seg.to.y - seg.from.y)
    expect(len(thick.segments[1]) / len(thin.segments[1])).toBeCloseTo(10 / 4, 2)
  })

  it('focuses parallel rays at exact focal point for convex lens and respects resizable diameterCm', () => {
    // Laser emits horizontally along +X at y = +45 px (outside Ø5cm lens, inside Ø12cm lens!)
    const smallLensScene: ApparatusInstance[] = [
      { id: 'l1', type: 'laser-pointer', x: -250, y: 45, z: 0, rotation: 0, params: { wavelengthNm: 650, beamOn: true } },
      { id: 'c1', type: 'convex-lens', x: 0, y: 0, z: 0, rotation: 0, params: { focalLengthCm: 15, diameterCm: 5 } }
    ]
    const [smallTrace] = traceOpticalRays(smallLensScene)
    // Ray at y=45 misses half-aperture 25px -> passes straight through in 1 segment
    expect(smallTrace.segments).toHaveLength(1)

    const largeLensScene: ApparatusInstance[] = [
      { id: 'l1', type: 'laser-pointer', x: -250, y: 45, z: 0, rotation: 0, params: { wavelengthNm: 650, beamOn: true } },
      { id: 'c1', type: 'convex-lens', x: 0, y: 0, z: 0, rotation: 0, params: { focalLengthCm: 15, diameterCm: 12 } }
    ]
    const [largeTrace] = traceOpticalRays(largeLensScene)
    // Ray at y=45 hits Ø12cm lens (half-aperture 60px) -> bends to cross optical axis at x = +150 px (f=15cm)
    expect(largeTrace.segments.length).toBeGreaterThanOrEqual(2)
    const out = largeTrace.segments[1]
    const dx = out.to.x - out.from.x
    const dy = out.to.y - out.from.y
    const yAtFocus = out.from.y + ((150 - out.from.x) / dx) * dy
    expect(yAtFocus).toBeCloseTo(0, 1)
  })

  it('diverges parallel rays from virtual focus for concave lens and stops beams on light screen', () => {
    const items: ApparatusInstance[] = [
      { id: 'l1', type: 'laser-pointer', x: -250, y: 20, z: 0, rotation: 0, params: { wavelengthNm: 532, beamOn: true } },
      { id: 'cv1', type: 'concave-lens', x: 0, y: 0, z: 0, rotation: 0, params: { focalLengthCm: -15, diameterCm: 8 } },
      { id: 'sc1', type: 'light-screen', x: 150, y: 0, z: 0, rotation: 0, params: { widthCm: 16, heightCm: 8 } }
    ]
    const [trace] = traceOpticalRays(items)
    // Segment 0: laser -> concave lens; Segment 1: concave lens -> light screen (terminated at x ≈ 146)
    expect(trace.segments).toHaveLength(2)
    const out = trace.segments[1]
    // Diverged ray goes upward (+y) and terminates at the screen face
    expect(out.to.y).toBeGreaterThan(20)
    expect(out.to.x).toBeLessThan(155)
    const dx = out.to.x - out.from.x
    const dy = out.to.y - out.from.y
    // Backward extension passes through virtual focus (-150, 0)
    const yAtVirtualFocus = out.from.y + ((-150 - out.from.x) / dx) * dy
    expect(yAtVirtualFocus).toBeCloseTo(0, 1)
  })
})
