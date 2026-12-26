import { useMemo } from 'react'
import type { ApparatusInstance, Connection } from '@renderer/core/types'
import { useLabStore } from '@renderer/store/useLabStore'
import { solveScenePhysics, type CombinedSimulationSnapshot } from './index'

let cachedApparatus: ApparatusInstance[] | null = null
let cachedConnections: Connection[] | null = null
let cachedSnapshot: CombinedSimulationSnapshot | null = null

/**
 * Shared single-pass physics selector: guarantees solveScenePhysics (hanging + MNA + optics)
 * executes at most ONCE per (apparatus, connections) state revision across all mounted views.
 */
export function getSharedScenePhysics(
  apparatus: ApparatusInstance[],
  connections: Connection[]
): CombinedSimulationSnapshot {
  if (
    cachedSnapshot &&
    cachedApparatus === apparatus &&
    cachedConnections === connections
  ) {
    return cachedSnapshot
  }
  cachedApparatus = apparatus
  cachedConnections = connections
  cachedSnapshot = solveScenePhysics(apparatus, connections)
  return cachedSnapshot
}

export function useScenePhysics(): CombinedSimulationSnapshot {
  const apparatus = useLabStore((s) => s.apparatus)
  const connections = useLabStore((s) => s.connections)
  return useMemo(() => getSharedScenePhysics(apparatus, connections), [apparatus, connections])
}
