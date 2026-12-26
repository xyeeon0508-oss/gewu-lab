import { getSurfaceFloorZPx } from '../mechanics/dynamics'

export interface Vec3Px {
  x: number
  y: number
  z: number
}

export interface ApparatusObstacle {
  id: string
  cx: number
  cy: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  baseZ: number
  topZ: number
}

/** Build rotated world-aligned bounding box (in logical px) for an apparatus instance */
export function buildApparatusObstacle(
  id: string,
  x: number,
  y: number,
  z: number,
  widthPx: number,
  heightPx: number,
  heightZPx: number,
  rotationDeg: number
): ApparatusObstacle {
  const rad = (rotationDeg * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))
  const hw = (widthPx * cos + heightPx * sin) / 2
  const hh = (widthPx * sin + heightPx * cos) / 2
  return {
    id,
    cx: x,
    cy: y,
    minX: x - hw,
    maxX: x + hw,
    minY: y - hh,
    maxY: y + hh,
    baseZ: z,
    topZ: z + Math.max(16, heightZPx)
  }
}

/** Exact 2D slab segment vs AABB intersection test */
export function segmentIntersectsAABB2D(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): boolean {
  let tMin = 0
  let tMax = 1
  const dx = bx - ax
  const dy = by - ay

  if (Math.abs(dx) < 1e-6) {
    if (ax < minX || ax > maxX) return false
  } else {
    let t1 = (minX - ax) / dx
    let t2 = (maxX - ax) / dx
    if (t1 > t2) [t1, t2] = [t2, t1]
    tMin = Math.max(tMin, t1)
    tMax = Math.min(tMax, t2)
    if (tMin > tMax) return false
  }

  if (Math.abs(dy) < 1e-6) {
    if (ay < minY || ay > maxY) return false
  } else {
    let t1 = (minY - ay) / dy
    let t2 = (maxY - ay) / dy
    if (t1 > t2) [t1, t2] = [t2, t1]
    tMin = Math.max(tMin, t1)
    tMax = Math.min(tMax, t2)
    if (tMin > tMax) return false
  }

  return tMax >= tMin && tMax >= 0 && tMin <= 1
}

function pointInsideBox2D(x: number, y: number, obs: ApparatusObstacle, pad: number): boolean {
  return x >= obs.minX - pad && x <= obs.maxX + pad && y >= obs.minY - pad && y <= obs.maxY + pad
}

function segmentBlocked(
  a: Vec3Px,
  b: Vec3Px,
  obstacles: ApparatusObstacle[],
  pad: number
): ApparatusObstacle | null {
  let hitObs: ApparatusObstacle | null = null
  let bestDistToA = Infinity
  const minSegZ = Math.min(a.z, b.z)

  for (const obs of obstacles) {
    // Wire already passing safely above a low apparatus needs no XY detour
    if (minSegZ > obs.topZ + 8) continue
    if (
      segmentIntersectsAABB2D(
        a.x,
        a.y,
        b.x,
        b.y,
        obs.minX - pad,
        obs.maxX + pad,
        obs.minY - pad,
        obs.maxY + pad
      )
    ) {
      const dA = Math.hypot(obs.cx - a.x, obs.cy - a.y)
      if (dA < bestDistToA) {
        bestDistToA = dA
        hitObs = obs
      }
    }
  }
  return hitObs
}

/**
 * Target-aware perimeter exit point: picks the nearest apparatus edge that faces TOWARD
 * the destination rather than kicking the wire backward around its own host body.
 */
