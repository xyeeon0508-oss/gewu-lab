import type { ApparatusInstance, Connection, PortDefinition } from '@renderer/core/types'
import { apparatusRegistry, type ApparatusRegistry } from '@renderer/core/registry'
import { getSurfaceFloorZPx } from './dynamics'

/** Standard textbook gravity acceleration (m/s^2) */
export const DEFAULT_GRAVITY = 9.8

/** Scale: 1000 logical px = 1.0 meter (10 px = 1 cm, 100 px = 10 cm = 1 Three.js unit) */
export const PX_PER_METER = 1000

export interface HangingResolvedItem {
  id: string
  /** Resolved world position in logical px (10px = 1cm) */
  x: number
  y: number
  z: number
  /** Parent connection id if currently hanging from an overhead hook */
  parentConnectionId: string | null
  parentApparatusId: string | null
  /** Total suspended mass hanging BELOW this apparatus (kg) */
  suspendedMassKg: number
  /** Own mass of this apparatus (kg) */
  ownMassKg: number
  /** Downward tension force acting on the bottom hook (N) */
  tensionN: number
  /** Spring elongation in logical px (10px = 1cm), non-zero for coil-spring / spring-scale */
  stretchPx: number
  /** Spring elongation in meters (m) */
  stretchM: number
  /** True if suspended apparatus bottoms out at the tabletop (z === 0) */
  grounded: boolean
}

export interface HangingSolution {
  byId: Record<string, HangingResolvedItem>
}

export function getApparatusPorts(
  instance: ApparatusInstance,
  simOutput?: Record<string, unknown>,
  registry: ApparatusRegistry = apparatusRegistry
): PortDefinition[] {
  const def = registry.get(instance.type)
  if (!def) return []
  return def.getPorts ? def.getPorts(instance, simOutput) : def.ports
}

