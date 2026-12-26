import {
  DEFAULT_SCENE_SETTINGS,
  DEFAULT_VIEWPORT,
  type ApparatusInstance,
  type Connection,
  type ParamValue,
  type PortType,
  type SceneDocument,
  type SceneMeta,
  type SceneSettings,
  type SceneViewport
} from './types'
import { apparatusRegistry, type ApparatusRegistry } from './registry'

export const SCENE_SCHEMA_VERSION = '1.0.0'

export class SceneDeserializeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SceneDeserializeError'
  }
}

export interface DeserializeResult {
  document: SceneDocument
  warnings: string[]
}

const VALID_PORT_TYPES = new Set<PortType>([
  'electrical',
  'mechanical',
  'optical',
  'thermal',
  'signal'
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isParamValue(value: unknown): value is ParamValue {
  return typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean'
}

export function createEmptySceneDocument(title = '未命名实验'): SceneDocument {
  const now = new Date().toISOString()
  return {
    schemaVersion: SCENE_SCHEMA_VERSION,
    meta: {
      title,
      description: '',
      createdAt: now,
      updatedAt: now
    },
    settings: { ...DEFAULT_SCENE_SETTINGS },
    viewport: { ...DEFAULT_VIEWPORT },
    apparatus: [],
    connections: []
  }
}

export function serializeScene(
  document: SceneDocument,
  registry: ApparatusRegistry = apparatusRegistry
): string {
  const now = new Date().toISOString()
  const serializedApparatus = document.apparatus.map((item) => {
    const def = registry.get(item.type)
    if (def?.serialize) {
      return def.serialize(item)
    }
    return {
      id: item.id,
      type: item.type,
      label: item.label,
      x: Number(item.x.toFixed(2)),
      y: Number(item.y.toFixed(2)),
      z: Number((item.z ?? 0).toFixed(2)),
      rotation: Number(item.rotation.toFixed(2)),
      params: { ...item.params },
      ...(item.locked ? { locked: true } : {}),
      ...(item.floating ? { floating: true } : {})
    }
  })

  const payload = {
    schemaVersion: SCENE_SCHEMA_VERSION,
    meta: {
      ...document.meta,
      updatedAt: now
    },
    settings: { ...document.settings },
    viewport: {
      x: Number(document.viewport.x.toFixed(2)),
      y: Number(document.viewport.y.toFixed(2)),
      scale: Number(document.viewport.scale.toFixed(4))
    },
    apparatus: serializedApparatus,
    connections: document.connections.map((conn) => ({ ...conn }))
  }

  return JSON.stringify(payload, null, 2)
}

export function deserializeScene(
  rawJson: string,
  registry: ApparatusRegistry = apparatusRegistry
): DeserializeResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch (err) {
    throw new SceneDeserializeError(
      `实验文件 JSON 解析失败：${err instanceof Error ? err.message : String(err)}`
    )
  }

  if (!isRecord(parsed)) {
    throw new SceneDeserializeError('实验文件根节点必须是 JSON 对象')
  }

  if (!Array.isArray(parsed.apparatus)) {
    throw new SceneDeserializeError('实验文件缺少有效的 apparatus 器材数组')
  }

  const warnings: string[] = []
  const now = new Date().toISOString()

  const rawMeta = isRecord(parsed.meta) ? parsed.meta : {}
  const meta: SceneMeta = {
    title: typeof rawMeta.title === 'string' && rawMeta.title.trim() ? rawMeta.title : '未命名实验',
    description: typeof rawMeta.description === 'string' ? rawMeta.description : '',
    createdAt: typeof rawMeta.createdAt === 'string' ? rawMeta.createdAt : now,
    updatedAt: typeof rawMeta.updatedAt === 'string' ? rawMeta.updatedAt : now
  }

  const rawSettings = isRecord(parsed.settings) ? parsed.settings : {}
  const settings: SceneSettings = {
    viewMode:
      rawSettings.viewMode === '3d' || rawSettings.viewMode === '2d'
        ? rawSettings.viewMode
        : DEFAULT_SCENE_SETTINGS.viewMode,
    verticalBoard:
      typeof rawSettings.verticalBoard === 'boolean'
        ? rawSettings.verticalBoard
        : DEFAULT_SCENE_SETTINGS.verticalBoard,
    view2DPlane:
      rawSettings.view2DPlane === 'top' || rawSettings.view2DPlane === 'front'
        ? rawSettings.view2DPlane
        : DEFAULT_SCENE_SETTINGS.view2DPlane,
    glassStyle:
      rawSettings.glassStyle === 'clear' || rawSettings.glassStyle === 'frosted'
        ? rawSettings.glassStyle
        : DEFAULT_SCENE_SETTINGS.glassStyle,
    performanceMode:
      typeof rawSettings.performanceMode === 'boolean'
        ? rawSettings.performanceMode
        : DEFAULT_SCENE_SETTINGS.performanceMode,
    gridSnap:
      typeof rawSettings.gridSnap === 'boolean'
        ? rawSettings.gridSnap
        : DEFAULT_SCENE_SETTINGS.gridSnap,
    gridSize:
      typeof rawSettings.gridSize === 'number' && rawSettings.gridSize >= 5
        ? rawSettings.gridSize
        : DEFAULT_SCENE_SETTINGS.gridSize,
    schematicMode:
      typeof rawSettings.schematicMode === 'boolean'
        ? rawSettings.schematicMode
        : DEFAULT_SCENE_SETTINGS.schematicMode,
    darkRoom:
      typeof rawSettings.darkRoom === 'boolean'
        ? rawSettings.darkRoom
        : DEFAULT_SCENE_SETTINGS.darkRoom,
    projectionMode:
      typeof rawSettings.projectionMode === 'boolean'
        ? rawSettings.projectionMode
        : DEFAULT_SCENE_SETTINGS.projectionMode,
    measurementNoise:
      typeof rawSettings.measurementNoise === 'boolean'
        ? rawSettings.measurementNoise
        : DEFAULT_SCENE_SETTINGS.measurementNoise
  }

  const rawViewport = isRecord(parsed.viewport) ? parsed.viewport : {}
  const viewport: SceneViewport = {
    x: typeof rawViewport.x === 'number' && Number.isFinite(rawViewport.x) ? rawViewport.x : 0,
    y: typeof rawViewport.y === 'number' && Number.isFinite(rawViewport.y) ? rawViewport.y : 0,
    scale:
      typeof rawViewport.scale === 'number' &&
      Number.isFinite(rawViewport.scale) &&
      rawViewport.scale >= 0.2 &&
      rawViewport.scale <= 4
        ? rawViewport.scale
        : 1
  }

  const apparatus: ApparatusInstance[] = []
  const validIds = new Set<string>()

  for (let i = 0; i < parsed.apparatus.length; i++) {
    const rawItem = parsed.apparatus[i]
    if (!isRecord(rawItem)) {
      warnings.push(`跳过第 ${i + 1} 个无效器材条目`)
      continue
    }
    const id = typeof rawItem.id === 'string' && rawItem.id.trim() ? rawItem.id : null
    const type = typeof rawItem.type === 'string' && rawItem.type.trim() ? rawItem.type : null
    if (!id || !type) {
      warnings.push(`跳过第 ${i + 1} 个缺少 id 或 type 的器材`)
      continue
    }
    if (validIds.has(id)) {
      warnings.push(`检测到重复器材 id "${id}"，已跳过重复项`)
      continue
    }

    const def = registry.get(type)
    if (def?.deserialize) {
      const customInstance = def.deserialize(rawItem)
      apparatus.push(customInstance)
      validIds.add(customInstance.id)
      continue
    }

    if (!def) {
      warnings.push(`器材类型 "${type}" 尚未注册，将以只读占位形式保留`)
    }

    const rawParams = isRecord(rawItem.params) ? rawItem.params : {}
    const cleanParams: Record<string, ParamValue> = {
      ...(def?.defaultParams ?? {})
    }
    for (const [k, v] of Object.entries(rawParams)) {
      if (isParamValue(v)) {
        cleanParams[k] = v
      }
    }

    const instance: ApparatusInstance = {
      id,
      type,
      label: typeof rawItem.label === 'string' ? rawItem.label : def?.name ?? type,
      x: typeof rawItem.x === 'number' && Number.isFinite(rawItem.x) ? rawItem.x : 0,
      y: typeof rawItem.y === 'number' && Number.isFinite(rawItem.y) ? rawItem.y : 0,
      z: typeof rawItem.z === 'number' && Number.isFinite(rawItem.z) ? Math.max(-780, rawItem.z) : 0,
      rotation:
        typeof rawItem.rotation === 'number' && Number.isFinite(rawItem.rotation)
          ? rawItem.rotation
          : 0,
      params: cleanParams,
      locked: typeof rawItem.locked === 'boolean' ? rawItem.locked : false,
      floating: typeof rawItem.floating === 'boolean' ? rawItem.floating : false
    }

    apparatus.push(instance)
    validIds.add(id)
  }

  const rawConnections = Array.isArray(parsed.connections) ? parsed.connections : []
  const connections: Connection[] = []

  for (const rawConn of rawConnections) {
    if (!isRecord(rawConn)) continue
    const id = typeof rawConn.id === 'string' ? rawConn.id : null
    const fromApparatusId =
      typeof rawConn.fromApparatusId === 'string' ? rawConn.fromApparatusId : null
    const fromPortId = typeof rawConn.fromPortId === 'string' ? rawConn.fromPortId : null
    const toApparatusId = typeof rawConn.toApparatusId === 'string' ? rawConn.toApparatusId : null
    const toPortId = typeof rawConn.toPortId === 'string' ? rawConn.toPortId : null
    const type =
      typeof rawConn.type === 'string' && VALID_PORT_TYPES.has(rawConn.type as PortType)
        ? (rawConn.type as PortType)
        : null

    if (!id || !fromApparatusId || !fromPortId || !toApparatusId || !toPortId || !type) {
      warnings.push('已忽略一条格式不完整的连接记录')
      continue
    }
    if (!validIds.has(fromApparatusId) || !validIds.has(toApparatusId)) {
      warnings.push(`已忽略悬空连接 "${id}"（目标器材不存在）`)
      continue
    }

    connections.push({
      id,
      fromApparatusId,
      fromPortId,
      toApparatusId,
      toPortId,
      type,
      ...(typeof rawConn.color === 'string' ? { color: rawConn.color } : {}),
      ...(isRecord(rawConn.meta) ? { meta: rawConn.meta } : {})
    })
  }

  return {
    document: {
      schemaVersion:
        typeof parsed.schemaVersion === 'string' ? parsed.schemaVersion : SCENE_SCHEMA_VERSION,
      meta,
      settings,
      viewport,
      apparatus,
      connections
    },
    warnings
  }
}
