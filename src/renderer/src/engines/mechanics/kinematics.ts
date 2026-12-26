import type { ApparatusInstance, Connection } from '@renderer/core/types'
import { getSurfaceFloorZPx } from './dynamics'
import { DEFAULT_GRAVITY, PX_PER_METER } from './hanging'
import {
  evalAirTrackPoint,
  evalCartCargoWorldPose,
  evalInclinedTrackPoint,
  hostLocalToWorldXY,
  type MountedPose,
  type MountingSolution
} from './mounting'

export interface TrackRiderDynState {
  railCoordPx: number
  velocityPxS: number
  wheelAngleRad: number
  accelMs2: number
  startRailCoordPx: number
}

export interface PhotogateDynState {
  blocked: boolean
  lastDeltaMs: number
  lastSpeedMs: number
  passCount: number
}

export interface PaperTapeDynState {
  dotsCm: number[]
  nextPunchSimSec: number
  measuredAccelMs2: number
  spanCm: number
}

export interface FreeFallDynState {
  zPx: number
  vzPxS: number
  startZPx: number
  landed: boolean
}

export interface ProjectileStrobePoint {
  x: number
  y: number
  z: number
  tSec: number
}

export interface ProjectileDynState {
  phase: 'chute' | 'flight' | 'landed'
  tInPhase: number
  x: number
  y: number
  z: number
  v0PxS: number
  nextStrobeSec: number
  strobePoints: ProjectileStrobePoint[]
}

export interface CapacitorTransientState {
  voltageV: number
  currentMa: number
  phase: 'charging' | 'discharging' | 'idle'
}

export interface TrackKinematicsState {
  riders: Record<string, TrackRiderDynState>
  gates: Record<string, PhotogateDynState>
  tapes: Record<string, PaperTapeDynState>
  freeFalls: Record<string, FreeFallDynState>
  projectiles: Record<string, ProjectileDynState>
  capacitors: Record<string, CapacitorTransientState>
  pulleyAnglesByTrackId: Record<string, number>
  inducedMicroAById: Record<string, number>
  prevMagnetPos: Record<string, { x: number; y: number }>
  elapsedSec: number
}

export function createEmptyTrackKinematics(): TrackKinematicsState {
  return {
    riders: {},
    gates: {},
    tapes: {},
    freeFalls: {},
    projectiles: {},
    capacitors: {},
    pulleyAnglesByTrackId: {},
    inducedMicroAById: {},
    prevMagnetPos: {},
    elapsedSec: 0
  }
}

/**
 * Pure real-time coupled kinematics, vertical free-fall, parabolic strobe projectile,
 * RC capacitor charging/discharging transient, and pole-aware Faraday induction engine.
 */
