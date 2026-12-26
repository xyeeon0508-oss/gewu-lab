import { getApparatusDimensions, type ApparatusDefinition, type ApparatusInstance } from './types'
import { apparatusRegistry, type ApparatusRegistry } from './registry'

/** Usable tabletop bounds in logical cm-scaled px (160cm × 95cm => -740..740 × -410..410) */
export const BENCH_BOUNDS = {
  minX: -680,
  maxX: 680,
  minY: -360,
  maxY: 360
}

interface Box2D {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

function getFootprintBox(
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg: number,
  padding = 16
): Box2D {
  const rad = ((rotationDeg % 180) * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))
  const effW = width * cos + height * sin + padding * 2
  const effH = width * sin + height * cos + padding * 2
  return {
    minX: x - effW / 2,
    maxX: x + effW / 2,
    minY: y - effH / 2,
    maxY: y + effH / 2
  }
}

function boxesOverlap(a: Box2D, b: Box2D): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY
}

/**
 * Finds the nearest non-overlapping tabletop position (x, y) using AABB collision checks
 * along an expanding ring spiral so placing 13+ apparatus never piles up on the same spot.
 */
export function findFreeBenchSpot(
  def: Pick<ApparatusDefinition, 'width' | 'height'>,
  existing: ApparatusInstance[],
  options: {
    preferredX?: number
    preferredY?: number
    gridStep?: number
    padding?: number
    registry?: ApparatusRegistry
  } = {}
): { x: number; y: number } {
  const reg = options.registry ?? apparatusRegistry
  const step = Math.max(20, options.gridStep ?? 40)
  const pad = options.padding ?? 18
  const startX = Math.round((options.preferredX ?? 0) / step) * step
  const startY = Math.round((options.preferredY ?? 0) / step) * step

  // Collect AABBs of apparatus resting near tabletop (elevated hung items don't block the floor)
  const occupiedBoxes: Box2D[] = existing
    .filter((item) => (item.z ?? 0) < 25)
    .map((item) => {
      const d = reg.get(item.type)
      const dims = getApparatusDimensions(d, item)
      return getFootprintBox(item.x, item.y, dims.width, dims.height, item.rotation, pad * 0.5)
    })

  const halfW = def.width / 2
  const halfH = def.height / 2

  const isFree = (cx: number, cy: number): boolean => {
    if (
      cx - halfW < BENCH_BOUNDS.minX ||
      cx + halfW > BENCH_BOUNDS.maxX ||
      cy - halfH < BENCH_BOUNDS.minY ||
      cy + halfH > BENCH_BOUNDS.maxY
    ) {
      return false
    }
    const cand = getFootprintBox(cx, cy, def.width, def.height, 0, pad * 0.5)
    return !occupiedBoxes.some((box) => boxesOverlap(cand, box))
  }

  if (isFree(startX, startY)) {
    return { x: startX, y: startY }
  }

  // Spiral search rings (Manhattan/Chebyshev grid rings around start)
  const maxRing = 24
  for (let ring = 1; ring <= maxRing; ring++) {
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue
        const cx = startX + dx * step
        const cy = startY + dy * step
        if (isFree(cx, cy)) {
          return { x: cx, y: cy }
        }
      }
    }
  }

  // Fallback if bench is completely packed: offset cleanly without stacking identically
  const idx = existing.length
  return {
    x: Math.max(BENCH_BOUNDS.minX + halfW, Math.min(BENCH_BOUNDS.maxX - halfW, ((idx * 53) % 1000) - 500)),
    y: Math.max(BENCH_BOUNDS.minY + halfH, Math.min(BENCH_BOUNDS.maxY - halfH, ((idx * 37) % 500) - 250))
  }
}
