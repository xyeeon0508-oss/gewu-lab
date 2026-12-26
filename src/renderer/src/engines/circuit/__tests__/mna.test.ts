import { describe, expect, it, vi } from 'vitest'

vi.mock('react-konva', () => ({}))

import {
  buildApparatusObstacle,
  calcMetalWireResistance,
  calcPhotoresistorResistance,
  calcThermistorResistance,
  routeElectricalWire3D,
  solveCircuitDC
} from '@renderer/engines/circuit'
import {
  PRESET_MULTIMETER,
  PRESET_PHOTOELECTRIC,
  PRESET_SENSOR_CONTROL,
  PRESET_TRANSFORMER,
  PRESET_VOLT_AMPERE
} from '@renderer/presets'
import { solveScenePhysics } from '@renderer/engines'
import type { ApparatusInstance, Connection } from '@renderer/core/types'

describe('DC MNA Circuit Solver', () => {
  it('computes exact Ohm law current I = E / (r + R + R_A) and drops to 0 when switch opens', () => {
    const makeItems = (closed: boolean): ApparatusInstance[] => [
      { id: 'src', type: 'dc-power-supply', x: 0, y: 0, z: 0, rotation: 0, params: { voltage: 6, internalResistance: 0.5, powerOn: true } },
      { id: 'sw', type: 'spst-switch', x: 0, y: 0, z: 0, rotation: 0, params: { closed } },
      { id: 'r1', type: 'fixed-resistor', x: 0, y: 0, z: 0, rotation: 0, params: { resistance: 10 } },
      { id: 'am', type: 'ammeter', x: 0, y: 0, z: 0, rotation: 0, params: { range: '0.6', internalResistance: 0.1 } }
    ]
    const conns: Connection[] = [
      { id: 'w1', fromApparatusId: 'src', fromPortId: 'pos', toApparatusId: 'sw', toPortId: 't1', type: 'electrical' },
      { id: 'w2', fromApparatusId: 'sw', fromPortId: 't2', toApparatusId: 'am', toPortId: 'r06', type: 'electrical' },
      { id: 'w3', fromApparatusId: 'am', fromPortId: 'neg', toApparatusId: 'r1', toPortId: 't1', type: 'electrical' },
      { id: 'w4', fromApparatusId: 'r1', fromPortId: 't2', toApparatusId: 'src', toPortId: 'neg', type: 'electrical' }
    ]

    const closedSol = solveCircuitDC(makeItems(true), conns)
    // Expected I = 6 / (0.5 + 0.002 + 0.1 + 10) = 6 / 10.602 ≈ 0.56593 A
    expect(closedSol.hasActiveCircuit).toBe(true)
    expect(closedSol.byApparatusId['am'].current).toBeCloseTo(6 / 10.602, 3)

    const openSol = solveCircuitDC(makeItems(false), conns)
    expect(openSol.byApparatusId['am'].current ?? 0).toBeCloseTo(0, 5)
  })

  it('solves the built-in metal-wire resistivity volt-ampere preset with live meter readings', () => {
    const sol = solveCircuitDC(PRESET_VOLT_AMPERE.apparatus, PRESET_VOLT_AMPERE.connections)
    expect(sol.hasActiveCircuit).toBe(true)
    expect(sol.byApparatusId['va_ammeter'].current).toBeGreaterThan(0.18)
    expect(sol.byApparatusId['va_voltmeter'].voltage).toBeGreaterThan(0.8)
    expect(sol.byApparatusId['va_wire'].resistance).toBeCloseTo(4.38, 1)
  })

  it('flags a short-circuit warning when power supply terminals are directly shorted', () => {
    const items: ApparatusInstance[] = [
      { id: 'src', type: 'dc-power-supply', x: 0, y: 0, z: 0, rotation: 0, params: { voltage: 12, internalResistance: 0.2, powerOn: true } }
    ]
    const conns: Connection[] = [
      { id: 'short', fromApparatusId: 'src', fromPortId: 'pos', toApparatusId: 'src', toPortId: 'neg', type: 'electrical' }
    ]
    const sol = solveCircuitDC(items, conns)
    expect(sol.byApparatusId['src'].shortCircuit).toBe(true)
    expect(sol.warnings.length).toBeGreaterThan(0)
  })

  it('computes NTC/PTC thermistor, photoresistor, and metal-wire resistances and solves SPDT + resistance-box + microammeter', () => {
    expect(calcThermistorResistance(80, 'NTC')).toBeLessThan(calcThermistorResistance(25, 'NTC'))
    expect(calcThermistorResistance(80, 'PTC')).toBeGreaterThan(calcThermistorResistance(25, 'PTC'))
    expect(calcPhotoresistorResistance(2000)).toBeLessThan(calcPhotoresistorResistance(100))

    // Nichrome wire ρ=1.1e-6 Ω·m, L=1m, d=0.4mm => R = ρL / (π(d/2)^2) ≈ 8.75 Ω
    expect(calcMetalWireResistance('nichrome', 100, 0.4)).toBeCloseTo(8.7535, 2)

    const items: ApparatusInstance[] = [
      { id: 'src', type: 'dc-power-supply', x: 0, y: 0, z: 0, rotation: 0, params: { voltage: 3, internalResistance: 0, powerOn: true } },
      { id: 'spdt', type: 'spdt-switch', x: 0, y: 0, z: 0, rotation: 0, params: { throwPos: 'a' } },
      { id: 'rb', type: 'resistance-box', x: 0, y: 0, z: 0, rotation: 0, params: { resistance: 9950 } },
      { id: 'ua', type: 'microammeter', x: 0, y: 0, z: 0, rotation: 0, params: { internalResistance: 50 } }
    ]
    const conns: Connection[] = [
      { id: 'c1', fromApparatusId: 'src', fromPortId: 'pos', toApparatusId: 'spdt', toPortId: 'com', type: 'electrical' },
      { id: 'c2', fromApparatusId: 'spdt', fromPortId: 'a', toApparatusId: 'rb', toPortId: 't1', type: 'electrical' },
      { id: 'c3', fromApparatusId: 'rb', fromPortId: 't2', toApparatusId: 'ua', toPortId: 'pos', type: 'electrical' },
      { id: 'c4', fromApparatusId: 'ua', fromPortId: 'neg', toApparatusId: 'src', toPortId: 'neg', type: 'electrical' }
    ]

    const sol = solveCircuitDC(items, conns)
    // I = 3V / (9950 + 50 + 0.002) Ω ≈ 300 μA
    expect(sol.byApparatusId['ua'].currentMicroA).toBeCloseTo(300, 0)
  })

  it('supports multimeter ohmmeter + polarity-aware diode conduction vs reverse block (Exp 10)', () => {
    const presetSol = solveCircuitDC(PRESET_MULTIMETER.apparatus, PRESET_MULTIMETER.connections)
    expect(presetSol.byApparatusId['mm_dmm'].measuredOhm).toBeCloseTo(100, 0)

    const baseItems: ApparatusInstance[] = [
      { id: 'dmm', type: 'multimeter', x: 0, y: 0, z: 0, rotation: 0, params: { mode: 'ohm-x10' } },
      { id: 'd1', type: 'diode', x: 100, y: 0, z: 0, rotation: 0, params: { forwardDropV: 0.7 } }
    ]
    const fwdConns: Connection[] = [
      { id: 'f1', fromApparatusId: 'dmm', fromPortId: 'red-probe', toApparatusId: 'd1', toPortId: 'anode', type: 'electrical' },
      { id: 'f2', fromApparatusId: 'dmm', fromPortId: 'black-probe', toApparatusId: 'd1', toPortId: 'cathode', type: 'electrical' }
    ]
    const revConns: Connection[] = [
      { id: 'r1', fromApparatusId: 'dmm', fromPortId: 'red-probe', toApparatusId: 'd1', toPortId: 'cathode', type: 'electrical' },
      { id: 'r2', fromApparatusId: 'dmm', fromPortId: 'black-probe', toApparatusId: 'd1', toPortId: 'anode', type: 'electrical' }
    ]

    const fwdSol = solveCircuitDC(baseItems, fwdConns)
    expect(fwdSol.byApparatusId['d1'].conducting).toBe(true)
    expect(fwdSol.byApparatusId['dmm'].measuredOhm).toBeCloseTo(15, 0)

    const revSol = solveCircuitDC(baseItems, revConns)
    expect(revSol.byApparatusId['d1'].conducting).toBe(false)
    expect(revSol.byApparatusId['dmm'].measuredOhm).toBeGreaterThan(1e5)
  })

  it('couples AC transformer voltage ratio U2/U1 = n2/n1 into primary & secondary voltmeters (Exp 17)', () => {
    const sol = solveCircuitDC(PRESET_TRANSFORMER.apparatus, PRESET_TRANSFORMER.connections)
    expect(sol.byApparatusId['tf_v1'].voltage).toBeCloseTo(6.0, 2)
    expect(sol.byApparatusId['tf_v2'].voltage).toBeCloseTo(12.0, 2)
  })

  it('automatically triggers thermal NTC relay at 85°C to light bulb and releases when cooled to 25°C (Exp 18)', () => {
    const hotSnap = solveScenePhysics(PRESET_SENSOR_CONTROL.apparatus, PRESET_SENSOR_CONTROL.connections)
    expect(hotSnap.apparatusOutputs['sc_relay'].energized).toBe(true)
    expect(Number(hotSnap.apparatusOutputs['sc_bulb'].brightness)).toBeGreaterThan(0.7)

    const cooledItems = PRESET_SENSOR_CONTROL.apparatus.map((a) =>
      a.id === 'sc_bath' ? { ...a, params: { ...a.params, targetTempC: 25 } } : a
    )
    const coolSnap = solveScenePhysics(cooledItems, PRESET_SENSOR_CONTROL.connections)
    expect(coolSnap.apparatusOutputs['sc_relay'].energized).toBe(false)
    expect(Number(coolSnap.apparatusOutputs['sc_bulb'].brightness ?? 0)).toBeLessThan(0.01)
  })

  it('cuts off photoelectric microammeter current cleanly to 0 μA when reverse voltage exceeds Uc, lamp turns off, misses, is blocked, goes red, or circuit opens (Exp 21)', () => {
    const lowRev = solveScenePhysics(PRESET_PHOTOELECTRIC.apparatus, PRESET_PHOTOELECTRIC.connections)
    expect(Number(lowRev.apparatusOutputs['pe_volt'].voltage)).toBeCloseTo(0.6, 1)
    expect(Number(lowRev.apparatusOutputs['pe_ua'].currentMicroA)).toBeGreaterThan(20)
    expect(lowRev.apparatusOutputs['pe_tube'].beamActive).toBe(true)

    // 1. Reverse voltage U > Uc cuts off photocurrent to 0
    const highRevItems = PRESET_PHOTOELECTRIC.apparatus.map((a) =>
      a.id === 'pe_rh' ? { ...a, params: { ...a.params, sliderPos: 0.6 } } : a
    )
    const highRev = solveScenePhysics(highRevItems, PRESET_PHOTOELECTRIC.connections)
    expect(Number(highRev.apparatusOutputs['pe_volt'].voltage)).toBeCloseTo(1.8, 1)
    expect(Number(highRev.apparatusOutputs['pe_ua'].currentMicroA)).toBe(0)

    // 2. Turning UV lamp OFF immediately cuts photocurrent & beam to 0 (no fake fallback!)
    const lampOffItems = PRESET_PHOTOELECTRIC.apparatus.map((a) =>
      a.id === 'pe_lamp' ? { ...a, params: { ...a.params, enabled: false } } : a
    )
    const lampOff = solveScenePhysics(lampOffItems, PRESET_PHOTOELECTRIC.connections)
    expect(lampOff.apparatusOutputs['pe_tube'].beamActive).toBe(false)
    expect(Number(lampOff.apparatusOutputs['pe_ua'].currentMicroA)).toBe(0)

    // 3. Dragging UV lamp off-axis so its beam misses the phototube drops photocurrent to 0
    const lampMissedItems = PRESET_PHOTOELECTRIC.apparatus.map((a) =>
      a.id === 'pe_lamp' ? { ...a, y: 40 } : a
    )
    const lampMissed = solveScenePhysics(lampMissedItems, PRESET_PHOTOELECTRIC.connections)
    expect(lampMissed.apparatusOutputs['pe_tube'].beamActive).toBe(false)
    expect(Number(lampMissed.apparatusOutputs['pe_ua'].currentMicroA)).toBe(0)

    // 4. Placing an opaque blocker between lamp and phototube stops the beam & drops photocurrent to 0
    const blockedItems: ApparatusInstance[] = [
      ...PRESET_PHOTOELECTRIC.apparatus,
      { id: 'blk', type: 'ammeter', x: -175, y: -115, z: 0, rotation: 0, params: { range: '0.6' } }
    ]
    const blocked = solveScenePhysics(blockedItems, PRESET_PHOTOELECTRIC.connections)
    expect(blocked.apparatusOutputs['pe_tube'].beamActive).toBe(false)
    expect(Number(blocked.apparatusOutputs['pe_ua'].currentMicroA)).toBe(0)

    // 5. Tuning lamp to 650nm red (> sodium cutoff 544nm) keeps beam active but emits 0 electrons
    const redLampItems = PRESET_PHOTOELECTRIC.apparatus.map((a) =>
      a.id === 'pe_lamp' ? { ...a, params: { ...a.params, wavelengthNm: 650 } } : a
    )
    const redLamp = solveScenePhysics(redLampItems, PRESET_PHOTOELECTRIC.connections)
    expect(redLamp.apparatusOutputs['pe_tube'].beamActive).toBe(true)
    expect(redLamp.apparatusOutputs['pe_tube'].emitsElectrons).toBe(false)
    expect(Number(redLamp.apparatusOutputs['pe_ua'].currentMicroA)).toBe(0)

    // 6. Disconnecting a loop wire breaks the closed circuit -> microammeter reads 0 μA
    const brokenConns = PRESET_PHOTOELECTRIC.connections.filter((c) => c.id !== 'pe_w5')
    const broken = solveScenePhysics(PRESET_PHOTOELECTRIC.apparatus, brokenConns)
    expect(Number(broken.apparatusOutputs['pe_ua']?.currentMicroA ?? 0)).toBe(0)
  })

  it('spatially couples laser/lamp beams onto photoresistors to drop resistance live in MNA', () => {
    const items: ApparatusInstance[] = [
      { id: 'las', type: 'laser-pointer', x: -200, y: 0, z: 0, rotation: 0, params: { beamOn: true, wavelengthNm: 532 } },
      { id: 'ldr', type: 'photoresistor', x: 0, y: 0, z: 0, rotation: 0, params: { illuminanceLux: 10 } },
      { id: 'psu', type: 'dc-power-supply', x: 180, y: 0, z: 0, rotation: 0, params: { voltage: 6, internalResistance: 0.2, powerOn: true } }
    ]
    const conns: Connection[] = [
      { id: 'c1', fromApparatusId: 'psu', fromPortId: 'pos', toApparatusId: 'ldr', toPortId: 't1', type: 'electrical' },
      { id: 'c2', fromApparatusId: 'ldr', fromPortId: 't2', toApparatusId: 'psu', toPortId: 'neg', type: 'electrical' }
    ]
    const litSnap = solveScenePhysics(items, conns)
    expect(Number(litSnap.apparatusOutputs['ldr'].coupledLux)).toBeGreaterThan(500)
    expect(Number(litSnap.apparatusOutputs['ldr'].resistance)).toBeLessThan(120)

    const offAxisSnap = solveScenePhysics(
      items.map((a) => (a.id === 'las' ? { ...a, y: 120 } : a)),
      conns
    )
    expect(offAxisSnap.apparatusOutputs['ldr'].coupledLux).toBeUndefined()
    expect(Number(offAxisSnap.apparatusOutputs['ldr'].resistance)).toBeGreaterThan(1500)
  })

  it('routes 3D electrical wires cleanly around intermediate apparatus obstacles without clipping or dipping below tabletop', () => {
    const obstacles = [
      buildApparatusObstacle('psu', -260, 0, 0, 180, 126, 110, 0),
      buildApparatusObstacle('blocker', 0, 0, 0, 120, 100, 95, 0),
      buildApparatusObstacle('meter', 260, 0, 0, 115, 92, 92, 0)
    ]
    const path = routeElectricalWire3D(
      { x: -260, y: 74, z: 28 },
      { x: 260, y: 36, z: 40 },
      'psu',
      'meter',
      obstacles
    )
    expect(path.length).toBeGreaterThan(10)
    const blocker = obstacles[1]
    // Verify NO interior wire point penetrates the blocker's 3D volume or dips under the tabletop
    for (let i = 2; i < path.length - 2; i++) {
      const p = path[i]
      expect(p.z).toBeGreaterThanOrEqual(5)
      const insideBlockerXY =
        p.x > blocker.minX + 2 && p.x < blocker.maxX - 2 && p.y > blocker.minY + 2 && p.y < blocker.maxY - 2
      if (insideBlockerXY) {
        expect(p.z).toBeGreaterThanOrEqual(blocker.topZ)
      }
    }
  })

  it('keeps Lenz law coil-to-galvanometer leads short, direct, and free of backward detours or clipping (Exp 16)', () => {
    const obstacles = [
      buildApparatusObstacle('lz_magnet', -175, 0, 0, 120, 26, 20, 180),
      buildApparatusObstacle('lz_coil', 20, 0, 0, 120, 70, 74, 0),
      buildApparatusObstacle('lz_galv', 245, 0, 0, 115, 92, 92, 0)
    ]
    const w1Start = { x: -28, y: 22, z: 22 } // lz_coil:t1
    const w1End = { x: 273, y: 36, z: 40 } // lz_galv:pos
    const redWire = routeElectricalWire3D(w1Start, w1End, 'lz_coil', 'lz_galv', obstacles, -6)

    const directDist = Math.hypot(w1End.x - w1Start.x, w1End.y - w1Start.y)
    let xyLen = 0
    let minX = Infinity
    for (let i = 1; i < redWire.length; i++) {
      xyLen += Math.hypot(redWire[i].x - redWire[i - 1].x, redWire[i].y - redWire[i - 1].y)
      minX = Math.min(minX, redWire[i].x)
    }
    // Must exit cleanly forward (+Y), never kick backward left behind lz_coil (minX >= -40), and stay compact!
    expect(minX).toBeGreaterThanOrEqual(-40)
    expect(xyLen).toBeLessThan(directDist * 1.4)

    // Verify neither coil nor galvanometer nor magnet is clipped by any span sample outside the immediate post exit
    for (let i = 9; i < redWire.length - 9; i++) {
      const p = redWire[i]
      expect(p.z).toBeGreaterThanOrEqual(5)
      for (const obs of obstacles) {
        const inside = p.x > obs.minX + 1 && p.x < obs.maxX - 1 && p.y > obs.minY + 1 && p.y < obs.maxY - 1
        if (inside) {
          expect(p.z).toBeGreaterThanOrEqual(obs.topZ)
        }
      }
    }
    // Also verify no ugly artificial sky-high spike right at the binding post exit
    const maxZ = Math.max(...redWire.map((p) => p.z))
    expect(maxZ).toBeLessThan(65)
  })
})
