import type {
  ApparatusCategory,
  ApparatusDefinition,
  ApparatusInstance,
  ParamValue
} from './types'

let instanceCounter = 0

function generateInstanceId(type: string): string {
  instanceCounter += 1
  const rand = Math.random().toString(36).slice(2, 7)
  return `${type}_${Date.now().toString(36)}_${instanceCounter}_${rand}`
}

export class ApparatusRegistry {
  private readonly definitions = new Map<string, ApparatusDefinition>()

  register(definition: ApparatusDefinition): void {
    if (!definition.type.trim()) {
      throw new Error('Apparatus definition must specify a non-empty type')
    }
    this.definitions.set(definition.type, definition)
  }

  registerMany(definitions: ApparatusDefinition[]): void {
    for (const def of definitions) {
      this.register(def)
    }
  }

  unregister(type: string): boolean {
    return this.definitions.delete(type)
  }

  has(type: string): boolean {
    return this.definitions.has(type)
  }

  get(type: string): ApparatusDefinition | undefined {
    return this.definitions.get(type)
  }

  getAll(): ApparatusDefinition[] {
    return Array.from(this.definitions.values())
  }

  getByCategory(category: ApparatusCategory): ApparatusDefinition[] {
    return this.getAll().filter((item) => item.category === category)
  }

  search(query: string, category?: ApparatusCategory | 'all'): ApparatusDefinition[] {
    const normalized = query.trim().toLowerCase()
    return this.getAll().filter((def) => {
      if (category && category !== 'all' && def.category !== category) {
        return false
      }
      if (!normalized) return true
      return (
        def.name.toLowerCase().includes(normalized) ||
        def.type.toLowerCase().includes(normalized) ||
        def.description.toLowerCase().includes(normalized) ||
        (def.keywords?.some((kw) => kw.toLowerCase().includes(normalized)) ?? false)
      )
    })
  }

  createInstance(
    type: string,
    x: number,
    y: number,
    overrides: Partial<Omit<ApparatusInstance, 'type'>> = {}
  ): ApparatusInstance {
    const def = this.definitions.get(type)
    if (!def) {
      throw new Error(`Unknown apparatus type: "${type}"`)
    }
    const mergedParams: Record<string, ParamValue> = {
      ...def.defaultParams,
      ...(overrides.params ?? {})
    }
    return {
      id: overrides.id ?? generateInstanceId(type),
      type,
      label: overrides.label ?? def.name,
      x,
      y,
      z: overrides.z ?? 0,
      rotation: overrides.rotation ?? 0,
      params: mergedParams,
      locked: overrides.locked ?? false,
      floating: overrides.floating ?? false
    }
  }

  clear(): void {
    this.definitions.clear()
  }
}

export const apparatusRegistry = new ApparatusRegistry()
