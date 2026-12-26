import { describe, expect, it, vi } from 'vitest'

vi.mock('react-konva', () => ({}))

import type { ApparatusInstance } from '@renderer/core/types'
import {
  collectCompositeGroupIds,
  createEmptyTrackKinematics,
  getDragBoundsXY,
  getFloorZForApparatus,
  solveSurfaceMounting,
  stepTrackKinematics
} from '@renderer/engines/mechanics'
import { solveScenePhysics } from '@renderer/engines'
import { useLabStore } from '@renderer/store/useLabStore'
import {
  PRESET_BOYLE_LAW,
  PRESET_CAPACITOR_RC,
  PRESET_DOUBLE_SLIT,
  PRESET_FORCE_COMPOSITION,
  PRESET_HOOKE_LAW,
  PRESET_INCLINE_TICKER_TAPE,
  PRESET_LENZ_LAW,
  PRESET_MECHANICAL_ENERGY,
  PRESET_NEWTON_SECOND,
  PRESET_PROJECTILE
} from '@renderer/presets'

describe('3D Surface Mounting, Rail Docking & Track Kinematics Engine', () => {
  it('mounts cart, ticker-timer, paper-tape, photogate & pulley weight onto elevated track, punches 50Hz dots, drops weight, and supports detaching paper tape (Exp 01)', () => {
    const items = PRESET_INCLINE_TICKER_TAPE.apparatus
    const mount = solveSurfaceMounting(items)

    // Desk-edge track (x=455, baseHeightCm=0, angleDeg=3) lets end pulley overhang the table edge (x>800)
    // so the 50g brass driving weight hangs & drops authentically BELOW the tabletop (z < 0)!
    expect(mount.byId['vel_cart'].hostId).toBe('vel_track')
    expect(mount.byId['vel_cart'].z).toBeGreaterThan(20)
    expect(mount.byId['vel_cart'].pitchRad).toBeCloseTo((-3 * Math.PI) / 180, 4)
    expect(mount.byId['vel_ticker'].hostId).toBe('vel_track')
    expect(mount.byId['vel_gate'].hostId).toBe('vel_track')
    expect(mount.pulleyDrivesByCartId['vel_cart'].weightId).toBe('vel_drive_w')
    expect(mount.pulleyDrivesByCartId['vel_cart'].weightFloorZPx).toBe(-780)
    expect(mount.byId['vel_drive_w'].z).toBeLessThan(0)
    expect(mount.tapeLinks['vel_tape'].tickerId).toBe('vel_ticker')
    expect(mount.tapeLinks['vel_tape'].cartId).toBe('vel_cart')

    const initWeightZ = mount.byId['vel_drive_w'].z
    // Run simulation for 1.0s at 60Hz: pulley weight drops well below tabletop (-250+ px), punches 50Hz dots, passes photogate
    let kin = createEmptyTrackKinematics()
    let lastWeightZ = initWeightZ
    for (let i = 0; i < 60; i++) {
      const step = stepTrackKinematics(kin, items, [], mount, 1 / 60, true)
      kin = step.state
      if (step.resolvedRiderPositions['vel_drive_w']) {
        lastWeightZ = step.resolvedRiderPositions['vel_drive_w'].z
      }
    }

    const cartState = kin.riders['vel_cart']
    const tapeState = kin.tapes['vel_tape']
    const gateState = kin.gates['vel_gate']

    // Exact Atwood-on-incline a = [0.05*9.8 + 0.30*9.8*(sin3° - 0.05*cos3°)] / (0.30 + 0.05) ≈ 1.420 m/s²
    const expectedA =
      (0.05 * 9.8 + 0.3 * 9.8 * (Math.sin((3 * Math.PI) / 180) - 0.05 * Math.cos((3 * Math.PI) / 180))) / 0.35
    expect(cartState.accelMs2).toBeCloseTo(expectedA, 2)
    expect(cartState.railCoordPx).toBeGreaterThan(cartState.startRailCoordPx + 200)
    expect(lastWeightZ).toBeLessThan(initWeightZ - 200)
    expect(Math.abs(kin.pulleyAnglesByTrackId['vel_track'])).toBeGreaterThan(10)

    // Paper tape punched real 50Hz dots and recovered acceleration via successive differences
    expect(tapeState.dotsCm.length).toBeGreaterThanOrEqual(15)
    expect(tapeState.measuredAccelMs2).toBeCloseTo(expectedA, 1)

    // Photogate detected passing cart and recorded realistic blocking time Δt = d / v (ms)
    expect(gateState.passCount).toBeGreaterThanOrEqual(1)
    expect(gateState.lastDeltaMs).toBeGreaterThan(2)

    // Detaching paper tape frees it from the track so students can place it beside the 30cm ruler
    const detachedItems = items.map((a) =>
      a.id === 'vel_tape' ? { ...a, y: 120, params: { ...a.params, detached: true } } : a
    )
    const detachedMount = solveSurfaceMounting(detachedItems)
    expect(detachedMount.byId['vel_tape']).toBeUndefined()
    expect(detachedMount.tapeLinks['vel_tape']).toBeUndefined()
  })

  it('conserves momentum during 1D elastic collision of two air-sliders on an air-track', () => {
    const items: ApparatusInstance[] = [
      { id: 'at', type: 'air-track', x: 0, y: 0, z: 0, rotation: 0, params: { airPumpOn: true, tiltDeg: 0 } },
      { id: 's1', type: 'air-slider', x: -160, y: 0, z: 0, rotation: 0, params: { massKg: 0.2, flagWidthMm: 10, initVelocityMs: 0.8 } },
      { id: 's2', type: 'air-slider', x: 40, y: 0, z: 0, rotation: 0, params: { massKg: 0.2, flagWidthMm: 10, initVelocityMs: 0 } }
    ]
    const mount = solveSurfaceMounting(items)
    expect(mount.byId['s1'].hostType).toBe('air-track')
    expect(mount.byId['s2'].hostType).toBe('air-track')

    let kin = createEmptyTrackKinematics()
    // Initialize
    kin = stepTrackKinematics(kin, items, [], mount, 1 / 60, true).state
    const pBefore = 0.2 * kin.riders['s1'].velocityPxS + 0.2 * kin.riders['s2'].velocityPxS

    for (let i = 0; i < 25; i++) {
      kin = stepTrackKinematics(kin, items, [], mount, 1 / 60, true).state
    }
    // Equal-mass nearly elastic collision transfers almost all velocity from s1 -> s2
    expect(kin.riders['s2'].velocityPxS).toBeGreaterThan(600)
    expect(kin.riders['s1'].velocityPxS).toBeLessThan(150)
    const pAfter = 0.2 * kin.riders['s1'].velocityPxS + 0.2 * kin.riders['s2'].velocityPxS
    expect(pAfter).toBeCloseTo(pBefore, -1) // within ~5 px/s due to tiny 0.002 air drag
  })

  it('automatically weighs objects placed on digital-scale pan and couples water-bath temperature into MNA thermistor', () => {
    const items: ApparatusInstance[] = [
      { id: 'scale', type: 'digital-scale', x: -200, y: 0, z: 0, rotation: 0, params: { sampleMassG: 0, tareG: 0 } },
      { id: 'w1', type: 'hooked-weight', x: -200, y: -10, z: 0, rotation: 0, params: { massGrams: '200' } },
      { id: 'heater', type: 'water-bath-heater', x: 200, y: 0, z: 0, rotation: 0, params: { targetTempC: 85, heaterOn: true } },
      { id: 'ntc', type: 'thermistor', x: 205, y: 5, z: 0, rotation: 0, params: { mode: 'ntc', temperatureC: 25 } },
      { id: 'psu', type: 'dc-power-supply', x: 380, y: 0, z: 0, rotation: 0, params: { voltage: 6, internalResistance: 0.2, powerOn: true } }
    ]
    const conns = [
      { id: 'c1', fromApparatusId: 'psu', fromPortId: 'pos', toApparatusId: 'ntc', toPortId: 't1', type: 'electrical' as const },
      { id: 'c2', fromApparatusId: 'ntc', fromPortId: 't2', toApparatusId: 'psu', toPortId: 'neg', type: 'electrical' as const }
    ]

    const snap = solveScenePhysics(items, conns)
    expect(snap.mounting.byId['w1'].z).toBe(44)
    expect(snap.apparatusOutputs['scale'].measuredMassG).toBe(200)

    expect(snap.apparatusOutputs['ntc'].coupledTempC).toBe(85)
    // At 85°C, NTC thermistor resistance drops dramatically below its 25°C value (100 Ω) and raises MNA current
    expect(Number(snap.apparatusOutputs['ntc'].resistance)).toBeLessThan(25)
    expect(Number(snap.apparatusOutputs['ntc'].current)).toBeGreaterThan(0.25)
  })

  it('simulates parabolic projectile motion with strobe trail (Exp 05) and vertical free-fall ticker tape (Exp 07)', () => {
    // Exp 05: Projectile motion
    const ppMount = solveSurfaceMounting(PRESET_PROJECTILE.apparatus)
    expect(ppMount.projectileByBallId['pp_ball'].chuteId).toBe('pp_chute')
    let ppKin = createEmptyTrackKinematics()
    for (let i = 0; i < 45; i++) {
      ppKin = stepTrackKinematics(ppKin, PRESET_PROJECTILE.apparatus, [], ppMount, 1 / 60, true).state
    }
    const proj = ppKin.projectiles['pp_ball']
    expect(proj.strobePoints.length).toBeGreaterThanOrEqual(4)
    expect(proj.x).toBeGreaterThan(ppMount.projectileByBallId['pp_ball'].lipWorldPx.x + 50)

    // Exp 07: Vertical free-fall mechanical energy ticker tape
    const meMount = solveSurfaceMounting(PRESET_MECHANICAL_ENERGY.apparatus)
    expect(meMount.freeFallByWeightId['me_weight'].tickerId).toBe('me_ticker')
    expect(meMount.tapeLinks['me_tape'].vertical).toBe(true)
    let meKin = createEmptyTrackKinematics()
    for (let i = 0; i < 20; i++) {
      meKin = stepTrackKinematics(meKin, PRESET_MECHANICAL_ENERGY.apparatus, [], meMount, 1 / 60, true).state
    }
    expect(meKin.freeFalls['me_weight'].zPx).toBeLessThan(meMount.freeFallByWeightId['me_weight'].startWeightZPx - 100)
    expect(meKin.tapes['me_tape'].dotsCm.length).toBeGreaterThanOrEqual(8)
  })

  it('simulates RC capacitor charge/discharge transient (Exp 08), double-slit fringes (Exp 15), and Boyle law coupling (Exp 20)', () => {
    // Exp 08: RC charging (+I) then discharging (-I)
    const rcMount = solveSurfaceMounting(PRESET_CAPACITOR_RC.apparatus, undefined, PRESET_CAPACITOR_RC.connections)
    let rcKin = createEmptyTrackKinematics()
    for (let i = 0; i < 60; i++) {
      rcKin = stepTrackKinematics(
        rcKin,
        PRESET_CAPACITOR_RC.apparatus,
        PRESET_CAPACITOR_RC.connections,
        rcMount,
        1 / 30,
        true
      ).state
    }
    const charged = rcKin.capacitors['rc_cap']
    expect(charged.voltageV).toBeGreaterThan(1.2)
    expect(charged.currentMa).toBeGreaterThan(0)

    const dischargeItems = PRESET_CAPACITOR_RC.apparatus.map((a) =>
      a.id === 'rc_spdt' ? { ...a, params: { ...a.params, throwPos: 'b' } } : a
    )
    const disStep = stepTrackKinematics(rcKin, dischargeItems, PRESET_CAPACITOR_RC.connections, rcMount, 1 / 30, true)
    expect(disStep.state.capacitors['rc_cap'].currentMa).toBeLessThan(0)
    expect(disStep.state.capacitors['rc_cap'].voltageV).toBeLessThan(charged.voltageV)

    // Exp 15: Double-slit optical bench fringe calculation
    const dsSnap = solveScenePhysics(PRESET_DOUBLE_SLIT.apparatus, [])
    expect(dsSnap.apparatusOutputs['ds_screen'].interferenceActive).toBe(true)
    expect(Number(dsSnap.apparatusOutputs['ds_screen'].interferenceFringeMm)).toBeGreaterThan(0.8)

    // Exp 20: Boyle's law syringe -> pressure sensor coupling
    const blSnap1 = solveScenePhysics(PRESET_BOYLE_LAW.apparatus, [])
    const p30 = Number(blSnap1.apparatusOutputs['bl_sensor'].coupledPressureKPa)
    expect(p30).toBeCloseTo(101.3, 1)

    const compressedItems = PRESET_BOYLE_LAW.apparatus.map((a) =>
      a.id === 'bl_syringe' ? { ...a, params: { ...a.params, volumeMl: 15 } } : a
    )
    const blSnap2 = solveScenePhysics(compressedItems, [])
    expect(Number(blSnap2.apparatusOutputs['bl_sensor'].coupledPressureKPa)).toBeCloseTo(202.6, 0)
  })

  it('collects assembled composite groups cleanly (host children + wired circuits) and translates them atomically with 1 undo step', () => {
    // Exp 01: dragging inclined track carries cart, ticker, gate, tape & pulley weight together, leaving ruler independent
    const exp1 = solveScenePhysics(PRESET_INCLINE_TICKER_TAPE.apparatus, PRESET_INCLINE_TICKER_TAPE.connections)
    const trackChildren = collectCompositeGroupIds(
      'vel_track',
      PRESET_INCLINE_TICKER_TAPE.apparatus,
      PRESET_INCLINE_TICKER_TAPE.connections,
      exp1.mounting,
      exp1.hanging,
      'children-only'
    )
    expect(new Set(trackChildren)).toEqual(
      new Set(['vel_track', 'vel_cart', 'vel_ticker', 'vel_gate', 'vel_tape', 'vel_drive_w'])
    )
    expect(trackChildren).not.toContain('vel_ruler')

    // Dragging a child alone in children-only mode leaves the track alone; full-assembly mode grabs all 6
    expect(
      collectCompositeGroupIds(
        'vel_cart',
        PRESET_INCLINE_TICKER_TAPE.apparatus,
        PRESET_INCLINE_TICKER_TAPE.connections,
        exp1.mounting,
        exp1.hanging,
        'children-only'
      )
    ).toEqual(['vel_cart'])
    expect(
      collectCompositeGroupIds(
        'vel_cart',
        PRESET_INCLINE_TICKER_TAPE.apparatus,
        PRESET_INCLINE_TICKER_TAPE.connections,
        exp1.mounting,
        exp1.hanging,
        'full-assembly'
      ).length
    ).toBe(6)

    // Exp 02: retort-stand automatically carries hung spring + stacked weights
    const exp2 = solveScenePhysics(PRESET_HOOKE_LAW.apparatus, PRESET_HOOKE_LAW.connections)
    const standGroup = collectCompositeGroupIds(
      'preset_stand_1',
      PRESET_HOOKE_LAW.apparatus,
      PRESET_HOOKE_LAW.connections,
      exp2.mounting,
      exp2.hanging,
      'children-only'
    )
    expect(new Set(standGroup)).toEqual(
      new Set(['preset_stand_1', 'preset_spring_1', 'preset_w1', 'preset_w2'])
    )

    // Exp 16: full-assembly mode groups wired coil + galvanometer while keeping unwired bar-magnet free
    const exp16 = solveScenePhysics(PRESET_LENZ_LAW.apparatus, PRESET_LENZ_LAW.connections)
    const lenzGroup = collectCompositeGroupIds(
      'lz_coil',
      PRESET_LENZ_LAW.apparatus,
      PRESET_LENZ_LAW.connections,
      exp16.mounting,
      exp16.hanging,
      'full-assembly'
    )
    expect(new Set(lenzGroup)).toEqual(new Set(['lz_coil', 'lz_galv']))
    expect(lenzGroup).not.toContain('lz_magnet')

    // Store batch move updates all members atomically and restores cleanly in 1 Undo
    const store = useLabStore.getState()
    store.loadSceneDocument(PRESET_LENZ_LAW)
    const coilBefore = useLabStore.getState().apparatus.find((a) => a.id === 'lz_coil')!
    const galvBefore = useLabStore.getState().apparatus.find((a) => a.id === 'lz_galv')!
    useLabStore.getState().moveApparatusGroup(
      [
        { id: 'lz_coil', x: coilBefore.x - 100, y: coilBefore.y + 40 },
        { id: 'lz_galv', x: galvBefore.x - 100, y: galvBefore.y + 40 }
      ],
      true
    )
    expect(useLabStore.getState().apparatus.find((a) => a.id === 'lz_coil')!.x).toBe(coilBefore.x - 100)
    expect(useLabStore.getState().apparatus.find((a) => a.id === 'lz_galv')!.x).toBe(galvBefore.x - 100)
    useLabStore.getState().undo()
    expect(useLabStore.getState().apparatus.find((a) => a.id === 'lz_coil')!.x).toBe(coilBefore.x)
    expect(useLabStore.getState().apparatus.find((a) => a.id === 'lz_galv')!.x).toBe(galvBefore.x)
  })

  it('requires real closed wiring for Faraday induction (Exp 16) and RC capacitor charging (Exp 08), and reverses polarity when swapping wires', () => {
    // Exp 16: moving bar magnet toward coil induces current ONLY when both wires close the loop
    const mount16 = solveSurfaceMounting(PRESET_LENZ_LAW.apparatus)
    let k16 = createEmptyTrackKinematics()
    k16 = stepTrackKinematics(k16, PRESET_LENZ_LAW.apparatus, PRESET_LENZ_LAW.connections, mount16, 1 / 60, false).state
    const movedMag = PRESET_LENZ_LAW.apparatus.map((a) => (a.id === 'lz_magnet' ? { ...a, x: -75 } : a))
    const closedStep = stepTrackKinematics(k16, movedMag, PRESET_LENZ_LAW.connections, mount16, 1 / 60, false)
    const closedUa = closedStep.state.inducedMicroAById['lz_galv'] ?? 0
    expect(Math.abs(closedUa)).toBeGreaterThan(20)

    // Swapping t1/t2 wires reverses galvanometer deflection sign!
    const swappedConns = PRESET_LENZ_LAW.connections.map((c) =>
      c.id === 'lz_w1' ? { ...c, toPortId: 'neg' } : c.id === 'lz_w2' ? { ...c, toPortId: 'pos' } : c
    )
    const swappedStep = stepTrackKinematics(k16, movedMag, swappedConns, mount16, 1 / 60, false)
    const swappedUa = swappedStep.state.inducedMicroAById['lz_galv'] ?? 0
    expect(Math.sign(swappedUa)).toBe(-Math.sign(closedUa))

    // Removing 1 wire opens the loop -> 0 μA induced!
    const openConns = PRESET_LENZ_LAW.connections.slice(0, 1)
    const openStep = stepTrackKinematics(k16, movedMag, openConns, mount16, 1 / 60, false)
    expect(openStep.state.inducedMicroAById['lz_galv'] ?? 0).toBe(0)

    // Exp 08: removing wires prevents RC charging completely
    const rcMount = solveSurfaceMounting(PRESET_CAPACITOR_RC.apparatus, undefined, [])
    let rcOpen = createEmptyTrackKinematics()
    for (let i = 0; i < 30; i++) {
      rcOpen = stepTrackKinematics(rcOpen, PRESET_CAPACITOR_RC.apparatus, [], rcMount, 1 / 30, true).state
    }
    expect(rcOpen.capacitors['rc_cap'].voltageV).toBe(0)
    expect(rcOpen.capacitors['rc_cap'].currentMa).toBe(0)
  })

  it('dynamically couples nearby spring-scales flat onto the force-composition board (Exp 03) and keeps benchtop instruments on the desk', () => {
    expect(PRESET_FORCE_COMPOSITION.settings.verticalBoard).toBe(true)
    const base = solveScenePhysics(PRESET_FORCE_COMPOSITION.apparatus, PRESET_FORCE_COMPOSITION.connections)
    const f1Base = Number(base.apparatusOutputs['fc_scale_a'].tensionN)
    const angBase = Number(base.apparatusOutputs['fc_board'].coupledAngleDeg)
    expect(f1Base).toBeGreaterThan(1.0)
    expect(angBase).toBeGreaterThan(90)
    // Spring scales lie flat on the vertical/horizontal board with S-hooks aimed straight toward node O!
    expect(base.apparatusOutputs['fc_scale_a'].flatOnBoard).toBe(true)
    expect(typeof base.apparatusOutputs['fc_scale_a'].pullYawWorldRad).toBe('number')
    const fb = base.mounting.forceBoardById['fc_board']
    const scaleA = PRESET_FORCE_COMPOSITION.apparatus.find((a) => a.id === 'fc_scale_a')!
    expect(Math.hypot(fb.scaleAHookWorldPx.x - scaleA.x, fb.scaleAHookWorldPx.y - scaleA.y)).toBeCloseTo(81, 0)
    expect(fb.scaleAHookWorldPx.x).toBeGreaterThan(scaleA.x)
    expect(fb.scaleAHookWorldPx.y).toBeLessThan(scaleA.y)

    // Dragging spring scale A farther outward increases its tension & updates the board resultant live!
    const pulled = PRESET_FORCE_COMPOSITION.apparatus.map((a) =>
      a.id === 'fc_scale_a' ? { ...a, x: -300, y: 120 } : a
    )
    const pulledSnap = solveScenePhysics(pulled, [])
    expect(Number(pulledSnap.apparatusOutputs['fc_scale_a'].tensionN)).toBeGreaterThan(f1Base + 0.5)
    expect(Number(pulledSnap.apparatusOutputs['fc_board'].coupledF1N)).toBeCloseTo(
      Number(pulledSnap.apparatusOutputs['fc_scale_a'].tensionN),
      2
    )

    // Bench containment: ammeter stays safely on desk (floorZ = 0, clamped inside desk); hooked-weight can drop off desk edge!
    expect(getFloorZForApparatus('ammeter', 950, 0)).toBe(0)
    expect(getDragBoundsXY('ammeter').maxX).toBeLessThan(800)
    expect(getFloorZForApparatus('hooked-weight', 950, 0)).toBe(-780)
  })

  it('seats multiple hooked-weights inside lab-cart recessed tray, lowers Newton 2nd Law acceleration a, carries them down the ramp, and weighs combined mass', () => {
    // Baseline #04: 350g cart + 100g hanging drive weight on 3.5° ramp (μ=0.06)
    const baseMount = solveSurfaceMounting(PRESET_NEWTON_SECOND.apparatus)
    const baseStep = stepTrackKinematics(
      createEmptyTrackKinematics(),
      PRESET_NEWTON_SECOND.apparatus,
      [],
      baseMount,
      1 / 60,
      true
    )
    const baseAccel = baseStep.state.riders['n2_cart'].accelMs2

    // Place 50g spare weight + an extra 200g weight straight into the cart's recessed tray!
    const cartOrig = PRESET_NEWTON_SECOND.apparatus.find((a) => a.id === 'n2_cart')!
    const loadedItems: ApparatusInstance[] = [
      ...PRESET_NEWTON_SECOND.apparatus.map((a) =>
        a.id === 'n2_spare_w' ? { ...a, x: cartOrig.x - 10, y: cartOrig.y, z: 0 } : a
      ),
      {
        id: 'n2_extra_w2',
        type: 'hooked-weight',
        label: '200g 配重钩码',
        x: cartOrig.x + 15,
        y: cartOrig.y,
        z: 0,
        rotation: 0,
        params: { massGrams: '200', finish: 'brass' }
      }
    ]
    const snap = solveScenePhysics(loadedItems, [])
    const cartPose = snap.mounting.byId['n2_cart']
    const w1Pose = snap.mounting.byId['n2_spare_w']
    const w2Pose = snap.mounting.byId['n2_extra_w2']

    // Both weights mount onto lab-cart (NOT inclined-track!), spaced side-by-side above cart tray at exact ramp pitch
    expect(w1Pose.hostId).toBe('n2_cart')
    expect(w1Pose.hostType).toBe('lab-cart')
    expect(w2Pose.hostId).toBe('n2_cart')
    expect(w1Pose.z).toBeGreaterThan(cartPose.z + 25)
    expect(w1Pose.pitchRad).toBeCloseTo(cartPose.pitchRad, 4)
    expect(w2Pose.x).toBeGreaterThan(w1Pose.x + 20)
    expect(snap.apparatusOutputs['n2_cart'].loadedMassG).toBe(250)
    expect(snap.apparatusOutputs['n2_cart'].loadedWeightCount).toBe(2)
    expect(snap.apparatusOutputs['n2_cart'].totalMassKg).toBeCloseTo(0.6, 3)

    // Composite drag of cart automatically includes both loaded weights!
    const cartGroup = collectCompositeGroupIds(
      'n2_cart',
      loadedItems,
      [],
      snap.mounting,
      snap.hanging,
      'children-only'
    )
    expect(new Set(cartGroup)).toEqual(new Set(['n2_cart', 'n2_spare_w', 'n2_extra_w2']))

    // Running simulation lowers acceleration according to M_eff = 0.35 + 0.25 = 0.60 kg and moves both weights WITH the cart!
    let kin = createEmptyTrackKinematics()
    let lastRes: Record<string, { x: number; y: number; z: number }> = {}
    for (let i = 0; i < 30; i++) {
      const step = stepTrackKinematics(kin, loadedItems, [], snap.mounting, 1 / 60, true)
      kin = step.state
      lastRes = step.resolvedRiderPositions
    }
    const loadedAccel = kin.riders['n2_cart'].accelMs2
    const rad = (3.5 * Math.PI) / 180
    const expectedLoadedA = (0.1 * 9.8 + 0.6 * 9.8 * (Math.sin(rad) - 0.06 * Math.cos(rad))) / 0.7
    expect(loadedAccel).toBeCloseTo(expectedLoadedA, 2)
    expect(loadedAccel).toBeLessThan(baseAccel - 0.6)
    // Both weights traveled forward along the track right inside the cart!
    expect(lastRes['n2_spare_w'].x).toBeGreaterThan(w1Pose.x + 100)
    expect(lastRes['n2_extra_w2'].x).toBeGreaterThan(w2Pose.x + 100)

    // Weighing the loaded cart on the digital-scale reads combined cart + cargo mass (350 + 250 = 600 g)!
    const scaleItems: ApparatusInstance[] = [
      { id: 'sc', type: 'digital-scale', x: 0, y: 0, z: 0, rotation: 0, params: { sampleMassG: 0, tareG: 0 } },
      { id: 'c', type: 'lab-cart', x: 0, y: -10, z: 0, rotation: 0, params: { massKg: 0.35 } },
      { id: 'w', type: 'hooked-weight', x: 0, y: -10, z: 0, rotation: 0, params: { massGrams: '200' } }
    ]
    const scaleSnap = solveScenePhysics(scaleItems, [])
    expect(scaleSnap.apparatusOutputs['sc'].measuredMassG).toBe(550)
  })
})
