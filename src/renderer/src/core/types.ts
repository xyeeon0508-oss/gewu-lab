import type { ReactNode } from 'react'

export type ApparatusCategory =
  | 'measurement'
  | 'mechanics'
  | 'electricity'
  | 'optics'
  | 'thermo'
  | 'modern'

export interface CategoryMeta {
  id: ApparatusCategory
  label: string
  shortLabel: string
  accent: string
  badgeBg: string
}

export const CATEGORY_LIST: CategoryMeta[] = [
  {
    id: 'measurement',
    label: '通用测量',
    shortLabel: '测量',
    accent: '#0284c7',
    badgeBg: '#e0f2fe'
  },
  {
    id: 'mechanics',
    label: '力学',
    shortLabel: '力学',
    accent: '#d97706',
    badgeBg: '#fef3c7'
  },
  {
    id: 'electricity',
    label: '电学',
    shortLabel: '电学',
    accent: '#2563eb',
    badgeBg: '#dbeafe'
  },
  {
    id: 'optics',
    label: '光学',
    shortLabel: '光学',
    accent: '#7c3aed',
    badgeBg: '#ede9fe'
  },
  {
    id: 'thermo',
    label: '热学',
    shortLabel: '热学',
    accent: '#dc2626',
    badgeBg: '#fee2e2'
  },
  {
    id: 'modern',
    label: '近代物理',
    shortLabel: '近代',
    accent: '#059669',
    badgeBg: '#d1fae5'
  }
]

export type PortType = 'electrical' | 'mechanical' | 'optical' | 'thermal' | 'signal'

export const PORT_TYPE_COLOR: Record<PortType, string> = {
  electrical: '#ef4444',
  mechanical: '#f59e0b',
  optical: '#8b5cf6',
  thermal: '#f97316',
  signal: '#06b6d4'
}

export interface PortDefinition {
  id: string
  label: string
  type: PortType
  /** Port offset relative to apparatus origin in local cm-scaled px (10px = 1cm, 100px = 10cm = 1 Three.js unit) */
  offsetX: number
  offsetY: number
  /** Vertical height above apparatus base (z=0) in local px (10px = 1cm) */
  offsetZ?: number
  polarity?: '+' | '-' | 'neutral'
  /** Mechanical hanging role for 3D magnetic hook snapping */
  hangRole?: 'parent' | 'child'
}

export type ParamValue = number | string | boolean

export interface ParamSchemaBase {
  key: string
  label: string
  description?: string
  unit?: string
  advanced?: boolean
}

export interface SliderParamSchema extends ParamSchemaBase {
  kind: 'slider'
  min: number
  max: number
  step: number
}

export interface NumberParamSchema extends ParamSchemaBase {
  kind: 'number'
  min?: number
  max?: number
  step?: number
}

export interface SelectParamSchema extends ParamSchemaBase {
  kind: 'select'
  options: { label: string; value: string }[]
}

export interface BooleanParamSchema extends ParamSchemaBase {
  kind: 'boolean'
  trueLabel?: string
  falseLabel?: string
}

export interface ColorParamSchema extends ParamSchemaBase {
  kind: 'color'
  presets?: string[]
}

export interface TextParamSchema extends ParamSchemaBase {
  kind: 'text'
  placeholder?: string
}

export type ParamSchemaItem =
  | SliderParamSchema
  | NumberParamSchema
  | SelectParamSchema
  | BooleanParamSchema
  | ColorParamSchema
  | TextParamSchema

export interface ApparatusInstance {
  id: string
  type: string
  label?: string
  /** Left-right position on bench in logical px (10px = 1cm) */
  x: number
  /** Front-back depth on bench in logical px (10px = 1cm) */
  y: number
  /** Vertical height above tabletop in logical px (10px = 1cm, 0 = resting on bench) */
  z: number
  /** Clockwise degrees around vertical Z axis */
  rotation: number
  params: Record<string, ParamValue>
  locked?: boolean
  /** Anti-gravity hover mode: stays suspended at arbitrary Z height while still draggable */
  floating?: boolean
}

export interface Connection {
  id: string
  fromApparatusId: string
  fromPortId: string
  toApparatusId: string
  toPortId: string
  type: PortType
  color?: string
  meta?: Record<string, unknown>
}

export interface ApparatusReadout {
  label: string
  value: string
  unit?: string
  tone?: 'normal' | 'accent' | 'warning' | 'danger'
}

export interface ApparatusRenderProps {
  instance: ApparatusInstance
  definition: ApparatusDefinition
  selected: boolean
  schematicMode: boolean
  darkRoom: boolean
  projectionMode: boolean
  simOutput?: Record<string, unknown>
}