export function stepTrackKinematics(
  prev: TrackKinematicsState,
  apparatus: ApparatusInstance[],
  connections: Connection[],
  mounting: MountingSolution,
  dtSeconds: number,
  isRunning: boolean,
  gravity = DEFAULT_GRAVITY
): {
  state: TrackKinematicsState
  resolvedRiderPositions: Record<string, MountedPose>
  changed: boolean
} {
  const dt = Math.min(0.05, Math.max(0.001, dtSeconds))
  const byAppId = new Map(apparatus.map((a) => [a.id, a]))

  const nextRiders: Record<string, TrackRiderDynState> = { ...prev.riders }
  const nextGates: Record<string, PhotogateDynState> = { ...prev.gates }
  const nextTapes: Record<string, PaperTapeDynState> = { ...prev.tapes }
  const nextFreeFalls: Record<string, FreeFallDynState> = { ...prev.freeFalls }
  const nextProjectiles: Record<string, ProjectileDynState> = { ...prev.projectiles }
  const nextCapacitors: Record<string, CapacitorTransientState> = { ...prev.capacitors }
  const nextPulleyAngles: Record<string, number> = { ...prev.pulleyAnglesByTrackId }
  const resolvedRiderPositions: Record<string, MountedPose> = {}
  let changed = false

  const nextElapsed = isRunning ? prev.elapsedSec + dt : prev.elapsedSec

  // 1. Track riders: lab-cart on inclined-track (with optional Atwood pulley weight!) & air-slider on air-track
  const ridersByHost = new Map<string, { item: ApparatusInstance; mount: MountedPose }[]>()
  for (const item of apparatus) {
    if (item.type !== 'lab-cart' && item.type !== 'air-slider') continue
    const mount = mounting.byId[item.id]
    if (!mount || mount.railCoordPx === undefined || !mount.railBoundsPx) {
      delete nextRiders[item.id]
      continue
    }
    const list = ridersByHost.get(mount.hostId) ?? []
    list.push({ item, mount })
    ridersByHost.set(mount.hostId, list)

    if (!nextRiders[item.id]) {
      const initVMs = item.type === 'air-slider' ? Number(item.params.initVelocityMs ?? 0.45) : 0
      nextRiders[item.id] = {
        railCoordPx: mount.railCoordPx,
        velocityPxS: initVMs * PX_PER_METER,
        wheelAngleRad: 0,
        accelMs2: 0,
        startRailCoordPx: mount.railCoordPx
      }
    }
  }

  for (const [hostId, entries] of ridersByHost.entries()) {
    const host = byAppId.get(hostId)
    if (!host) continue

    if (host.type === 'inclined-track') {
      const angleDeg = Number(host.params.angleDeg ?? 10)
      const rad = (angleDeg * Math.PI) / 180
      const mu = Math.max(0, Number(host.params.frictionCoeff ?? host.params.friction ?? 0.08))

      for (const { item, mount } of entries) {
        const cur = nextRiders[item.id]
        const [minS, maxS] = mount.railBoundsPx!
        const baseCartM = Math.max(0.05, Number(item.params.massKg ?? 0.25))
        const cargoM = (mounting.cartCargoMassGramsByCartId[item.id] ?? 0) / 1000
        const cartM = baseCartM + cargoM
        const pulley = mounting.pulleyDrivesByCartId[item.id]
        const hangM = pulley ? pulley.weightMassKg : 0

        // Exact coupled Atwood-on-incline Newton 2nd Law: a = [m_hang*g + M*g*(sinθ - μ*cosθ)] / (M + m_hang)
        const netForceN = hangM * gravity + cartM * gravity * (Math.sin(rad) - mu * Math.cos(rad))
        const netAccelMs2 = netForceN > 0 ? netForceN / (cartM + hangM) : 0

        // If driven by a hanging weight over the end pulley, clamp travel so weight lands cleanly on tabletop (0) or lab floor (-780)!
        const maxTravelByWeight = pulley
          ? Math.max(10, pulley.initialWeightZPx - pulley.weightFloorZPx)
          : Infinity
        const effectiveMaxS = Math.min(maxS, cur.startRailCoordPx + maxTravelByWeight)

        let s = cur.railCoordPx
        let v = cur.velocityPxS
        let wheel = cur.wheelAngleRad

        if (isRunning && !item.locked) {
          if (s < effectiveMaxS - 0.5 || v < 0) {
            v += netAccelMs2 * PX_PER_METER * dt
            const ds = v * dt
            s += ds
            wheel -= ds / 11
            if (s >= effectiveMaxS) {
              s = effectiveMaxS
              v = 0
            } else if (s <= minS) {
              s = minS
              v = Math.max(0, v)
            }
            changed = true
          } else {
            v = 0
          }
        }

        nextRiders[item.id] = {
          ...cur,
          railCoordPx: s,
          velocityPxS: v,
          wheelAngleRad: wheel,
          accelMs2: netAccelMs2
        }

        const pt = evalInclinedTrackPoint(host, s, 0)
        const cartLivePose: MountedPose = {
          ...mount,
          x: pt.x,
          y: pt.y,
          z: pt.z,
          pitchRad: pt.pitchRad,
          railCoordPx: s
        }
        resolvedRiderPositions[item.id] = cartLivePose

        // Carry all weights placed inside this cart's recessed tray synchronously down the track!
        const cargoList = mounting.cartCargoByCartId[item.id]
        if (cargoList && cargoList.length > 0) {
          for (const cargo of cargoList) {
            const wMount = mounting.byId[cargo.weightId]
            if (!wMount) continue
            const wp = evalCartCargoWorldPose(
              cartLivePose,
              cargo.slotLocalX,
              cargo.slotLocalY,
              cargo.seatZ
            )
            resolvedRiderPositions[cargo.weightId] = {
              ...wMount,
              x: wp.x,
              y: wp.y,
              z: wp.z,
              rotation: wp.rotation,
              pitchRad: wp.pitchRad
            }
          }
        }

        // Synchronously drop the hanging pulley weight downward (past z=0 down to lab floor -780 off desk edge!) & spin pulley sheave
        if (pulley) {
          const wMount = mounting.byId[pulley.weightId]
          const pulledPx = Math.max(0, s - cur.startRailCoordPx)
          nextPulleyAngles[pulley.hostTrackId] = -pulleyAngleFromTravel(pulley.hostTrackId, pulledPx)
          if (wMount) {
            resolvedRiderPositions[pulley.weightId] = {
              ...wMount,
              z: Math.max(pulley.weightFloorZPx, pulley.initialWeightZPx - pulledPx)
            }
          }
        }
      }
    } else if (host.type === 'air-track') {
      const tiltDeg = Number(host.params.tiltDeg ?? 0)
      const rad = (tiltDeg * Math.PI) / 180
      const airOn = Boolean(host.params.airPumpOn ?? true)
      const mu = airOn ? 0.002 : 0.35
      const gravAccelPx = -gravity * Math.sin(rad) * PX_PER_METER

      for (const { item, mount } of entries) {
        const cur = nextRiders[item.id]
        const [minS, maxS] = mount.railBoundsPx!
        let s = cur.railCoordPx
        let v = cur.velocityPxS

        if (isRunning && !item.locked) {
          const fricDecelPx = mu * gravity * Math.cos(rad) * PX_PER_METER
          let aPx = gravAccelPx
          if (Math.abs(v) > 2) {
            aPx -= Math.sign(v) * fricDecelPx
          } else if (Math.abs(gravAccelPx) <= fricDecelPx) {
            aPx = 0
            v = 0
          }
          v += aPx * dt
          s += v * dt

          if (s >= maxS) {
            s = maxS
            v = -Math.abs(v) * 0.92
          } else if (s <= minS) {
            s = minS
            v = Math.abs(v) * 0.92
          }
          if (Math.abs(v) > 0.5) changed = true
        }

        nextRiders[item.id] = {
          ...cur,
          railCoordPx: s,
          velocityPxS: v,
          accelMs2: gravAccelPx / PX_PER_METER
        }
      }

      if (isRunning && entries.length >= 2) {
        for (let i = 0; i < entries.length; i++) {
          for (let j = i + 1; j < entries.length; j++) {
            const a = entries[i].item
            const b = entries[j].item
            const sa = nextRiders[a.id]
            const sb = nextRiders[b.id]
            const sep = sb.railCoordPx - sa.railCoordPx
            const minSep = 110
            if (Math.abs(sep) < minSep) {
              const dir = sep >= 0 ? 1 : -1
              const relV = (sb.velocityPxS - sa.velocityPxS) * dir
              if (relV < 0) {
                const m1 = Math.max(0.05, Number(a.params.massKg ?? 0.2))
                const m2 = Math.max(0.05, Number(b.params.massKg ?? 0.2))
                const e = 0.95
                const v1 = sa.velocityPxS
                const v2 = sb.velocityPxS
                sa.velocityPxS = ((m1 - e * m2) * v1 + (1 + e) * m2 * v2) / (m1 + m2)
                sb.velocityPxS = ((m2 - e * m1) * v2 + (1 + e) * m1 * v1) / (m1 + m2)
                const overlap = (minSep - Math.abs(sep)) * 0.5 + 0.5
                sa.railCoordPx -= dir * overlap
                sb.railCoordPx += dir * overlap
                changed = true
              }
            }
          }
        }
      }

      const seatZ = airOn ? 38.8 : 37.8
      for (const { item, mount } of entries) {
        const cur = nextRiders[item.id]
        const pt = evalAirTrackPoint(host, cur.railCoordPx, seatZ)
        resolvedRiderPositions[item.id] = {
          ...mount,
          x: pt.x,
          y: pt.y,
          z: pt.z,
          pitchRad: pt.pitchRad,
          railCoordPx: cur.railCoordPx
        }
      }
    }
  }

  // 2. Vertical Free-Fall Ticker Tape (Exp 07 — Conservation of Mechanical Energy)
  for (const ff of Object.values(mounting.freeFallByWeightId)) {
    const wMount = mounting.byId[ff.weightId]
    if (!wMount) continue
    let cur = nextFreeFalls[ff.weightId]
    if (!cur) {
      cur = { zPx: ff.startWeightZPx, vzPxS: 0, startZPx: ff.startWeightZPx, landed: false }
    }
    if (isRunning && !cur.landed) {
      let vz = cur.vzPxS + gravity * PX_PER_METER * dt
      let z = cur.zPx - vz * dt
      let landed = false
      if (z <= 0) {
        z = 0
        vz = 0
        landed = true
      }
      cur = { ...cur, zPx: z, vzPxS: vz, landed }
      changed = true
    }
    nextFreeFalls[ff.weightId] = cur
    resolvedRiderPositions[ff.weightId] = {
      ...wMount,
      z: cur.zPx
    }

    if (ff.tapeId) {
      const ticker = byAppId.get(ff.tickerId)
      const powerOn = Boolean(ticker?.params.powerOn ?? true)
      const freqHz = Math.max(10, Number(ticker?.params.freqHz ?? 50))
      const periodSec = 1 / freqHz
      const droppedPx = Math.max(0, cur.startZPx - cur.zPx)
      const curTape = nextTapes[ff.tapeId] ?? {
        dotsCm: [],
        nextPunchSimSec: 0,
        measuredAccelMs2: 0,
        spanCm: Math.max(12, (ff.tickerZPx + 60 - cur.zPx) / 10)
      }
      let dots = curTape.dotsCm
      let nextPunch = curTape.nextPunchSimSec
      let measuredA = curTape.measuredAccelMs2

      if (isRunning && powerOn && !cur.landed && nextElapsed >= nextPunch) {
        const added: number[] = []
        let guard = 0
        while (nextPunch <= nextElapsed && guard < 4) {
          guard++
          const ov = Math.max(0, nextElapsed - nextPunch)
          const exactPx = Math.max(0, droppedPx - cur.vzPxS * ov + 0.5 * gravity * PX_PER_METER * ov * ov)
          added.push(Number((exactPx / 10).toFixed(3)))
          nextPunch += periodSec
        }
        dots = [...dots, ...added].slice(-80)
        if (dots.length >= 6) {
          const n = dots.length
          const dx1 = (dots[n - 2] - dots[n - 3]) / 100
          const dx2 = (dots[n - 1] - dots[n - 2]) / 100
          measuredA = Math.max(0, (dx2 - dx1) / (periodSec * periodSec))
        }
        changed = true
      }

      const topZ = ff.tickerZPx + 40
      const botZ = cur.zPx + 32
      const spanCm = Math.max(8, (topZ - botZ) / 10)
      nextTapes[ff.tapeId] = { dotsCm: dots, nextPunchSimSec: nextPunch, measuredAccelMs2: measuredA, spanCm }
      const tapeMount = mounting.byId[ff.tapeId]
      if (tapeMount) {
        resolvedRiderPositions[ff.tapeId] = {
          ...tapeMount,
          z: (topZ + botZ) / 2
        }
      }
    }
  }

  // 3. Parabolic Projectile Motion & 3D Strobe Flash Trail (Exp 05)
  for (const stage of Object.values(mounting.projectileByBallId)) {
    const bMount = mounting.byId[stage.ballId]
    if (!bMount) continue
    const cam = stage.strobeCameraId ? byAppId.get(stage.strobeCameraId) : undefined
    const strobeHz = Math.max(5, Math.min(50, Number(cam?.params.freqHz ?? 20)))
    const strobeInterval = 1 / strobeHz
    // Exit horizontal speed v0 = √(2 g h_eff) with gentle rolling factor (5/7 for solid sphere!)
    const hEffM = Math.max(0.05, stage.releaseHeightCm / 100)
    const v0PxS = Math.sqrt((10 / 7) * gravity * hEffM) * PX_PER_METER

    let cur = nextProjectiles[stage.ballId]
    if (!cur) {
      cur = {
        phase: 'chute',
        tInPhase: 0,
        x: bMount.x,
        y: bMount.y,
        z: bMount.z,
        v0PxS,
        nextStrobeSec: 0,
        strobePoints: []
      }
    }

    if (isRunning && cur.phase !== 'landed') {
      if (cur.phase === 'chute') {
        const chuteHost = byAppId.get(stage.chuteId)
        const nextT = cur.tInPhase + dt
        const frac = Math.min(1, nextT / 0.28)
        const ease = frac * frac
        let nx = bMount.x + (stage.lipWorldPx.x - bMount.x) * ease
        let ny = bMount.y + (stage.lipWorldPx.y - bMount.y) * ease
        let nz = bMount.z + (stage.lipWorldPx.z - bMount.z) * ease
        if (chuteHost) {
          // Follow exact quarter-ellipse curved stainless rail + horizontal lip!
          const tStart = Math.PI * 1.045 + Math.max(0, Math.min(1, (24 - stage.releaseHeightCm) / 19)) * (Math.PI * 1.44 - Math.PI * 1.045)
          const hostZ = chuteHost.z ?? 0
          if (ease < 0.78) {
            const arcU = ease / 0.78
            const th = tStart + arcU * (Math.PI * 1.5 - tStart)
            const w = hostLocalToWorldXY(chuteHost, 65 + 222 * Math.cos(th), 0)
            nx = w.x
            ny = w.y
            nz = hostZ + 238 + 168 * Math.sin(th) + 8
          } else {
            const lipU = (ease - 0.78) / 0.22
            const w = hostLocalToWorldXY(chuteHost, 65 + lipU * 107, 0)
            nx = w.x
            ny = w.y
            nz = hostZ + 74
          }
        }
        cur = {
          ...cur,
          phase: frac >= 1 ? 'flight' : 'chute',
          tInPhase: frac >= 1 ? 0 : nextT,
          x: nx,
          y: ny,
          z: nz,
          v0PxS,
          nextStrobeSec: 0
        }
        changed = true
      } else if (cur.phase === 'flight') {
        const nextT = cur.tInPhase + dt
        const fx = stage.lipWorldPx.x + stage.launchDirXY.x * cur.v0PxS * nextT
        const fy = stage.lipWorldPx.y + stage.launchDirXY.y * cur.v0PxS * nextT
        const fz = stage.lipWorldPx.z - 0.5 * gravity * PX_PER_METER * nextT * nextT
        const landZ = getSurfaceFloorZPx(fx, fy) + 12
        const strobePoints = [...cur.strobePoints]
        let nextStrobe = cur.nextStrobeSec
        while (nextStrobe <= nextT && strobePoints.length < 24) {
          const sx = stage.lipWorldPx.x + stage.launchDirXY.x * cur.v0PxS * nextStrobe
          const sy = stage.lipWorldPx.y + stage.launchDirXY.y * cur.v0PxS * nextStrobe
          const sFloor = getSurfaceFloorZPx(sx, sy) + 8
          const sz = Math.max(sFloor, stage.lipWorldPx.z - 0.5 * gravity * PX_PER_METER * nextStrobe * nextStrobe)
          strobePoints.push({ x: sx, y: sy, z: sz, tSec: Number(nextStrobe.toFixed(3)) })
          nextStrobe += strobeInterval
        }
        const landed = fz <= landZ
        cur = {
          ...cur,
          phase: landed ? 'landed' : 'flight',
          tInPhase: nextT,
          x: fx,
          y: fy,
          z: Math.max(landZ, fz),
          nextStrobeSec: nextStrobe,
          strobePoints
        }
        changed = true
      }
    }

    nextProjectiles[stage.ballId] = cur
    resolvedRiderPositions[stage.ballId] = {
      ...bMount,
      x: cur.x,
      y: cur.y,
      z: cur.z
    }
  }

  // 4. Photogate light-blocking timing (Δt = flagWidth / v)
  for (const gate of apparatus) {
    if (gate.type !== 'photogate-timer') continue
    const gateMount = mounting.byId[gate.id]
    if (!gateMount || gateMount.railCoordPx === undefined) continue

    const curGate = nextGates[gate.id] ?? {
      blocked: false,
      lastDeltaMs: Number(gate.params.lastDeltaMs ?? 0),
      lastSpeedMs: 0,
      passCount: 0
    }

    const sameTrackRiders = ridersByHost.get(gateMount.hostId) ?? []
    let nowBlocked = false
    let nextDelta = curGate.lastDeltaMs
    let nextSpeed = curGate.lastSpeedMs
    let nextCount = curGate.passCount

    for (const { item } of sameTrackRiders) {
      const rState = nextRiders[item.id]
      if (!rState) continue
      const prevS = prev.riders[item.id]?.railCoordPx ?? rState.railCoordPx
      const currS = rState.railCoordPx
      const flagMm = Math.max(5, Number(item.params.flagWidthMm ?? 12))
      const flagHalfPx = flagMm * 0.5
      const gateS = gateMount.railCoordPx
      const insideNow = Math.abs(currS - gateS) <= flagHalfPx
      // Continuous swept-interval crossing prevents fast riders from tunneling past thin 10mm flags!
      const sweptCross =
        gateS >= Math.min(prevS, currS) - flagHalfPx && gateS <= Math.max(prevS, currS) + flagHalfPx
      if (insideNow) nowBlocked = true
      if (sweptCross) {
        const speedMs = Math.abs(rState.velocityPxS) / PX_PER_METER
        if (!curGate.blocked && speedMs > 0.02) {
          nextSpeed = speedMs
          nextDelta = flagMm / speedMs
          nextCount += 1
          changed = true
        }
      }
    }

    if (nowBlocked !== curGate.blocked) changed = true
    nextGates[gate.id] = {
      blocked: nowBlocked,
      lastDeltaMs: nextDelta,
      lastSpeedMs: nextSpeed,
      passCount: nextCount
    }
  }

  // 5. Horizontal / Inclined Ticker Timer 50 Hz Paper-Tape Dot Punching (sub-frame exact grid!)
  for (const link of Object.values(mounting.tapeLinks)) {
    if (link.vertical || !link.tickerId || !link.cartId) continue
    const ticker = byAppId.get(link.tickerId)
    const cartState = nextRiders[link.cartId]
    const tkMount = mounting.byId[link.tickerId]
    if (!ticker || !cartState) continue

    const powerOn = Boolean(ticker.params.powerOn ?? true)
    const freqHz = Math.max(10, Number(ticker.params.freqHz ?? 50))
    const periodSec = 1 / freqHz

    const liveSpanCm =
      tkMount?.railCoordPx !== undefined
        ? Math.max(4, (cartState.railCoordPx - 64 - (tkMount.railCoordPx + 24)) / 10)
        : link.spanCm

    const curTape = nextTapes[link.tapeId] ?? {
      dotsCm: [],
      nextPunchSimSec: 0,
      measuredAccelMs2: 0,
      spanCm: liveSpanCm
    }

    const pulledPx = Math.max(0, cartState.railCoordPx - cartState.startRailCoordPx)
    let dots = curTape.dotsCm
    let nextPunch = curTape.nextPunchSimSec
    let measuredA = curTape.measuredAccelMs2

    if (isRunning && powerOn && Math.abs(cartState.velocityPxS) > 1 && nextElapsed >= nextPunch) {
      const added: number[] = []
      let guard = 0
      while (nextPunch <= nextElapsed && guard < 4) {
        guard++
        const overshootSec = Math.max(0, nextElapsed - nextPunch)
        const exactPx = Math.max(
          0,
          pulledPx -
            cartState.velocityPxS * overshootSec +
            0.5 * cartState.accelMs2 * PX_PER_METER * overshootSec * overshootSec
        )
        added.push(Number((exactPx / 10).toFixed(3)))
        nextPunch += periodSec
      }
      dots = [...dots, ...added].slice(-80)
      if (dots.length >= 11) {
        const s1M = (dots[5] - dots[0]) / 100
        const s2M = (dots[10] - dots[5]) / 100
        const tBig = periodSec * 5
        measuredA = Math.max(0, (s2M - s1M) / (tBig * tBig))
      } else if (dots.length >= 3) {
        const n = dots.length
        const dx1 = (dots[n - 2] - dots[n - 3]) / 100
        const dx2 = (dots[n - 1] - dots[n - 2]) / 100
        measuredA = Math.max(0, (dx2 - dx1) / (periodSec * periodSec))
      }
      changed = true
    }

    nextTapes[link.tapeId] = {
      dotsCm: dots,
      nextPunchSimSec: nextPunch,
      measuredAccelMs2: measuredA,
      spanCm: liveSpanCm
    }
  }

  // Helper: wire-net equivalence for verifying real closed loops in RC & Faraday induction
  const elecConns = connections.filter((c) => c.type === 'electrical')
  const parentNet = new Map<string, string>()
  const findNet = (k: string): string => {
    let cur = k
    while (parentNet.has(cur) && parentNet.get(cur) !== cur) {
      cur = parentNet.get(cur)!
    }
    return cur
  }
  const unionNet = (a: string, b: string) => {
    const ra = findNet(a)
    const rb = findNet(b)
    if (ra !== rb) parentNet.set(ra, rb)
  }
  const pKey = (id: string, port: string) => `${id}::${port}`
  for (const c of elecConns) {
    unionNet(pKey(c.fromApparatusId, c.fromPortId), pKey(c.toApparatusId, c.toPortId))
  }

  // 6. Real Wired RC Capacitor Charging / Discharging Exponential Transient (Exp 08)
  const capacitors = apparatus.filter((a) => a.type === 'capacitor')
  if (capacitors.length > 0) {
    // Build conductive adjacency among wire nets (respecting SPDT/SPST switch position & actual wires!)
    const netAdj = new Map<string, Set<string>>()
    const bridgeNet = (k1: string, k2: string) => {
      const r1 = findNet(k1)
      const r2 = findNet(k2)
      if (r1 === r2) return
      if (!netAdj.has(r1)) netAdj.set(r1, new Set())
      if (!netAdj.has(r2)) netAdj.set(r2, new Set())
      netAdj.get(r1)!.add(r2)
      netAdj.get(r2)!.add(r1)
    }
    let activeResistorOhm = 0
    for (const item of apparatus) {
      if (item.type === 'fixed-resistor' || item.type === 'resistance-box') {
        bridgeNet(pKey(item.id, 't1'), pKey(item.id, 't2'))
        activeResistorOhm += Math.max(10, Number(item.params.resistance ?? 1000))
      } else if (item.type === 'galvanometer' || item.type === 'microammeter') {
        bridgeNet(pKey(item.id, 'pos'), pKey(item.id, 'neg'))
      } else if (item.type === 'ammeter') {
        bridgeNet(pKey(item.id, 'neg'), pKey(item.id, 'r06'))
        bridgeNet(pKey(item.id, 'neg'), pKey(item.id, 'r3'))
      } else if (item.type === 'spst-switch' && Boolean(item.params.closed ?? false)) {
        bridgeNet(pKey(item.id, 't1'), pKey(item.id, 't2'))
      } else if (item.type === 'spdt-switch') {
        const pos = String(item.params.throwPos ?? 'a')
        if (pos === 'a') bridgeNet(pKey(item.id, 'com'), pKey(item.id, 'a'))
        if (pos === 'b') bridgeNet(pKey(item.id, 'com'), pKey(item.id, 'b'))
      }
    }
    const netConnected = (kStart: string, kGoal: string): boolean => {
      const s = findNet(kStart)
      const g = findNet(kGoal)
      if (s === g) return true
      const seen = new Set<string>([s])
      const q = [s]
      while (q.length > 0) {
        const cur = q.shift()!
        const nexts = netAdj.get(cur)
        if (!nexts) continue
        for (const nxt of nexts) {
          if (nxt === g) return true
          if (!seen.has(nxt)) {
            seen.add(nxt)
            q.push(nxt)
          }
        }
      }
      return false
    }

    const rOhm = Math.max(100, activeResistorOhm || 1000)
    const psus = apparatus.filter((a) => a.type === 'dc-power-supply')

    for (const cap of capacitors) {
      const cF = Math.max(10, Number(cap.params.capacitanceUf ?? 1000)) * 1e-6
      const tau = Math.max(0.15, rOhm * cF)
      const cur = nextCapacitors[cap.id] ?? { voltageV: 0, currentMa: 0, phase: 'idle' as const }

      // Check if wired to a live DC power supply in a closed charging loop
      let chargingSourceV: number | null = null
      for (const psu of psus) {
        const fwd =
          netConnected(pKey(cap.id, 'pos'), pKey(psu.id, 'pos')) &&
          netConnected(pKey(cap.id, 'neg'), pKey(psu.id, 'neg'))
        const rev =
          netConnected(pKey(cap.id, 'pos'), pKey(psu.id, 'neg')) &&
          netConnected(pKey(cap.id, 'neg'), pKey(psu.id, 'pos'))
        if (fwd || rev) {
          chargingSourceV = Boolean(psu.params.powerOn ?? true) ? Number(psu.params.voltage ?? 6) : 0
          break
        }
      }
      // Or wired across a closed passive discharge path (without PSU in the loop)
      const dischargeClosed = chargingSourceV === null && netConnected(pKey(cap.id, 'pos'), pKey(cap.id, 'neg'))

      if (chargingSourceV === null && !dischargeClosed) {
        // Open circuit: capacitor holds its stored voltage with zero current!
        if (Math.abs(cur.currentMa) > 0.001 || cur.phase !== 'idle') {
          nextCapacitors[cap.id] = { voltageV: cur.voltageV, currentMa: 0, phase: 'idle' }
          changed = true
        } else {
          nextCapacitors[cap.id] = cur
        }
        continue
      }

      const targetV = chargingSourceV !== null ? chargingSourceV : 0
      const phase: 'charging' | 'discharging' = chargingSourceV !== null ? 'charging' : 'discharging'
      const diff = targetV - cur.voltageV
      if (Math.abs(diff) > 0.004) {
        const nextV = targetV - diff * Math.exp(-dt / tau)
        const nextIMa = ((targetV - nextV) / rOhm) * 1000
        nextCapacitors[cap.id] = { voltageV: nextV, currentMa: nextIMa, phase }
        changed = true
      } else if (Math.abs(cur.currentMa) > 0.001) {
        nextCapacitors[cap.id] = { voltageV: targetV, currentMa: 0, phase }
        changed = true
      } else {
        nextCapacitors[cap.id] = { voltageV: targetV, currentMa: 0, phase }
      }
    }
  }

  // 7. True Closed-Loop Pole- & Wiring-Aware Faraday Electromagnetic Induction (Exp 16 — Lenz's Law)
  const inducedMicroAById: Record<string, number> = {}
  const decay = Math.exp(-dt / 0.22)
  for (const [mid, prevUa] of Object.entries(prev.inducedMicroAById)) {
    const decayed = prevUa * decay
    if (Math.abs(decayed) > 0.6) {
      inducedMicroAById[mid] = decayed
      changed = true
    }
  }

  const nextPrevMagnetPos: Record<string, { x: number; y: number }> = {}
  const magnets = apparatus.filter((a) => a.type === 'bar-magnet')
  const coils = apparatus.filter((a) => a.type === 'inductor-coil')
  const meters = apparatus.filter((a) => a.type === 'galvanometer' || a.type === 'microammeter')

  for (const mag of magnets) {
    const prevPos = prev.prevMagnetPos[mag.id]
    nextPrevMagnetPos[mag.id] = { x: mag.x, y: mag.y }
    if (!prevPos) continue
    const vx = (mag.x - prevPos.x) / dt
    const vy = (mag.y - prevPos.y) / dt
    const speed = Math.hypot(vx, vy)
    if (speed < 4) continue

    // Bar magnet N-pole points along local -X; flipping magnet 180° reverses flux polarity!
    const mRad = (mag.rotation * Math.PI) / 180
    const nDirX = -Math.cos(mRad)
    const nDirY = -Math.sin(mRad)

    for (const coil of coils) {
      const dx = coil.x - mag.x
      const dy = coil.y - mag.y
      const dist = Math.hypot(dx, dy)
      if (dist > 220) continue
      const approach = (vx * dx + vy * dy) / Math.max(15, dist)
      const poleSign = (nDirX * dx + nDirY * dy) / Math.max(15, dist)
      const polarity = poleSign >= 0 ? 1 : -1
      const turns = Number(coil.params.turns ?? 200)
      const coreGain = coil.params.hasIronCore ? 2.4 : 1.0
      const fluxFalloff = 1 / Math.pow(1 + dist / 70, 2)
      const inducedUa = Math.max(
        -290,
        Math.min(290, polarity * approach * 0.65 * (turns / 200) * coreGain * fluxFalloff)
      )

      const netT1 = findNet(pKey(coil.id, 't1'))
      const netT2 = findNet(pKey(coil.id, 't2'))
      if (netT1 === netT2) continue

      // Require BOTH coil terminals wired in a closed loop to the meter (swapping wires reverses deflection!)
      for (const meter of meters) {
        const netPos = findNet(pKey(meter.id, 'pos'))
        const netNeg = findNet(pKey(meter.id, 'neg'))
        let wireSign = 0
        if (netT1 === netPos && netT2 === netNeg) wireSign = 1
        else if (netT1 === netNeg && netT2 === netPos) wireSign = -1
        if (wireSign === 0) continue

        const combined = Math.max(-295, Math.min(295, (inducedMicroAById[meter.id] ?? 0) * 0.45 + wireSign * inducedUa))
        inducedMicroAById[meter.id] = combined
        changed = true
      }
    }
  }

  return {
    state: {
      riders: nextRiders,
      gates: nextGates,
      tapes: nextTapes,
      freeFalls: nextFreeFalls,
      projectiles: nextProjectiles,
      capacitors: nextCapacitors,
      pulleyAnglesByTrackId: nextPulleyAngles,
      inducedMicroAById,
      prevMagnetPos: nextPrevMagnetPos,
      elapsedSec: nextElapsed
    },
    resolvedRiderPositions,
    changed
  }
}

function pulleyAngleFromTravel(_trackId: string, pulledPx: number): number {
  return pulledPx / 14.5 // brass sheave radius = 14.5 px
}