function computeSmartExitPoint(
  pt: Vec3Px,
  target: Vec3Px,
  host: ApparatusObstacle | undefined,
  marginPx: number,
  laneOffsetPx: number,
  obstacles: ApparatusObstacle[]
): Vec3Px {
  const cableZ = Math.max(getSurfaceFloorZPx(pt.x, pt.y) + 8, Math.min(pt.z - 4, 15))
  if (!host) return { x: pt.x, y: pt.y, z: cableZ }

  const dLeft = Math.max(0, pt.x - host.minX)
  const dRight = Math.max(0, host.maxX - pt.x)
  const dTop = Math.max(0, pt.y - host.minY)
  const dBottom = Math.max(0, host.maxY - pt.y)
  const minEdgeD = Math.min(dLeft, dRight, dTop, dBottom)

  const laneMag = Math.abs(laneOffsetPx)
  const candidates: Array<{ pt: Vec3Px; edgeDist: number }> = [
    {
      edgeDist: dBottom,
      pt: {
        x: pt.x + laneOffsetPx * 0.3,
        y: host.maxY + marginPx + (laneOffsetPx > 0 ? laneMag * 0.45 : 0),
        z: cableZ
      }
    },
    {
      edgeDist: dTop,
      pt: {
        x: pt.x + laneOffsetPx * 0.3,
        y: host.minY - marginPx - (laneOffsetPx < 0 ? laneMag * 0.45 : 0),
        z: cableZ
      }
    },
    {
      edgeDist: dLeft,
      pt: {
        x: host.minX - marginPx - (laneOffsetPx < 0 ? laneMag * 0.45 : 0),
        y: pt.y + laneOffsetPx * 0.3,
        z: cableZ
      }
    },
    {
      edgeDist: dRight,
      pt: {
        x: host.maxX + marginPx + (laneOffsetPx > 0 ? laneMag * 0.45 : 0),
        y: pt.y + laneOffsetPx * 0.3,
        z: cableZ
      }
    }
  ]

  let best = candidates[0].pt
  let bestScore = Infinity
  for (const c of candidates) {
    // Heavily penalize crossing deep through the host's interior to reach a far opposite wall
    const crossPenalty = c.edgeDist > minEdgeD + 18 ? (c.edgeDist - minEdgeD) * 4.5 : 0
    // Penalize exits whose direct line toward the target immediately slices back through this host
    const slicesHost = segmentIntersectsAABB2D(
      c.pt.x,
      c.pt.y,
      target.x,
      target.y,
      host.minX - 2,
      host.maxX + 2,
      host.minY - 2,
      host.maxY + 2
    )
    const insideOther = obstacles.some(
      (o) => o.id !== host.id && pointInsideBox2D(c.pt.x, c.pt.y, o, 4)
    )
    const distToTarget = Math.hypot(target.x - c.pt.x, target.y - c.pt.y)
    const score =
      c.edgeDist * 1.15 +
      distToTarget +
      crossPenalty +
      (slicesHost ? 420 : 0) +
      (insideOther ? 300 : 0)
    if (score < bestScore) {
      bestScore = score
      best = c.pt
    }
  }
  return best
}

/** Smoothly sample a low-tension centripetal Hermite spline through 3D waypoints */
function sampleCatmullRom(
  pts: Vec3Px[],
  segSubdivisions = 6
): { points: Vec3Px[]; controlSampleIndices: number[] } {
  if (pts.length <= 2) {
    return { points: pts, controlSampleIndices: pts.map((_, idx) => idx) }
  }
  const out: Vec3Px[] = []
  const controlSampleIndices: number[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    controlSampleIndices.push(out.length)
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    const steps =
      i === 0 || i === pts.length - 2 ? Math.max(3, Math.floor(segSubdivisions / 2)) : segSubdivisions
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const t2 = t * t
      const t3 = t2 * t
      // Low tension (0.22) keeps curves graceful and taut without wide ballooning loops
      const tension = 0.22
      const m1x = tension * (p2.x - p0.x)
      const m1y = tension * (p2.y - p0.y)
      const m1z = tension * (p2.z - p0.z)
      const m2x = tension * (p3.x - p1.x)
      const m2y = tension * (p3.y - p1.y)
      const m2z = tension * (p3.z - p1.z)

      const h00 = 2 * t3 - 3 * t2 + 1
      const h10 = t3 - 2 * t2 + t
      const h01 = -2 * t3 + 3 * t2
      const h11 = t3 - t2

      out.push({
        x: h00 * p1.x + h10 * m1x + h01 * p2.x + h11 * m2x,
        y: h00 * p1.y + h10 * m1y + h01 * p2.y + h11 * m2y,
        z: h00 * p1.z + h10 * m1z + h01 * p2.z + h11 * m2z
      })
    }
  }
  controlSampleIndices.push(out.length)
  out.push(pts[pts.length - 1])
  return { points: out, controlSampleIndices }
}

