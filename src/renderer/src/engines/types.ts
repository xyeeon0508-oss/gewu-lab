import type { ApparatusInstance, Connection, SceneSettings } from '@renderer/core/types'

export interface EngineTickContext {
  dt: number
  simTime: number
  apparatus: ApparatusInstance[]
  connections: Connection[]
  settings: SceneSettings
}

export interface EngineOutput {
  apparatusOutputs: Record<string, Record<string, unknown>>
  warnings: string[]
}

export interface PhysicsEngineAdapter {
  readonly id: 'circuit' | 'mechanics' | 'optics' | 'thermo' | 'modern'
  step: (ctx: EngineTickContext) => EngineOutput
  reset: () => void
}
