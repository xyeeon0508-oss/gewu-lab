import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('react-konva', () => ({}))

import { ApparatusRegistry, apparatusRegistry } from '@renderer/core/registry'
import {
  createEmptySceneDocument,
  deserializeScene,
  SceneDeserializeError,
  serializeScene
} from '@renderer/core/serializer'
import { CATEGORY_LIST, type ApparatusDefinition } from '@renderer/core/types'
import { useLabStore } from '@renderer/store/useLabStore'
import { registerAllApparatus } from '@renderer/apparatus'
import { PLAYABLE_PRESETS } from '@renderer/presets'
import { checkSceneSimulatable } from '@renderer/engines'

function makeTestDef(type: string, category: ApparatusDefinition['category']): ApparatusDefinition {
  return {
    type,
    name: `测试器材-${type}`,
    category,
    description: '单元测试用器材定义',
    width: 100,
    height: 60,
    ports: [{ id: 'p1', label: '接口1', type: 'electrical', offsetX: 0, offsetY: 30 }],
    defaultParams: { voltage: 6, enabled: true },
    paramSchema: [
      { key: 'voltage', label: '电压', kind: 'slider', min: 0, max: 12, step: 0.5, unit: 'V' },
      { key: 'enabled', label: '开关', kind: 'boolean' }
    ],
    renderKonva: () => null
  }
}

describe('ApparatusRegistry', () => {
  it('registers, queries by category, searches, and instantiates with merged default params', () => {
    const reg = new ApparatusRegistry()
    reg.register(makeTestDef('source', 'electricity'))
    reg.register(makeTestDef('mass', 'mechanics'))

    expect(reg.getAll()).toHaveLength(2)
    expect(reg.getByCategory('electricity')).toHaveLength(1)
    expect(reg.search('mass')).toHaveLength(1)

    const inst = reg.createInstance('source', 120, 240, { params: { voltage: 9 } })
    expect(inst.params).toEqual({ voltage: 9, enabled: true })
    expect(inst.x).toBe(120)
    expect(inst.y).toBe(240)
  })
})

describe('Scene Serializer (.gewu round-trip)', () => {
  it('round-trips apparatus, params, settings, viewport, and connections cleanly', () => {
    const reg = new ApparatusRegistry()
    reg.register(makeTestDef('demo-source', 'electricity'))
    reg.register(makeTestDef('demo-weight', 'mechanics'))

    const doc = createEmptySceneDocument('欧姆定律测试')
    doc.settings.viewMode = '2d'
    doc.settings.verticalBoard = true
    doc.settings.glassStyle = 'frosted'
    doc.settings.darkRoom = true
    doc.settings.projectionMode = true
    doc.viewport = { x: 40, y: -20, scale: 1.25 }

    const a1 = reg.createInstance('demo-source', 200, 180, {
      id: 'inst_1',
      z: 140,
      rotation: 90,
      floating: true,
      params: { voltage: 10.5 }
    })
    const a2 = reg.createInstance('demo-weight', 420, 180, { id: 'inst_2' })
    doc.apparatus = [a1, a2]
    doc.connections = [
      {
        id: 'conn_1',
        fromApparatusId: 'inst_1',
        fromPortId: 'p1',
        toApparatusId: 'inst_2',
        toPortId: 'p1',
        type: 'electrical',
        color: '#ef4444'
      }
    ]

    const json = serializeScene(doc, reg)
    const { document: restored, warnings } = deserializeScene(json, reg)

    expect(warnings).toHaveLength(0)
    expect(restored.meta.title).toBe('欧姆定律测试')
    expect(restored.settings.viewMode).toBe('2d')
    expect(restored.settings.verticalBoard).toBe(true)
    expect(restored.settings.glassStyle).toBe('frosted')
    expect(restored.settings.darkRoom).toBe(true)
    expect(restored.settings.projectionMode).toBe(true)
    expect(restored.viewport).toEqual({ x: 40, y: -20, scale: 1.25 })
    expect(restored.apparatus).toHaveLength(2)
    expect(restored.apparatus[0].z).toBe(140)
    expect(restored.apparatus[0].rotation).toBe(90)
    expect(restored.apparatus[0].floating).toBe(true)
    expect(restored.apparatus[0].params.voltage).toBe(10.5)
    expect(restored.apparatus[0].params.enabled).toBe(true)
    expect(restored.connections).toHaveLength(1)
  })

  it('rejects malformed JSON and filters dangling connections', () => {
    expect(() => deserializeScene('{bad json')).toThrow(SceneDeserializeError)
    expect(() => deserializeScene(JSON.stringify({ meta: {} }))).toThrow(SceneDeserializeError)

    const reg = new ApparatusRegistry()
    reg.register(makeTestDef('demo-source', 'electricity'))
    const payload = JSON.stringify({
      schemaVersion: '1.0.0',
      meta: { title: '损坏连接测试' },
      apparatus: [{ id: 'a1', type: 'demo-source', x: 10, y: 20, rotation: 0, params: {} }],
      connections: [
        {
          id: 'bad_conn',
          fromApparatusId: 'a1',
          fromPortId: 'p1',
          toApparatusId: 'missing',
          toPortId: 'p1',
          type: 'electrical'
        }
      ]
    })

    const { document, warnings } = deserializeScene(payload, reg)
    expect(document.connections).toHaveLength(0)
    expect(warnings.length).toBeGreaterThan(0)
  })
})