/**
 * Pure 3D obstacle-avoiding electrical banana-lead wire router.
 * Produces short, natural, taut bench cables that:
 * 1. Exit each host terminal on the perimeter face toward the destination (no backward loops).
 * 2. Hug closely around intermediate apparatus corners with tight clearance + string-pulling.
 * 3. Guarantee zero mesh clipping and never dip beneath the tabletop.
 */
export function routeElectricalWire3D(
  startPx: Vec3Px,
  endPx: Vec3Px,
  fromAppId: string,
  toAppId: string,
  obstacles: ApparatusObstacle[],
  laneOffsetPx = 0
): Vec3Px[] {
  const fromObs = obstacles.find((o) => o.id === fromAppId)
  const toObs = obstacles.find((o) => o.id === toAppId)
  const directDist = Math.hypot(endPx.x - startPx.x, endPx.y - startPx.y)

  const startLift: Vec3Px = { x: startPx.x, y: startPx.y, z: startPx.z + 13 }
  const endLift: Vec3Px = { x: endPx.x, y: endPx.y, z: endPx.z + 13 }

  // Short direct hop between adjacent terminals: simple graceful arch above both binding posts
  if (directDist < 68) {
    const midZ = Math.max(startLift.z, endLift.z) + 10
    const { points, controlSampleIndices } = sampleCatmullRom(
      [
        startPx,
        startLift,
        { x: (startPx.x + endPx.x) / 2, y: (startPx.y + endPx.y) / 2, z: midZ },
        endLift,
        endPx
      ],
      5
    )
    return enforceCollisionSafety(
      points,
      controlSampleIndices[1] ?? 3,
      controlSampleIndices[3] ?? Math.max(0, points.length - 4),
      fromAppId,
      toAppId,
      obstacles
    )
  }

  // Tight perimeter exit (10px clearance outside host chassis; wire radius is only ~1.8px)
  const exitMargin = 10
  const startOut = computeSmartExitPoint(startPx, endPx, fromObs, exitMargin, laneOffsetPx, obstacles)
  const endOut = computeSmartExitPoint(endPx, startPx, toObs, exitMargin, -laneOffsetPx, obstacles)

  const pad = 5
  let run: Vec3Px[] = [startOut, endOut]

  for (let pass = 0; pass < 3; pass++) {
    let inserted = false
    const nextRun: Vec3Px[] = [run[0]]

    for (let i = 0; i < run.length - 1; i++) {
      const a = run[i]
      const b = run[i + 1]
      const segLen = Math.hypot(b.x - a.x, b.y - a.y)
      if (segLen < 8) {
        nextRun.push(b)
        continue
      }

      const hitObs = segmentBlocked(a, b, obstacles, pad)
      if (hitObs) {
        const clearance = pad + 5.5 + Math.abs(laneOffsetPx) * 0.3
        const midX = (a.x + b.x) / 2
        const midY = (a.y + b.y) / 2
        const baseCableZ = Math.max(getSurfaceFloorZPx(midX, midY) + 8, Math.min(a.z, b.z))

        // Prefer tight tangent corners first, plus side midpoints as fallback
        const candidates: Vec3Px[] = [
          { x: hitObs.minX - clearance, y: hitObs.maxY + clearance, z: baseCableZ },
          { x: hitObs.maxX + clearance, y: hitObs.maxY + clearance, z: baseCableZ },
          { x: hitObs.minX - clearance, y: hitObs.minY - clearance, z: baseCableZ },
          { x: hitObs.maxX + clearance, y: hitObs.minY - clearance, z: baseCableZ },
          { x: hitObs.cx, y: hitObs.maxY + clearance, z: baseCableZ },
          { x: hitObs.cx, y: hitObs.minY - clearance, z: baseCableZ },
          { x: hitObs.minX - clearance, y: hitObs.cy, z: baseCableZ },
          { x: hitObs.maxX + clearance, y: hitObs.cy, z: baseCableZ }
        ]

        let bestCand: Vec3Px | null = null
        let bestScore = Infinity
        for (const cand of candidates) {
          const insideAny = obstacles.some((o) => pointInsideBox2D(cand.x, cand.y, o, pad * 0.6))
          const leg1Blocked = segmentBlocked(a, cand, obstacles, pad * 0.7) ? 140 : 0
          const leg2Blocked = segmentBlocked(cand, b, obstacles, pad * 0.7) ? 140 : 0
          const dTotal =
            Math.hypot(cand.x - a.x, cand.y - a.y) + Math.hypot(b.x - cand.x, b.y - cand.y)
          const score = dTotal + (insideAny ? 900 : 0) + leg1Blocked + leg2Blocked
          if (score < bestScore) {
            bestScore = score
            bestCand = cand
          }
        }

        // Go tightly around if reasonably direct; otherwise arch cleanly over topZ
        if (bestCand && bestScore < segLen * 1.9 + 150) {
          nextRun.push(bestCand)
        } else {
          nextRun.push({ x: hitObs.cx, y: hitObs.cy, z: hitObs.topZ + 18 })
        }
        inserted = true
      }

      nextRun.push(b)
    }

    run = nextRun
    if (!inserted) break
  }

  // String-pulling pass: prune any redundant bend when direct line-of-sight is obstacle-free
  if (run.length > 2) {
    const simplified: Vec3Px[] = [run[0]]
    let idx = 0
    while (idx < run.length - 1) {
      let nextIdx = idx + 1
      for (let far = run.length - 1; far > idx + 1; far--) {
        if (!segmentBlocked(run[idx], run[far], obstacles, pad)) {
          nextIdx = far
          break
        }
      }
      simplified.push(run[nextIdx])
      idx = nextIdx
    }
    run = simplified
  }

  // Deduplicate very close consecutive points while tracking exact exit/entry control indices
  const rawControl = [startPx, startLift, ...run, endLift, endPx]
  const deduped: Vec3Px[] = []
  let startOutCtrlIdx = 2
  let endOutCtrlIdx = rawControl.length - 3
  for (let i = 0; i < rawControl.length; i++) {
    const pt = rawControl[i]
    const prev = deduped[deduped.length - 1]
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y, pt.z - prev.z) > 2.5 || i === rawControl.length - 1) {
      deduped.push(pt)
    }
    if (i === 2) startOutCtrlIdx = deduped.length - 1
    if (i === rawControl.length - 3) endOutCtrlIdx = deduped.length - 1
  }

  const { points, controlSampleIndices } = sampleCatmullRom(deduped, 6)
  const startExitIdx = controlSampleIndices[startOutCtrlIdx] ?? 6
  const endEntryIdx = controlSampleIndices[endOutCtrlIdx] ?? Math.max(0, points.length - 7)
  return enforceCollisionSafety(points, startExitIdx, endEntryIdx, fromAppId, toAppId, obstacles)
}

