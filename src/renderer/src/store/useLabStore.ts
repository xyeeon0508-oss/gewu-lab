import { create } from 'zustand'
import {
  DEFAULT_SCENE_SETTINGS,
  DEFAULT_VIEWPORT,
  type ApparatusInstance,
  type Connection,
  type ParamValue,
  type SceneDocument,
  type SceneMeta,
  type SceneSettings,
  type SceneViewport,
  type SimulationSpeed,
  type SimulationStatus
} from '@renderer/core/types'
import { apparatusRegistry } from '@renderer/core/registry'
import { createEmptySceneDocument, SCENE_SCHEMA_VERSION } from '@renderer/core/serializer'

const MAX_HISTORY = 60

interface SceneSnapshot {
  apparatus: ApparatusInstance[]
  connections: Connection[]
  selectedId: string | null
}

export interface ToastMessage {
  id: number
  message: string
  tone: 'info' | 'success' | 'error'
}

export interface CameraCommand {
  kind: 'focus-apparatus' | 'inspect-front' | 'reset'
  apparatusId?: string
  seq: number
}

function cloneSnapshot(
  apparatus: ApparatusInstance[],
  connections: Connection[],
  selectedId: string | null
): SceneSnapshot {
  return {
    apparatus: apparatus.map((item) => ({ ...item, params: { ...item.params } })),
    connections: connections.map((conn) => ({
      ...conn,
      ...(conn.meta ? { meta: { ...conn.meta } } : {})
    })),
    selectedId
  }
}

function pushPast(past: SceneSnapshot[], snap: SceneSnapshot): SceneSnapshot[] {
  const next = [...past, snap]
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next
}

function snapCoord(value: number, enabled: boolean, gridSize: number): number {
  if (!enabled || gridSize <= 0) return Math.round(value)
  return Math.round(value / gridSize) * gridSize
}

export interface LabState {
  meta: SceneMeta
  filePath: string | null
  fileName: string | null
  isDirty: boolean
  settings: SceneSettings
  viewport: SceneViewport
  apparatus: ApparatusInstance[]
  connections: Connection[]
  selectedId: string | null
  selectedConnectionId: string | null
  simStatus: SimulationStatus
  simSpeed: SimulationSpeed
  simTime: number
  stepCount: number
  /** Incremented on Reset or user impulse to excite spring dynamics cleanly */
  dynamicsEpoch: number
  /** When true, dragging any piece of a wired/mounted/hung assembly moves the entire connected rig rigidly */
  groupMoveMode: boolean
  past: SceneSnapshot[]
  future: SceneSnapshot[]
  toast: ToastMessage | null
  cameraCommand: CameraCommand | null

  // Scene & apparatus mutations
  addApparatus: (type: string, x: number, y: number, z?: number) => ApparatusInstance | null
  moveApparatus: (
    id: string,
    x: number,
    y: number,
    recordHistory?: boolean,
    z?: number,
    applySnap?: boolean
  ) => void
  moveApparatusGroup: (
    updates: Array<{ id: string; x: number; y: number; z?: number }>,
    recordHistory?: boolean
  ) => void
  toggleGroupMoveMode: () => boolean
  setGroupMoveMode: (enabled: boolean) => void
  setApparatusZ: (
    id: string,
    z: number,
    recordHistory?: boolean,
    applySnap?: boolean
  ) => void
  commitHistorySnapshot: () => void
  updateApparatusParam: (
    id: string,
    key: string,
    value: ParamValue,
    recordHistory?: boolean
  ) => void
  updateApparatusProps: (
    id: string,
    patch: Partial<Pick<ApparatusInstance, 'label' | 'x' | 'y' | 'z' | 'rotation' | 'locked' | 'floating'>>
  ) => void
  toggleApparatusFloating: (id: string) => boolean
  rotateApparatus: (id: string, deltaDeg: number) => void
  duplicateApparatus: (id: string) => ApparatusInstance | null
  removeApparatus: (id: string) => void
  selectApparatus: (id: string | null) => void
  selectConnection: (id: string | null) => void
  clearCanvas: () => void

  // Connections (mechanical hanging, electrical wiring, etc.)
  connectPorts: (
    fromApparatusId: string,
    fromPortId: string,
    toApparatusId: string,
    toPortId: string,
    type: Connection['type'],
    color?: string,
    recordHistory?: boolean
  ) => Connection | null
  /** Atomically detaches child from parent hook while pinning its coordinates to its resolved 3D position */
  detachHangAtPosition: (
    childApparatusId: string,
    resolvedX: number,
    resolvedY: number,
    resolvedZ: number,
    recordHistory?: boolean
  ) => void
  disconnectHangParent: (childApparatusId: string) => void
  removeConnection: (connectionId: string) => void