export interface Apparatus3DRenderProps {
  instance: ApparatusInstance
  definition: ApparatusDefinition
  selected: boolean
  darkRoom: boolean
  projectionMode: boolean
  simOutput?: Record<string, unknown>
  /** Direct 3D manipulation: update a parameter right from a switch, knob, slider, or pendulum bob */
  onParamChange?: (key: string, value: ParamValue, recordHistory?: boolean) => void
  /** Commit a single undo history snapshot before starting a continuous 3D part drag */
  onCommitHistory?: () => void
  /** Lock/unlock OrbitControls while dragging an interactive 3D sub-part (e.g. pendulum bob, rheostat wiper) */
  onPartDragChange?: (dragging: boolean) => void
}

export type ApparatusGroup = 'hanging' | 'circuit' | 'optics' | 'thermo' | 'modern' | 'measurement'

export const APPARATUS_GROUP_META: { id: ApparatusGroup; label: string }[] = [
  { id: 'measurement', label: '通用测量' },
  { id: 'hanging', label: '力学与悬挂' },
  { id: 'circuit', label: '电学与电磁' },
  { id: 'optics', label: '光路与光学' },
  { id: 'thermo', label: '热学实验' },
  { id: 'modern', label: '近代物理与波' }
]

export interface ApparatusDefinition {
  type: string
  name: string
  category: ApparatusCategory
  /** Dock task group for cleaner browsing */
  group?: ApparatusGroup
  /** Pinyin, initials & English search keywords */
  keywords?: string[]
  /** Pin to "常用置顶" quick strip */
  featured?: boolean
  /** Transparency badge: real engine vs demo model */
  engineStatus?: 'ready' | 'demo'
  phaseTag?: string
  description: string
  /** Footprint width in logical px (10px = 1cm) */
  width: number
  /** Footprint depth in logical px (10px = 1cm) */
  height: number
  /** Physical 3D height in logical px (10px = 1cm) for Z gizmo & front-elevation 2D rendering */
  heightZ?: number
  /** Optional dynamic physical dimensions (in logical px, 10px = 1cm) when size params are adjusted */
  getDimensions?: (
    instance: ApparatusInstance,
    simOutput?: Record<string, unknown>
  ) => { width: number; height: number; heightZ?: number }
  ports: PortDefinition[]
  /** Optional dynamic ports (e.g. adjustable retort stand clamp height or stretched coil spring) */
  getPorts?: (
    instance: ApparatusInstance,
    simOutput?: Record<string, unknown>
  ) => PortDefinition[]
  defaultParams: Record<string, ParamValue>
  paramSchema: ParamSchemaItem[]
  badge?: string
  getReadout?: (
    instance: ApparatusInstance,
    simOutput?: Record<string, unknown>
  ) => ApparatusReadout[]
  renderKonva: (props: ApparatusRenderProps) => ReactNode
  render3D?: (props: Apparatus3DRenderProps) => ReactNode
  serialize?: (instance: ApparatusInstance) => Record<string, unknown>
  deserialize?: (raw: Record<string, unknown>) => ApparatusInstance
}

export type ViewMode = '3d' | '2d'
export type View2DPlane = 'top' | 'front'
export type GlassStyle = 'clear' | 'frosted'

export interface SceneMeta {
  title: string
  description: string
  createdAt: string
  updatedAt: string
}

export interface SceneSettings {
  viewMode: ViewMode
  /** Stand the 3D bench vertically facing the viewer as a zero-gravity magnetic demo board */
  verticalBoard: boolean
  view2DPlane: View2DPlane
  glassStyle: GlassStyle
  performanceMode: boolean
  gridSnap: boolean
  gridSize: number
  schematicMode: boolean
  darkRoom: boolean
  projectionMode: boolean
  measurementNoise: boolean
}

export interface SceneViewport {
  x: number
  y: number
  scale: number
}

export interface SceneDocument {
  schemaVersion: string
  meta: SceneMeta
  settings: SceneSettings
  viewport: SceneViewport
  apparatus: ApparatusInstance[]
  connections: Connection[]
}

export type SimulationStatus = 'idle' | 'running' | 'paused'
export type SimulationSpeed = 0.5 | 1 | 2

export const DEFAULT_SCENE_SETTINGS: SceneSettings = {
  viewMode: '3d',
  verticalBoard: false,
  view2DPlane: 'top',
  glassStyle: 'clear',
  performanceMode: false,
  gridSnap: true,
  gridSize: 20,
  schematicMode: false,
  darkRoom: false,
  projectionMode: false,
  measurementNoise: false
}

export const DEFAULT_VIEWPORT: SceneViewport = {
  x: 0,
  y: 0,
  scale: 1
}

export function getApparatusDimensions(
  def: ApparatusDefinition | undefined,
  instance: ApparatusInstance,
  simOutput?: Record<string, unknown>
): { width: number; height: number; heightZ: number } {
  const dyn = def?.getDimensions?.(instance, simOutput)
  return {
    width: dyn?.width ?? def?.width ?? 100,
    height: dyn?.height ?? def?.height ?? 60,
    heightZ: dyn?.heightZ ?? def?.heightZ ?? 80
  }
}