/** Final hard post-pass guaranteeing zero intersection with tabletop or any obstacle mesh */
function enforceCollisionSafety(
  points: Vec3Px[],
  startExitIdx: number,
  endEntryIdx: number,
  fromAppId: string,
  toAppId: string,
  obstacles: ApparatusObstacle[]
): Vec3Px[] {
  const n = points.length
  if (n <= 4) return points
  const safe = points.map((p) => ({ ...p }))

  for (let i = 2; i < n - 2; i++) {
    const pt = safe[i]
    const floorZ = getSurfaceFloorZPx(pt.x, pt.y)
    if (pt.z < floorZ + 5) pt.z = floorZ + 5

    for (const obs of obstacles) {
      // Allow the terminal's own clean exit/entry lead from binding post to perimeter exit without false vertical spikes
      if (obs.id === fromAppId && i <= startExitIdx) continue
      if (obs.id === toAppId && i >= endEntryIdx) continue

      if (pointInsideBox2D(pt.x, pt.y, obs, 2.5) && pt.z < obs.topZ + 8) {
        pt.z = Math.max(pt.z, obs.topZ + 11)
      }
    }
  }

  // Mild 1-pass Z smoothing on interior points so any safety lift transitions gracefully
  const smoothed = safe.map((p) => ({ ...p }))
  for (let i = 3; i < n - 3; i++) {
    smoothed[i].z = Math.max(
      safe[i].z,
      (safe[i - 1].z + safe[i].z * 2 + safe[i + 1].z) / 4
    )
  }
  return smoothed
}