  // History
  undo: () => void
  redo: () => void

  // Document lifecycle
  newScene: () => void
  loadSceneDocument: (
    doc: SceneDocument,
    fileInfo?: { filePath?: string | null; fileName?: string | null }
  ) => void
  toSceneDocument: () => SceneDocument
  markSaved: (fileInfo: { filePath?: string | null; fileName?: string | null }) => void
  setTitle: (title: string) => void

  // Settings & viewport
  updateSettings: (patch: Partial<SceneSettings>) => void
  setViewport: (viewport: SceneViewport) => void
  resetViewport: () => void
  requestFocusApparatus: (apparatusId?: string) => void
  requestInspectFront: (apparatusId?: string) => void
  requestResetCamera: () => void

  // Simulation controls
  setSimStatus: (status: SimulationStatus) => void
  toggleSimRunning: () => void
  setSimSpeed: (speed: SimulationSpeed) => void
  stepSimulation: (dtSeconds?: number) => void
  resetSimulation: () => void

  // Feedback
  showToast: (message: string, tone?: 'info' | 'success' | 'error') => void
  clearToast: () => void
}

let toastSeq = 0
let cameraCommandSeq = 0

function createInitialData() {
  const empty = createEmptySceneDocument('未命名实验')
  return {
    meta: empty.meta,
    filePath: null as string | null,
    fileName: null as string | null,
    isDirty: false,
    settings: { ...DEFAULT_SCENE_SETTINGS },
    viewport: { ...DEFAULT_VIEWPORT },
    apparatus: [] as ApparatusInstance[],
    connections: [] as Connection[],
    selectedId: null as string | null,
    selectedConnectionId: null as string | null,
    simStatus: 'idle' as SimulationStatus,
    simSpeed: 1 as SimulationSpeed,
    simTime: 0,
    stepCount: 0,
    dynamicsEpoch: 0,
    groupMoveMode: false,
    past: [] as SceneSnapshot[],
    future: [] as SceneSnapshot[],
    toast: null as ToastMessage | null,
    cameraCommand: null as CameraCommand | null
  }
}