export function portToWorldPx(
  x: number,
  y: number,
  z: number,
  rotationDeg: number,
  port: PortDefinition
): { x: number; y: number; z: number } {
  const rad = (rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const rx = port.offsetX * cos - port.offsetY * sin
  const ry = port.offsetX * sin + port.offsetY * cos
  return {
    x: x + rx,
    y: y + ry,
    z: z + (port.offsetZ ?? 0)
  }
}

function getOwnMassKg(item: ApparatusInstance): number {
  if (item.type === 'hooked-weight' || item.type === 'pendulum-bob' || item.type === 'collision-ball') {
    const g = Number(item.params.massGrams ?? 50)
    return Math.max(0, g) / 1000
  }
  if (item.type === 'lab-cart' || item.type === 'air-slider') {
    return Math.max(0, Number(item.params.massKg ?? 0.25))
  }
  if (item.type === 'pulley-block') {
    return 0.02
  }
  if (item.type === 'coil-spring' || item.type === 'spring-scale' || item.type === 'force-sensor') {
    return 0
  }
  return 0
}

function computeStretchMeters(item: ApparatusInstance, tensionN: number): number {
  if (tensionN <= 0) return 0
  if (item.type === 'coil-spring') {
    const k = Math.max(1, Number(item.params.stiffness ?? 20)) // N/m
    const maxStretchCm = Number(item.params.maxStretchCm ?? 18)
    return Math.min(maxStretchCm / 100, tensionN / k)
  }
  if (item.type === 'spring-scale') {
    const maxForceN = Math.max(1, Number(item.params.maxForce ?? 5))
    const clampedF = Math.min(maxForceN, tensionN)
    // Scale pointer travel is 6.5 cm over full range
    return (clampedF / maxForceN) * 0.065
  }
  return 0
}

/**
 * Solves mechanical hanging trees (retort stand -> spring / scale -> stacked hooked weights):
 * 1. Walks bottom-up to aggregate suspended masses & tension F = m*g.
 * 2. Computes Hooke's law elongation ΔL = F / k for every spring.
 * 3. Walks top-down to align each child's hang-child port seamlessly onto its parent's hang-parent port.
 */
export function solveMechanicalHanging(
  apparatus: ApparatusInstance[],
  connections: Connection[],
  gravity = DEFAULT_GRAVITY,
  registry: ApparatusRegistry = apparatusRegistry
): HangingSolution {
  const byIdMap = new Map<string, ApparatusInstance>()
  for (const item of apparatus) {
    byIdMap.set(item.id, item)
  }

  const parentConnOf = new Map<string, Connection>()
  const childrenOf = new Map<string, Connection[]>()

  for (const conn of connections) {
    if (conn.type !== 'mechanical') continue
    if (!byIdMap.has(conn.fromApparatusId) || !byIdMap.has(conn.toApparatusId)) continue
    if (conn.fromApparatusId === conn.toApparatusId) continue
    // Prevent duplicate parent on same child
    if (parentConnOf.has(conn.toApparatusId)) continue
    parentConnOf.set(conn.toApparatusId, conn)
    const list = childrenOf.get(conn.fromApparatusId) ?? []
    list.push(conn)
    childrenOf.set(conn.fromApparatusId, list)
  }

  // Detect & break cycles defensively
  const visitedMass = new Set<string>()
  const subtreeMass = new Map<string, number>()

  const calcSubtreeMass = (id: string, stack: Set<string>): number => {
    if (subtreeMass.has(id)) return subtreeMass.get(id)!
    if (stack.has(id)) return 0
    stack.add(id)

    const item = byIdMap.get(id)
    if (!item) return 0
    let total = getOwnMassKg(item)
    const kids = childrenOf.get(id) ?? []
    for (const c of kids) {
      total += calcSubtreeMass(c.toApparatusId, stack)
    }
    stack.delete(id)
    subtreeMass.set(id, total)
    visitedMass.add(id)
    return total
  }

  for (const item of apparatus) {
    if (!visitedMass.has(item.id)) {
      calcSubtreeMass(item.id, new Set())
    }
  }

  const result: Record<string, HangingResolvedItem> = {}
  const resolvedSet = new Set<string>()

  const resolveNode = (id: string, stack: Set<string>): HangingResolvedItem => {
    if (resolvedSet.has(id)) return result[id]
    const item = byIdMap.get(id)!
    const ownMassKg = getOwnMassKg(item)
    const totalBelowKg = Math.max(0, (subtreeMass.get(id) ?? ownMassKg) - ownMassKg)
    const tensionN = totalBelowKg * gravity
    const stretchM = computeStretchMeters(item, tensionN)
    const stretchPx = stretchM * PX_PER_METER

    const pConn = parentConnOf.get(id)
    if (!pConn || stack.has(id)) {
      const floorZ = getSurfaceFloorZPx(item.x, item.y)
      const resolvedZ = Math.max(floorZ, item.z ?? 0)
      const entry: HangingResolvedItem = {
        id,
        x: item.x,
        y: item.y,
        z: resolvedZ,
        parentConnectionId: null,
        parentApparatusId: null,
        suspendedMassKg: totalBelowKg,
        ownMassKg,
        tensionN,
        stretchPx,
        stretchM,
        grounded: resolvedZ <= floorZ + 0.01
      }
      result[id] = entry
      resolvedSet.add(id)
      return entry
    }

    stack.add(id)
    const parentResolved = resolveNode(pConn.fromApparatusId, stack)
    stack.delete(id)

    const parentItem = byIdMap.get(pConn.fromApparatusId)!
    const parentPorts = getApparatusPorts(
      parentItem,
      { stretchPx: parentResolved.stretchPx, tensionN: parentResolved.tensionN },
      registry
    )
    const parentPort = parentPorts.find((p) => p.id === pConn.fromPortId)

    const childPorts = getApparatusPorts(item, { stretchPx, tensionN }, registry)
    const childPort = childPorts.find((p) => p.id === pConn.toPortId)

    let x = item.x
    let y = item.y
    let z = item.z ?? 0

    if (parentPort && childPort) {
      const parentWorld = portToWorldPx(
        parentResolved.x,
        parentResolved.y,
        parentResolved.z,
        parentItem.rotation,
        parentPort
      )
      const childOffset = portToWorldPx(0, 0, 0, item.rotation, childPort)
      x = parentWorld.x - childOffset.x
      y = parentWorld.y - childOffset.y
      const floorZ = getSurfaceFloorZPx(x, y)
      z = Math.max(floorZ, parentWorld.z - childOffset.z)
    }

    const childFloorZ = getSurfaceFloorZPx(x, y)
    const entry: HangingResolvedItem = {
      id,
      x,
      y,
      z,
      parentConnectionId: pConn.id,
      parentApparatusId: pConn.fromApparatusId,
      suspendedMassKg: totalBelowKg,
      ownMassKg,
      tensionN,
      stretchPx,
      stretchM,
      grounded: z <= childFloorZ + 0.01
    }
    result[id] = entry
    resolvedSet.add(id)
    return entry
  }

  for (const item of apparatus) {
    resolveNode(item.id, new Set())
  }

  return { byId: result }
}

export interface SnapCandidate {
  parentApparatusId: string
  parentPortId: string
  childPortId: string
  /** Target world hook position in logical px */
  worldX: number
  worldY: number
  worldZ: number
  distancePx: number
}

function isDescendant(
  potentialChildId: string,
  ancestorId: string,
  connections: Connection[]
): boolean {
  const queue = [ancestorId]
  const seen = new Set<string>()
  while (queue.length > 0) {
    const cur = queue.shift()!
    if (cur === potentialChildId) return true
    if (seen.has(cur)) continue
    seen.add(cur)
    for (const c of connections) {
      if (c.type === 'mechanical' && c.fromApparatusId === cur) {
        queue.push(c.toApparatusId)
      }
    }
  }
  return false
}

export interface AvailableHangParent {
  parentApparatusId: string
  parentPortId: string
  parentName: string
  portLabel: string
  worldX: number
  worldY: number
  worldZ: number
}

/**
 * Lists ALL free mechanical hang-parent hooks available for a dragged or selected child apparatus,
 * so Workbench3D can draw breathing indicator rings on every valid hook target.
 */
export function listAvailableHangParents(
  childItem: ApparatusInstance,
  apparatus: ApparatusInstance[],
  connections: Connection[],
  solution: HangingSolution,
  registry: ApparatusRegistry = apparatusRegistry
): AvailableHangParent[] {
  const childResolved = solution.byId[childItem.id]
  const childPorts = getApparatusPorts(
    childItem,
    childResolved ? { stretchPx: childResolved.stretchPx } : undefined,
    registry
  )
  const childHook = childPorts.find((p) => p.type === 'mechanical' && p.hangRole === 'child')
  if (!childHook) return []

  const occupiedParentPorts = new Set<string>()
  for (const c of connections) {
    if (c.type === 'mechanical' && c.toApparatusId !== childItem.id) {
      occupiedParentPorts.add(`${c.fromApparatusId}:${c.fromPortId}`)
    }
  }

  const parents: AvailableHangParent[] = []
  for (const candidate of apparatus) {
    if (candidate.id === childItem.id) continue
    if (isDescendant(candidate.id, childItem.id, connections)) continue

    const candResolved = solution.byId[candidate.id]
    const cx = candResolved ? candResolved.x : candidate.x
    const cy = candResolved ? candResolved.y : candidate.y
    const cz = candResolved ? candResolved.z : candidate.z
    const candDef = registry.get(candidate.type)
    const candPorts = getApparatusPorts(
      candidate,
      candResolved
        ? { stretchPx: candResolved.stretchPx, tensionN: candResolved.tensionN }
        : undefined,
      registry
    )

    for (const port of candPorts) {
      if (port.type !== 'mechanical' || port.hangRole !== 'parent') continue
      if (occupiedParentPorts.has(`${candidate.id}:${port.id}`)) continue
      const pWorld = portToWorldPx(cx, cy, cz, candidate.rotation, port)
      parents.push({
        parentApparatusId: candidate.id,
        parentPortId: port.id,
        parentName: candidate.label || candDef?.name || candidate.type,
        portLabel: port.label,
        worldX: pWorld.x,
        worldY: pWorld.y,
        worldZ: pWorld.z
      })
    }
  }
  return parents
}

/**
 * Finds the nearest free mechanical parent hook anywhere on the bench (used by Inspector "挂到最近挂钩").
 */
export function findNearestHangParentAny(
  childItem: ApparatusInstance,
  apparatus: ApparatusInstance[],
  connections: Connection[],
  solution: HangingSolution,
  registry: ApparatusRegistry = apparatusRegistry
): (SnapCandidate & { parentName: string; portLabel: string }) | null {
  const childResolved = solution.byId[childItem.id]
  const childPorts = getApparatusPorts(
    childItem,
    childResolved ? { stretchPx: childResolved.stretchPx } : undefined,
    registry
  )
  const childHook = childPorts.find((p) => p.type === 'mechanical' && p.hangRole === 'child')
  if (!childHook) return null

  const cx = childResolved ? childResolved.x : childItem.x
  const cy = childResolved ? childResolved.y : childItem.y
  const cz = childResolved ? childResolved.z : childItem.z
  const childWorld = portToWorldPx(cx, cy, cz, childItem.rotation, childHook)

  const parents = listAvailableHangParents(childItem, apparatus, connections, solution, registry)
  let best: (SnapCandidate & { parentName: string; portLabel: string }) | null = null

  for (const p of parents) {
    const dist = Math.hypot(childWorld.x - p.worldX, childWorld.y - p.worldY, (childWorld.z - p.worldZ) * 0.4)
    if (!best || dist < best.distancePx) {
      best = {
        parentApparatusId: p.parentApparatusId,
        parentPortId: p.parentPortId,
        childPortId: childHook.id,
        parentName: p.parentName,
        portLabel: p.portLabel,
        worldX: p.worldX,
        worldY: p.worldY,
        worldZ: p.worldZ,
        distancePx: dist
      }
    }
  }
  return best
}

/**
 * Finds the nearest free mechanical parent hook within snapRadiusPx (default 95px; horizontal tolerance 80px).
 */
export function findNearestHangSnap(
  draggedItem: ApparatusInstance,
  dragPos: { x: number; y: number; z: number },
  apparatus: ApparatusInstance[],
  connections: Connection[],
  solution: HangingSolution,
  snapRadiusPx = 95,
  registry: ApparatusRegistry = apparatusRegistry
): SnapCandidate | null {
  const draggedResolved = solution.byId[draggedItem.id]
  const childPorts = getApparatusPorts(
    draggedItem,
    draggedResolved ? { stretchPx: draggedResolved.stretchPx } : undefined,
    registry
  )
  const childHook = childPorts.find((p) => p.type === 'mechanical' && p.hangRole === 'child')
  if (!childHook) return null

  const childWorld = portToWorldPx(dragPos.x, dragPos.y, dragPos.z, draggedItem.rotation, childHook)
  const parents = listAvailableHangParents(draggedItem, apparatus, connections, solution, registry)

  let best: SnapCandidate | null = null

  for (const p of parents) {
    const dx = childWorld.x - p.worldX
    const dy = childWorld.y - p.worldY
    const dz = childWorld.z - p.worldZ
    const horizDist = Math.hypot(dx, dy)
    const dist3D = Math.hypot(dx, dy, dz)
    // Relaxed horizontal tolerance (80px) so dragging underneath an elevated hook snaps effortlessly
    const canSnap = dist3D <= snapRadiusPx || (horizDist <= 80 && p.worldZ >= 20)
    const score = Math.min(dist3D, horizDist + Math.abs(dz) * 0.12)
    if (canSnap && (!best || score < best.distancePx)) {
      best = {
        parentApparatusId: p.parentApparatusId,
        parentPortId: p.parentPortId,
        childPortId: childHook.id,
        worldX: p.worldX,
        worldY: p.worldY,
        worldZ: p.worldZ,
        distancePx: score
      }
    }
  }

  return best
}