describe('useLabStore Undo/Redo & Scene Lifecycle', () => {
  beforeEach(() => {
    apparatusRegistry.clear()
    apparatusRegistry.register(makeTestDef('demo-source', 'electricity'))
    useLabStore.getState().newScene()
  })

  it('supports drag-place, param edit, undo/redo, serialize, clear, and reload', () => {
    const store = useLabStore.getState()
    const placed = store.addApparatus('demo-source', 103, 197)
    expect(placed).not.toBeNull()
    // Grid snap = 20px by default
    expect(placed!.x).toBe(100)
    expect(placed!.y).toBe(200)

    useLabStore.getState().updateApparatusParam(placed!.id, 'voltage', 9.5)
    useLabStore.getState().rotateApparatus(placed!.id, 90)
    expect(useLabStore.getState().apparatus[0].params.voltage).toBe(9.5)
    expect(useLabStore.getState().apparatus[0].rotation).toBe(90)

    // Undo rotation
    useLabStore.getState().undo()
    expect(useLabStore.getState().apparatus[0].rotation).toBe(0)

    // Redo rotation
    useLabStore.getState().redo()
    expect(useLabStore.getState().apparatus[0].rotation).toBe(90)

    // Serialize -> Clear -> Reload
    const savedJson = serializeScene(useLabStore.getState().toSceneDocument())
    useLabStore.getState().clearCanvas()
    expect(useLabStore.getState().apparatus).toHaveLength(0)

    const { document } = deserializeScene(savedJson)
    useLabStore.getState().loadSceneDocument(document, { fileName: 'verify.gewu' })
    expect(useLabStore.getState().apparatus).toHaveLength(1)
    expect(useLabStore.getState().apparatus[0].params.voltage).toBe(9.5)
    expect(useLabStore.getState().apparatus[0].rotation).toBe(90)
    expect(useLabStore.getState().isDirty).toBe(false)
  })

  it('commits only ONE undo snapshot when sliding a parameter continuously', () => {
    const placed = useLabStore.getState().addApparatus('demo-source', 0, 0)
    expect(placed).not.toBeNull()
    const historyBeforeSlide = useLabStore.getState().past.length

    // Simulate pointerDown commit + 10 silent drag frames
    useLabStore.getState().commitHistorySnapshot()
    for (let v = 7; v <= 15; v++) {
      useLabStore.getState().updateApparatusParam(placed!.id, 'voltage', v, false)
    }

    expect(useLabStore.getState().apparatus[0].params.voltage).toBe(15)
    expect(useLabStore.getState().past.length).toBe(historyBeforeSlide + 1)

    // Single Undo jumps straight back to initial 6V
    useLabStore.getState().undo()
    expect(useLabStore.getState().apparatus[0].params.voltage).toBe(6)
    // Single Redo jumps cleanly to 15V
    useLabStore.getState().redo()
    expect(useLabStore.getState().apparatus[0].params.voltage).toBe(15)
  })

  it('detaches a hung item atomically at its resolved 3D position without extra undo pollution', () => {
    const s = useLabStore.getState()
    const a1 = s.addApparatus('demo-source', 0, 0)
    const a2 = s.addApparatus('demo-source', 0, 0)
    useLabStore.getState().connectPorts(a1!.id, 'p1', a2!.id, 'p1', 'mechanical')
    const pastBefore = useLabStore.getState().past.length

    useLabStore.getState().commitHistorySnapshot()
    useLabStore.getState().detachHangAtPosition(a2!.id, 68, 0, 185, false)

    const after = useLabStore.getState()
    expect(after.connections).toHaveLength(0)
    expect(after.past.length).toBe(pastBefore + 1)
    const detached = after.apparatus.find((a) => a.id === a2!.id)!
    expect(detached.x).toBe(68)
    expect(detached.z).toBe(185)
  })

  it('toggles anti-gravity hover (floating) state with undo/redo and preserves it on duplicate', () => {
    const placed = useLabStore.getState().addApparatus('demo-source', 0, 0)
    expect(placed!.floating).toBeFalsy()

    useLabStore.getState().toggleApparatusFloating(placed!.id)
    expect(useLabStore.getState().apparatus[0].floating).toBe(true)

    const dup = useLabStore.getState().duplicateApparatus(placed!.id)
    expect(dup?.floating).toBe(true)

    useLabStore.getState().undo() // undo duplicate
    useLabStore.getState().undo() // undo toggle floating
    expect(useLabStore.getState().apparatus[0].floating).toBe(false)
  })

  it('registers all 74 apparatus across all 6 disciplines with unique types, 3D+2D renderers, and search support', () => {
    apparatusRegistry.clear()
    registerAllApparatus()

    const all = apparatusRegistry.getAll()
    expect(all).toHaveLength(74)
    expect(new Set(all.map((d) => d.type)).size).toBe(74)

    for (const cat of CATEGORY_LIST) {
      expect(apparatusRegistry.getByCategory(cat.id).length).toBeGreaterThan(0)
    }
    for (const def of all) {
      expect(typeof def.renderKonva).toBe('function')
      expect(typeof def.render3D).toBe('function')
    }

    expect(apparatusRegistry.search('gm').some((d) => d.type === 'hooked-weight')).toBe(true)
    expect(apparatusRegistry.search('tanhuang').some((d) => d.type === 'coil-spring')).toBe(true)
    expect(apparatusRegistry.search('rheostat').some((d) => d.type === 'slide-rheostat')).toBe(true)
    expect(apparatusRegistry.search('youbiao').some((d) => d.type === 'vernier-caliper')).toBe(true)
    expect(apparatusRegistry.search('guangdianguan').some((d) => d.type === 'phototube')).toBe(true)
    expect(apparatusRegistry.search('remin').some((d) => d.type === 'thermistor')).toBe(true)
    expect(apparatusRegistry.search('zhidai').some((d) => d.type === 'paper-tape')).toBe(true)

    expect(PLAYABLE_PRESETS).toHaveLength(21)
    expect(PLAYABLE_PRESETS.find((p) => p.id === 'exp-03-force-composition')?.document.settings.verticalBoard).toBe(true)
    expect(PLAYABLE_PRESETS.find((p) => p.id === 'exp-14-refraction')?.document.settings.verticalBoard).toBe(true)
    expect(PLAYABLE_PRESETS.find((p) => p.id === 'exp-02-hooke-law')?.document.settings.verticalBoard).toBe(false)
    for (const preset of PLAYABLE_PRESETS) {
      const json = serializeScene(preset.document, apparatusRegistry)
      const { document, warnings } = deserializeScene(json, apparatusRegistry)
      expect(warnings).toHaveLength(0)
      expect(document.apparatus.length).toBe(preset.document.apparatus.length)
      expect(document.connections.length).toBe(preset.document.connections.length)
      expect(checkSceneSimulatable(document.apparatus, document.connections).ok).toBe(true)
    }
  })
})