export const useLabStore = create<LabState>((set, get) => ({
  ...createInitialData(),

  addApparatus: (type, x, y, z = 0) => {
    if (!apparatusRegistry.has(type)) return null
    const state = get()
    const snappedX = snapCoord(x, state.settings.gridSnap, state.settings.gridSize)
    const snappedY = snapCoord(y, state.settings.gridSnap, state.settings.gridSize)
    const clampedZ = Math.max(-780, Math.round(z))
    const instance = apparatusRegistry.createInstance(type, snappedX, snappedY, { z: clampedZ })
    const snap = cloneSnapshot(state.apparatus, state.connections, state.selectedId)

    set({
      apparatus: [...state.apparatus, instance],
      selectedId: instance.id,
      isDirty: true,
      past: pushPast(state.past, snap),
      future: []
    })
    return instance
  },

  commitHistorySnapshot: () => {
    const state = get()
    const snap = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      past: pushPast(state.past, snap),
      future: []
    })
  },

  moveApparatus: (id, x, y, recordHistory = false, z, applySnap = false) => {
    const state = get()
    const target = state.apparatus.find((item) => item.id === id)
    if (!target || target.locked) return

    const snappedX = applySnap
      ? snapCoord(x, state.settings.gridSnap, Math.min(10, state.settings.gridSize))
      : Math.round(x * 10) / 10
    const snappedY = applySnap
      ? snapCoord(y, state.settings.gridSnap, Math.min(10, state.settings.gridSize))
      : Math.round(y * 10) / 10
    const nextZ = z !== undefined ? Math.max(-780, Math.round(z * 10) / 10) : target.z
    if (target.x === snappedX && target.y === snappedY && target.z === nextZ) return

    const past = recordHistory
      ? pushPast(state.past, cloneSnapshot(state.apparatus, state.connections, state.selectedId))
      : state.past

    set({
      apparatus: state.apparatus.map((item) =>
        item.id === id ? { ...item, x: snappedX, y: snappedY, z: nextZ } : item
      ),
      isDirty: true,
      past,
      ...(recordHistory ? { future: [] } : {})
    })
  },

  moveApparatusGroup: (updates, recordHistory = false) => {
    if (updates.length === 0) return
    const state = get()
    const patchMap = new Map<string, { x: number; y: number; z?: number }>()
    for (const u of updates) {
      patchMap.set(u.id, {
        x: Math.round(u.x * 10) / 10,
        y: Math.round(u.y * 10) / 10,
        ...(u.z !== undefined ? { z: Math.max(-780, Math.min(600, Math.round(u.z * 10) / 10)) } : {})
      })
    }

    let changed = false
    const nextApparatus = state.apparatus.map((item) => {
      if (item.locked) return item
      const p = patchMap.get(item.id)
      if (!p) return item
      const nz = p.z !== undefined ? p.z : item.z
      if (item.x === p.x && item.y === p.y && item.z === nz) return item
      changed = true
      return { ...item, x: p.x, y: p.y, z: nz }
    })
    if (!changed) return

    const past = recordHistory
      ? pushPast(state.past, cloneSnapshot(state.apparatus, state.connections, state.selectedId))
      : state.past

    set({
      apparatus: nextApparatus,
      isDirty: true,
      past,
      ...(recordHistory ? { future: [] } : {})
    })
  },

  toggleGroupMoveMode: () => {
    const next = !get().groupMoveMode
    set({ groupMoveMode: next })
    return next
  },

  setGroupMoveMode: (enabled) => set({ groupMoveMode: enabled }),

  setApparatusZ: (id, z, recordHistory = false, applySnap = false) => {
    const state = get()
    const target = state.apparatus.find((item) => item.id === id)
    if (!target || target.locked) return

    const snappedZ = applySnap && state.settings.gridSnap
      ? Math.max(-780, Math.min(600, Math.round(z / 10) * 10))
      : Math.max(-780, Math.min(600, Math.round(z * 10) / 10))
    if (target.z === snappedZ) return

    const past = recordHistory
      ? pushPast(state.past, cloneSnapshot(state.apparatus, state.connections, state.selectedId))
      : state.past

    set({
      apparatus: state.apparatus.map((item) =>
        item.id === id ? { ...item, z: snappedZ } : item
      ),
      isDirty: true,
      past,
      ...(recordHistory ? { future: [] } : {})
    })
  },

  updateApparatusParam: (id, key, value, recordHistory = true) => {
    const state = get()
    const target = state.apparatus.find((item) => item.id === id)
    if (!target || target.params[key] === value) return

    const past = recordHistory
      ? pushPast(state.past, cloneSnapshot(state.apparatus, state.connections, state.selectedId))
      : state.past
    set({
      apparatus: state.apparatus.map((item) =>
        item.id === id ? { ...item, params: { ...item.params, [key]: value } } : item
      ),
      isDirty: true,
      past,
      ...(recordHistory ? { future: [] } : {})
    })
  },

  updateApparatusProps: (id, patch) => {
    const state = get()
    const target = state.apparatus.find((item) => item.id === id)
    if (!target) return

    const snap = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      apparatus: state.apparatus.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      isDirty: true,
      past: pushPast(state.past, snap),
      future: []
    })
  },

  toggleApparatusFloating: (id) => {
    const state = get()
    const target = state.apparatus.find((item) => item.id === id)
    if (!target) return false
    const nextFloating = !target.floating
    const snap = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      apparatus: state.apparatus.map((item) =>
        item.id === id ? { ...item, floating: nextFloating } : item
      ),
      isDirty: true,
      past: pushPast(state.past, snap),
      future: []
    })
    return nextFloating
  },

  rotateApparatus: (id, deltaDeg) => {
    const state = get()
    const target = state.apparatus.find((item) => item.id === id)
    if (!target || target.locked) return

    const nextRot = ((target.rotation + deltaDeg) % 360 + 360) % 360
    const snap = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      apparatus: state.apparatus.map((item) =>
        item.id === id ? { ...item, rotation: nextRot } : item
      ),
      isDirty: true,
      past: pushPast(state.past, snap),
      future: []
    })
  },

  duplicateApparatus: (id) => {
    const state = get()
    const target = state.apparatus.find((item) => item.id === id)
    if (!target || !apparatusRegistry.has(target.type)) return null

    const copy = apparatusRegistry.createInstance(target.type, target.x + 40, target.y + 40, {
      label: target.label,
      z: target.z,
      rotation: target.rotation,
      floating: target.floating,
      params: { ...target.params }
    })
    const snap = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      apparatus: [...state.apparatus, copy],
      selectedId: copy.id,
      isDirty: true,
      past: pushPast(state.past, snap),
      future: []
    })
    return copy
  },

  removeApparatus: (id) => {
    const state = get()
    if (!state.apparatus.some((item) => item.id === id)) return

    const snap = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      apparatus: state.apparatus.filter((item) => item.id !== id),
      connections: state.connections.filter(
        (conn) => conn.fromApparatusId !== id && conn.toApparatusId !== id
      ),
      selectedId: state.selectedId === id ? null : state.selectedId,
      isDirty: true,
      past: pushPast(state.past, snap),
      future: []
    })
  },

  selectApparatus: (id) => set({ selectedId: id, ...(id ? { selectedConnectionId: null } : {}) }),

  selectConnection: (id) => set({ selectedConnectionId: id, ...(id ? { selectedId: null } : {}) }),

  connectPorts: (
    fromApparatusId,
    fromPortId,
    toApparatusId,
    toPortId,
    type,
    color,
    recordHistory = true
  ) => {
    if (fromApparatusId === toApparatusId) return null
    const state = get()
    const filtered =
      type === 'mechanical'
        ? state.connections.filter(
            (c) =>
              !(c.type === 'mechanical' && c.toApparatusId === toApparatusId && c.toPortId === toPortId) &&
              !(c.type === 'mechanical' && c.fromApparatusId === fromApparatusId && c.fromPortId === fromPortId)
          )
        : state.connections

    const dup = filtered.some(
      (c) =>
        (c.fromApparatusId === fromApparatusId &&
          c.fromPortId === fromPortId &&
          c.toApparatusId === toApparatusId &&
          c.toPortId === toPortId) ||
        (type === 'electrical' &&
          c.fromApparatusId === toApparatusId &&
          c.fromPortId === toPortId &&
          c.toApparatusId === fromApparatusId &&
          c.toPortId === fromPortId)
    )
    if (dup) return null

    const conn: Connection = {
      id: `conn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      fromApparatusId,
      fromPortId,
      toApparatusId,
      toPortId,
      type,
      ...(color ? { color } : {})
    }
    const past = recordHistory
      ? pushPast(state.past, cloneSnapshot(state.apparatus, state.connections, state.selectedId))
      : state.past
    set({
      connections: [...filtered, conn],
      isDirty: true,
      past,
      ...(recordHistory ? { future: [] } : {})
    })
    return conn
  },

  detachHangAtPosition: (childApparatusId, resolvedX, resolvedY, resolvedZ, recordHistory = false) => {
    const state = get()
    const hasParent = state.connections.some(
      (c) => c.type === 'mechanical' && c.toApparatusId === childApparatusId
    )
    if (!hasParent) return
    const past = recordHistory
      ? pushPast(state.past, cloneSnapshot(state.apparatus, state.connections, state.selectedId))
      : state.past
    set({
      apparatus: state.apparatus.map((item) =>
        item.id === childApparatusId
          ? {
              ...item,
              x: Math.round(resolvedX * 10) / 10,
              y: Math.round(resolvedY * 10) / 10,
              z: Math.max(-780, Math.round(resolvedZ * 10) / 10)
            }
          : item
      ),
      connections: state.connections.filter(
        (c) => !(c.type === 'mechanical' && c.toApparatusId === childApparatusId)
      ),
      isDirty: true,
      past,
      ...(recordHistory ? { future: [] } : {})
    })
  },

  disconnectHangParent: (childApparatusId) => {
    const state = get()
    const exists = state.connections.some(
      (c) => c.type === 'mechanical' && c.toApparatusId === childApparatusId
    )
    if (!exists) return
    const snap = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      connections: state.connections.filter(
        (c) => !(c.type === 'mechanical' && c.toApparatusId === childApparatusId)
      ),
      isDirty: true,
      past: pushPast(state.past, snap),
      future: []
    })
  },

  removeConnection: (connectionId) => {
    const state = get()
    if (!state.connections.some((c) => c.id === connectionId)) return
    const snap = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      connections: state.connections.filter((c) => c.id !== connectionId),
      selectedConnectionId:
        state.selectedConnectionId === connectionId ? null : state.selectedConnectionId,
      isDirty: true,
      past: pushPast(state.past, snap),
      future: []
    })
  },

  clearCanvas: () => {
    const state = get()
    if (state.apparatus.length === 0 && state.connections.length === 0) return
    const snap = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      apparatus: [],
      connections: [],
      selectedId: null,
      simStatus: 'idle',
      simTime: 0,
      stepCount: 0,
      isDirty: true,
      past: pushPast(state.past, snap),
      future: []
    })
  },

  undo: () => {
    const state = get()
    if (state.past.length === 0) return
    const previous = state.past[state.past.length - 1]
    const current = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      apparatus: previous.apparatus,
      connections: previous.connections,
      selectedId: previous.selectedId,
      past: state.past.slice(0, -1),
      future: [current, ...state.future].slice(0, MAX_HISTORY),
      isDirty: true
    })
  },

  redo: () => {
    const state = get()
    if (state.future.length === 0) return
    const next = state.future[0]
    const current = cloneSnapshot(state.apparatus, state.connections, state.selectedId)
    set({
      apparatus: next.apparatus,
      connections: next.connections,
      selectedId: next.selectedId,
      past: pushPast(state.past, current),
      future: state.future.slice(1),
      isDirty: true
    })
  },

  newScene: () => {
    set({
      ...createInitialData()
    })
  },

  loadSceneDocument: (doc, fileInfo) => {
    const titleFromFile = fileInfo?.fileName?.replace(/\.(gewu|json)$/i, '')
    set({
      meta: {
        ...doc.meta,
        title:
          doc.meta.title && doc.meta.title !== '未命名实验'
            ? doc.meta.title
            : titleFromFile || doc.meta.title || '未命名实验'
      },
      filePath: fileInfo?.filePath ?? null,
      fileName: fileInfo?.fileName ?? null,
      isDirty: false,
      settings: { ...DEFAULT_SCENE_SETTINGS, ...doc.settings },
      viewport: { ...DEFAULT_VIEWPORT, ...doc.viewport },
      apparatus: doc.apparatus.map((item) => ({
        ...item,
        z: item.z ?? 0,
        params: { ...item.params }
      })),
      connections: doc.connections.map((conn) => ({ ...conn })),
      selectedId: null,
      selectedConnectionId: null,
      simStatus: 'idle',
      simTime: 0,
      stepCount: 0,
      dynamicsEpoch: get().dynamicsEpoch + 1,
      past: [],
      future: []
    })
  },

  toSceneDocument: () => {
    const state = get()
    return {
      schemaVersion: SCENE_SCHEMA_VERSION,
      meta: { ...state.meta },
      settings: { ...state.settings },
      viewport: { ...state.viewport },
      apparatus: state.apparatus,
      connections: state.connections
    }
  },

  markSaved: ({ filePath, fileName }) => {
    const state = get()
    const cleanTitle = fileName ? fileName.replace(/\.(gewu|json)$/i, '') : state.meta.title
    set({
      filePath: filePath ?? state.filePath,
      fileName: fileName ?? state.fileName,
      meta: {
        ...state.meta,
        title: cleanTitle,
        updatedAt: new Date().toISOString()
      },
      isDirty: false
    })
  },

  setTitle: (title) => {
    const state = get()
    set({
      meta: { ...state.meta, title },
      isDirty: true
    })
  },

  updateSettings: (patch) => {
    const state = get()
    set({
      settings: { ...state.settings, ...patch }
    })
  },

  setViewport: (viewport) => set({ viewport }),

  resetViewport: () => set({ viewport: { ...DEFAULT_VIEWPORT } }),

  requestFocusApparatus: (apparatusId) => {
    const targetId = apparatusId ?? get().selectedId ?? undefined
    if (!targetId) return
    cameraCommandSeq += 1
    set({
      cameraCommand: { kind: 'focus-apparatus', apparatusId: targetId, seq: cameraCommandSeq }
    })
  },

  requestInspectFront: (apparatusId) => {
    const targetId = apparatusId ?? get().selectedId ?? undefined
    if (!targetId) return
    cameraCommandSeq += 1
    set({
      cameraCommand: { kind: 'inspect-front', apparatusId: targetId, seq: cameraCommandSeq }
    })
  },

  requestResetCamera: () => {
    cameraCommandSeq += 1
    set({
      cameraCommand: { kind: 'reset', seq: cameraCommandSeq }
    })
  },

  setSimStatus: (status) => set({ simStatus: status }),

  toggleSimRunning: () => {
    const current = get().simStatus
    set({ simStatus: current === 'running' ? 'paused' : 'running' })
  },

  setSimSpeed: (speed) => set({ simSpeed: speed }),

  stepSimulation: (dtSeconds = 1 / 60) => {
    const state = get()
    set({
      simTime: Number((state.simTime + dtSeconds * state.simSpeed).toFixed(4)),
      stepCount: state.stepCount + 1
    })
  },

  resetSimulation: () =>
    set((s) => ({
      simStatus: 'idle',
      simTime: 0,
      stepCount: 0,
      dynamicsEpoch: s.dynamicsEpoch + 1
    })),

  showToast: (message, tone = 'info') => {
    toastSeq += 1
    set({ toast: { id: toastSeq, message, tone } })
  },

  clearToast: () => set({ toast: null })
}))
