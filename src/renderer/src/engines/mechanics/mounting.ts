import type { ApparatusInstance, Connection } from '@renderer/core/types'
import { calcIdealGasPressureKPa } from '../thermo'
import { calcDoubleSlitFringeMm } from '../modern'
import { getSurfaceFloorZPx } from './dynamics'
import type { HangingSolution } from './hanging'

/**
 * Pure 3D spatial surface-mounting, rail-docking, pulley-weight drive coupling,
 * vertical free-fall ticker setup, projectile chute staging, scale weighing,
 * thermal bath / Boyle pressure coupling, and optical bench interference solver.
 *
 * Units: 10 logical px = 1 cm = 0.1 Three.js unit.
 * Yaw convention: clockwise degrees in top-down XY matching Three.js rotY = -deg * PI / 180.
 */

export interface MountedPose {
  apparatusId: string
  hostId: string
  hostType: string
  x: number
  y: number
  z: number
  rotation: number
  pitchRad: number
  railCoordPx?: number
  railBoundsPx?: [number, number]
  mountLabel: string
}

export interface TapeCouplingLink {
  tapeId: string
  tickerId?: string
  cartId?: string
  weightId?: string
  hostTrackId?: string
  vertical?: boolean
  spanCm: number
  startWorldPx: { x: number; y: number; z: number }
  endWorldPx: { x: number; y: number; z: number }
  rotation: number
  pitchRad: number
}

export interface PulleyDriveLink {
  hostTrackId: string
  cartId: string
  weightId: string
  weightMassKg: number
  pulleyWorldPx: { x: number; y: number; z: number }
  initialWeightZPx: number
  /** Supporting floor beneath the hanging weight: 0 over tabletop, -780 off the table edge! */
  weightFloorZPx: number
}

export interface FreeFallTickerLink {
  tickerId: string
  weightId: string
  tapeId?: string
  startWeightZPx: number
  tickerZPx: number
}

export interface ProjectileStageLink {
  chuteId: string
  ballId: string
  strobeCameraId?: string
  releaseHeightCm: number
  lipWorldPx: { x: number; y: number; z: number }
  launchDirXY: { x: number; y: number }
}

export interface DoubleSlitScreenData {
  screenId: string
  wavelengthNm: number
  slitSeparationMm: number
  screenDistanceCm: number
  fringeSpacingMm: number
  active: boolean
}

export interface ForceBoardCouplingData {
  boardId: string
  scaleAId: string
  scaleBId?: string
  f1N: number
  f2N: number
  angleBetweenDeg: number
  resultantN: number
  nodeWorldPx: { x: number; y: number; z: number }
  scaleAHookWorldPx: { x: number; y: number; z: number }
  scaleBHookWorldPx?: { x: number; y: number; z: number }
  scaleALocalXY: { x: number; y: number }
  scaleBLocalXY?: { x: number; y: number }
}

export interface CartCargoEntry {
  weightId: string
  slotLocalX: number
  slotLocalY: number
  seatZ: number
  massGrams: number
}

export interface MountingSolution {
  byId: Record<string, MountedPose>
  scaleMassGramsByHostId: Record<string, number>
  cartCargoByCartId: Record<string, CartCargoEntry[]>
  cartCargoMassGramsByCartId: Record<string, number>
  coupledTempCById: Record<string, number>
  coupledPressureKPaById: Record<string, number>
  coupledScaleTensionById: Record<string, number>
  coupledScaleFlatPoseById: Record<string, { pullYawWorldRad: number }>
  forceBoardById: Record<string, ForceBoardCouplingData>
  tapeLinks: Record<string, TapeCouplingLink>
  pulleyDrivesByCartId: Record<string, PulleyDriveLink>
  freeFallByWeightId: Record<string, FreeFallTickerLink>
  projectileByBallId: Record<string, ProjectileStageLink>
  doubleSlitByScreenId: Record<string, DoubleSlitScreenData>
}

export interface MountHostHighlight {
  hostId: string
  hostType: string
  x: number
  y: number
  z: number
  rotation: number
  widthPx: number
  depthPx: number
  label: string
}

const INCLINED_RIDERS = new Set([
  'lab-cart',
  'ticker-timer',
  'photogate-timer',
  'paper-tape',
  'hooked-weight',
  'collision-ball'
])

const AIR_TRACK_RIDERS = new Set(['air-slider', 'photogate-timer', 'ticker-timer'])

const OPTICAL_BENCH_RIDERS = new Set([
  'convex-lens',
  'concave-lens',
  'light-screen',
  'point-light-source',
  'parallel-light-source',
  'slit-plate',
  'micrometer-eyepiece',
  'polarizer',
  'plane-mirror',
  'laser-pointer',
  'monochromatic-uv-lamp'
])

const NON_WEIGHABLE_TYPES = new Set([
  'digital-scale',
  'inclined-track',
  'air-track',
  'optical-bench',
  'retort-stand',
  'water-bath-heater',
  'oil-film-tray',
  'ripple-tank',
  'oscilloscope',
  'centripetal-demo',
  'rubber-band-board',
  'alpha-scattering-rig',
  'atomic-spectrometer',
  'paper-tape'
])

const THERMAL_SENSORS = new Set(['thermometer', 'thermistor', 'gas-syringe'])

export function hostLocalToWorldXY(
  host: Pick<ApparatusInstance, 'x' | 'y' | 'rotation'>,
  lx: number,
  ly: number
): { x: number; y: number } {
  const rad = (host.rotation * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    x: host.x + lx * cos - ly * sin,
    y: host.y + lx * sin + ly * cos
  }
}

export function worldToHostLocalXY(
  host: Pick<ApparatusInstance, 'x' | 'y' | 'rotation'>,
  wx: number,
  wy: number
): { lx: number; ly: number } {
  const dx = wx - host.x
  const dy = wy - host.y
  const rad = (host.rotation * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    lx: dx * cos + dy * sin,
    ly: -dx * sin + dy * cos
  }
}

/** Base pedestal elevation (px) of an inclined-track when elevated for pulley-weight drop */
export function getInclinedTrackBaseZPx(host: ApparatusInstance): number {
  return Math.max(0, Math.min(340, Number(host.params.baseHeightCm ?? 0) * 10))
}

/** Resolve exact world (x, y, z) and pitch along an inclined-track at ramp coordinate sPx */
export function evalInclinedTrackPoint(
  host: ApparatusInstance,
  sPx: number,
  extraNormalPx = 0
): { x: number; y: number; z: number; pitchRad: number } {
  const lenPx = Math.max(400, Math.min(1000, Number(host.params.lengthCm ?? 60) * 10))
  const halfLen = lenPx / 2
  const angleDeg = Number(host.params.angleDeg ?? 10)
  const rad = (angleDeg * Math.PI) / 180
  const baseZ = getInclinedTrackBaseZPx(host)
  const normalOffset = 8.4 + extraNormalPx
  const dxFromPivot = sPx - halfLen
  const localX = halfLen + dxFromPivot * Math.cos(rad) + normalOffset * Math.sin(rad)
  const localZ = Math.max(0, baseZ + 8 - dxFromPivot * Math.sin(rad) + normalOffset * Math.cos(rad))
  const w = hostLocalToWorldXY(host, localX, 0)
  return { x: w.x, y: w.y, z: localZ, pitchRad: -rad }
}

/** Resolve exact world position of an inclined-track's right grooved brass end pulley */
export function evalInclinedPulleyWorldPx(host: ApparatusInstance): { x: number; y: number; z: number } {
  const lenPx = Math.max(400, Math.min(1000, Number(host.params.lengthCm ?? 60) * 10))
  const halfLen = lenPx / 2
  const angleDeg = Number(host.params.angleDeg ?? 10)
  const rad = (angleDeg * Math.PI) / 180
  const baseZ = getInclinedTrackBaseZPx(host)
  // Pulley center sits at local (+0.14, +0.08, 0) inside the right-pivot ramp group
  const lx = halfLen + 14 * Math.cos(rad) + 8 * Math.sin(rad)
  const lz = baseZ + 8 - 14 * Math.sin(rad) + 8 * Math.cos(rad)
  const w = hostLocalToWorldXY(host, lx, 0)
  return { x: w.x, y: w.y, z: lz }
}

/** Resolve exact world (x, y, z) and pitch along an air-track at rail coordinate sPx */
export function evalAirTrackPoint(
  host: ApparatusInstance,
  sPx: number,
  railSeatZPx: number
): { x: number; y: number; z: number; pitchRad: number } {
  const tiltDeg = Number(host.params.tiltDeg ?? 0)
  const rad = (tiltDeg * Math.PI) / 180
  const localX = sPx * Math.cos(rad) - railSeatZPx * Math.sin(rad)
  const localZ = Math.max(0, sPx * Math.sin(rad) + railSeatZPx * Math.cos(rad))
  const w = hostLocalToWorldXY(host, localX, 0)
  return { x: w.x, y: w.y, z: localZ, pitchRad: rad }
}

/** Resolve exact world (x, y, z) of a cargo weight seated inside a (possibly pitched/yawed) lab-cart tray */
export function evalCartCargoWorldPose(
  cartPose: { x: number; y: number; z: number; rotation: number; pitchRad: number },
  slotLocalX: number,
  slotLocalY: number,
  seatZ = 31
): { x: number; y: number; z: number; rotation: number; pitchRad: number } {
  const pCos = Math.cos(cartPose.pitchRad)
  const pSin = Math.sin(cartPose.pitchRad)
  const x1 = slotLocalX * pCos - seatZ * pSin
  const z1 = slotLocalX * pSin + seatZ * pCos
  const w = hostLocalToWorldXY(cartPose, x1, slotLocalY)
  return {
    x: w.x,
    y: w.y,
    z: cartPose.z + z1,
    rotation: cartPose.rotation,
    pitchRad: cartPose.pitchRad
  }
}

export function getApparatusMassGrams(item: ApparatusInstance): number {
  switch (item.type) {
    case 'hooked-weight':
      return Number(item.params.massGrams ?? 50)
    case 'lab-cart':
      return Math.round(Number(item.params.massKg ?? 0.25) * 1000)
    case 'air-slider':
      return Math.round(Number(item.params.massKg ?? 0.2) * 1000)
    case 'collision-ball':
    case 'pendulum-bob':
      return Number(item.params.massGrams ?? 50)
    case 'glass-block':
      return 185
    case 'glass-prism':
      return 115
    case 'semicircle-glass':
      return 140
    case 'bar-magnet':
      return 160
    case 'pulley-block':
      return 45
    case 'force-sensor':
      return 120
    case 'fixed-resistor':
      return 38
    case 'oil-dropper':
      return 62
    default:
      return 80
  }
}

export function canMountOnHost(riderType: string, hostType: string): boolean {
  if (riderType === hostType) return false
  if (hostType === 'lab-cart') return riderType === 'hooked-weight'
  if (hostType === 'inclined-track') return INCLINED_RIDERS.has(riderType)
  if (hostType === 'air-track') return AIR_TRACK_RIDERS.has(riderType)
  if (hostType === 'optical-bench') return OPTICAL_BENCH_RIDERS.has(riderType)
  if (hostType === 'digital-scale') return !NON_WEIGHABLE_TYPES.has(riderType)
  if (hostType === 'oil-film-tray') return riderType === 'grid-plate'
  if (hostType === 'water-bath-heater') return THERMAL_SENSORS.has(riderType)
  if (hostType === 'projectile-chute') return riderType === 'collision-ball'
  return false
}

export function listCompatibleMountHosts(
  riderType: string,
  apparatus: ApparatusInstance[],
  mountedById?: Record<string, MountedPose>
): MountHostHighlight[] {
  const out: MountHostHighlight[] = []
  for (const host of apparatus) {
    if (!canMountOnHost(riderType, host.type)) continue
    if (host.type === 'lab-cart') {
      const m = mountedById?.[host.id]
      out.push({
        hostId: host.id,
        hostType: host.type,
        x: m ? m.x : host.x,
        y: m ? m.y : host.y,
        z: (m ? m.z : host.z ?? 0) + 34,
        rotation: m ? m.rotation : host.rotation,
        widthPx: 112,
        depthPx: 54,
        label: '实验小车配重槽（放入增重）'
      })
    } else if (host.type === 'inclined-track') {
      const lenPx = Math.max(400, Math.min(1000, Number(host.params.lengthCm ?? 60) * 10))
      out.push({
        hostId: host.id,
        hostType: host.type,
        x: host.x,
        y: host.y,
        z: getInclinedTrackBaseZPx(host) + 18,
        rotation: host.rotation,
        widthPx: lenPx,
        depthPx: 118,
        label: '斜面木板轨道（拖放吸附）'
      })
    } else if (host.type === 'air-track') {
      out.push({
        hostId: host.id,
        hostType: host.type,
        x: host.x,
        y: host.y,
        z: 42,
        rotation: host.rotation,
        widthPx: 980,
        depthPx: 74,
        label: '气垫导轨（自动卡装）'
      })
    } else if (host.type === 'optical-bench') {
      const lenPx = Math.max(500, Math.min(1500, Number(host.params.lengthCm ?? 100) * 10))
      out.push({
        hostId: host.id,
        hostType: host.type,
        x: host.x,
        y: host.y,
        z: 28,
        rotation: host.rotation,
        widthPx: lenPx,
        depthPx: 60,
        label: '光具座燕尾导轨（同轴对齐）'
      })
    } else if (host.type === 'digital-scale') {
      const pan = hostLocalToWorldXY(host, 0, -10)
      out.push({
        hostId: host.id,
        hostType: host.type,
        x: pan.x,
        y: pan.y,
        z: 45,
        rotation: host.rotation,
        widthPx: 120,
        depthPx: 120,
        label: '电子天平秤盘（自动称重）'
      })
    } else if (host.type === 'water-bath-heater') {
      out.push({
        hostId: host.id,
        hostType: host.type,
        x: host.x,
        y: host.y,
        z: 96,
        rotation: host.rotation,
        widthPx: 110,
        depthPx: 110,
        label: '水浴烧杯感温区'
      })
    } else if (host.type === 'oil-film-tray') {
      out.push({
        hostId: host.id,
        hostType: host.type,
        x: host.x,
        y: host.y,
        z: 27,
        rotation: host.rotation,
        widthPx: 260,
        depthPx: 260,
        label: '油膜浅水盘框沿'
      })
    } else if (host.type === 'projectile-chute') {
      out.push({
        hostId: host.id,
        hostType: host.type,
        x: host.x,
        y: host.y,
        z: 140,
        rotation: host.rotation,
        widthPx: 300,
        depthPx: 90,
        label: '平抛斜槽轨道（释放起抛）'
      })
    }
  }
  return out
}

export function solveSurfaceMounting(
  apparatus: ApparatusInstance[],
  hanging?: HangingSolution,
  connections: Connection[] = []
): MountingSolution {
  const byId: Record<string, MountedPose> = {}
  const scaleMassGramsByHostId: Record<string, number> = {}
  const cartCargoByCartId: Record<string, CartCargoEntry[]> = {}
  const cartCargoMassGramsByCartId: Record<string, number> = {}
  const coupledTempCById: Record<string, number> = {}
  const coupledPressureKPaById: Record<string, number> = {}
  const coupledScaleTensionById: Record<string, number> = {}
  const coupledScaleFlatPoseById: Record<string, { pullYawWorldRad: number }> = {}
  const forceBoardById: Record<string, ForceBoardCouplingData> = {}
  const tapeLinks: Record<string, TapeCouplingLink> = {}
  const pulleyDrivesByCartId: Record<string, PulleyDriveLink> = {}
  const freeFallByWeightId: Record<string, FreeFallTickerLink> = {}
  const projectileByBallId: Record<string, ProjectileStageLink> = {}
  const doubleSlitByScreenId: Record<string, DoubleSlitScreenData> = {}

  const hosts = apparatus.filter((a) =>
    a.type === 'inclined-track' ||
    a.type === 'air-track' ||
    a.type === 'optical-bench' ||
    a.type === 'digital-scale' ||
    a.type === 'oil-film-tray' ||
    a.type === 'water-bath-heater' ||
    a.type === 'projectile-chute'
  )

  // Identify pulley-linked weights first so they hang cleanly below the pulley instead of mounting onto the plank!
  const pulleyWeightIds = new Set<string>()
  const pulleyWeightMeta = new Map<string, { track: ApparatusInstance; cart: ApparatusInstance }>()

  for (const track of apparatus) {
    if (track.type !== 'inclined-track') continue
    const lenPx = Math.max(400, Math.min(1000, Number(track.params.lengthCm ?? 60) * 10))
    const halfLen = lenPx / 2
    const pulleyPt = evalInclinedPulleyWorldPx(track)

    // Find cart over this track
    const cart = apparatus.find((a) => {
      if (a.type !== 'lab-cart') return false
      const { lx, ly } = worldToHostLocalXY(track, a.x, a.y)
      return Math.abs(lx) <= halfLen + 45 && Math.abs(ly) <= 95
    })
    if (!cart) continue

    // Check explicit mechanical connection cart:tow-front <-> weight OR a hooked-weight positioned off the pulley end
    let drivenWeight: ApparatusInstance | undefined
    for (const c of connections) {
      if (c.type !== 'mechanical') continue
      const otherId =
        c.fromApparatusId === cart.id && c.fromPortId === 'tow-front'
          ? c.toApparatusId
          : c.toApparatusId === cart.id && c.toPortId === 'tow-front'
            ? c.fromApparatusId
            : null
      if (otherId) {
        const candidate = apparatus.find((a) => a.id === otherId && a.type === 'hooked-weight')
        if (candidate) {
          drivenWeight = candidate
          break
        }
      }
    }
    if (!drivenWeight) {
      for (const w of apparatus) {
        if (w.type !== 'hooked-weight' || hanging?.byId[w.id]?.parentConnectionId) continue
        const { lx, ly } = worldToHostLocalXY(track, w.x, w.y)
        if (lx >= halfLen - 10 && lx <= halfLen + 125 && Math.abs(ly) <= 85) {
          drivenWeight = w
          break
        }
      }
    }

    if (drivenWeight) {
      pulleyWeightIds.add(drivenWeight.id)
      pulleyWeightMeta.set(drivenWeight.id, { track, cart })
      const dropX = hostLocalToWorldXY(track, halfLen + 28, 0)
      const dropFloorZ = getSurfaceFloorZPx(dropX.x, dropX.y)
      // Overhanging desk edge (dropFloorZ = -780) lets the weight hang freely BELOW the tabletop!
      const initWeightZ = Math.max(dropFloorZ + 18, pulleyPt.z - 75)
      byId[drivenWeight.id] = {
        apparatusId: drivenWeight.id,
        hostId: track.id,
        hostType: 'inclined-track-pulley',
        x: dropX.x,
        y: dropX.y,
        z: initWeightZ,
        rotation: track.rotation,
        pitchRad: 0,
        mountLabel: dropFloorZ < 0 ? '桌缘定滑轮悬垂槽码' : '定滑轮牵引槽码'
      }
      pulleyDrivesByCartId[cart.id] = {
        hostTrackId: track.id,
        cartId: cart.id,
        weightId: drivenWeight.id,
        weightMassKg: Math.max(0.01, Number(drivenWeight.params.massGrams ?? 50) / 1000),
        pulleyWorldPx: pulleyPt,
        initialWeightZPx: initWeightZ,
        weightFloorZPx: dropFloorZ
      }
    }
  }

  for (const item of apparatus) {
    if (pulleyWeightIds.has(item.id)) continue
    if (hanging?.byId[item.id]?.parentConnectionId) continue
    // Detached paper tape rests freely on the bench so students can measure dots next to a ruler!
    if (item.type === 'paper-tape' && Boolean(item.params.detached)) continue
    if (item.floating && (item.z ?? 0) > 10) continue

    let matched: MountedPose | null = null
    let bestScore = Infinity

    for (const host of hosts) {
      if (host.id === item.id || !canMountOnHost(item.type, host.type)) continue
      const { lx, ly } = worldToHostLocalXY(host, item.x, item.y)

      if (host.type === 'inclined-track') {
        const lenPx = Math.max(400, Math.min(1000, Number(host.params.lengthCm ?? 60) * 10))
        const halfLen = lenPx / 2
        if (Math.abs(lx) <= halfLen + 45 && Math.abs(ly) <= 95) {
          const score = Math.abs(ly)
          if (score < bestScore) {
            bestScore = score
            const margin =
              item.type === 'lab-cart'
                ? 76
                : item.type === 'ticker-timer'
                  ? 62
                  : item.type === 'photogate-timer'
                    ? 46
                    : 40
            const bounds: [number, number] = [-halfLen + margin, halfLen - margin]
            const rad = (Number(host.params.angleDeg ?? 10) * Math.PI) / 180
            const rawS = halfLen + (lx - halfLen) / Math.max(0.4, Math.cos(rad))
            const sPx = Math.max(bounds[0], Math.min(bounds[1], rawS))
            const pt = evalInclinedTrackPoint(host, sPx, 0)
            matched = {
              apparatusId: item.id,
              hostId: host.id,
              hostType: host.type,
              x: pt.x,
              y: pt.y,
              z: pt.z,
              rotation: host.rotation,
              pitchRad: pt.pitchRad,
              railCoordPx: sPx,
              railBoundsPx: bounds,
              mountLabel: '斜面长木板'
            }
          }
        }
      } else if (host.type === 'air-track') {
        const halfLen = 480
        if (Math.abs(lx) <= halfLen + 45 && Math.abs(ly) <= 92) {
          const score = Math.abs(ly)
          if (score < bestScore) {
            bestScore = score
            const margin = item.type === 'air-slider' ? 68 : 48
            const bounds: [number, number] = [-halfLen + margin, halfLen - margin]
            const sPx = Math.max(bounds[0], Math.min(bounds[1], lx))
            const airOn = Boolean(host.params.airPumpOn ?? true)
            const seatZ =
              item.type === 'air-slider' ? (airOn ? 38.8 : 37.8) : item.type === 'photogate-timer' ? 34 : 65
            const pt = evalAirTrackPoint(host, sPx, seatZ)
            matched = {
              apparatusId: item.id,
              hostId: host.id,
              hostType: host.type,
              x: pt.x,
              y: pt.y,
              z: pt.z,
              rotation: host.rotation,
              pitchRad: pt.pitchRad,
              railCoordPx: sPx,
              railBoundsPx: bounds,
              mountLabel: '气垫导轨'
            }
          }
        }
      } else if (host.type === 'optical-bench') {
        const lenPx = Math.max(500, Math.min(1500, Number(host.params.lengthCm ?? 100) * 10))
        const halfLen = lenPx / 2
        if (Math.abs(lx) <= halfLen + 25 && Math.abs(ly) <= 78) {
          const score = Math.abs(ly)
          if (score < bestScore) {
            bestScore = score
            const bounds: [number, number] = [-halfLen + 36, halfLen - 36]
            const sPx = Math.max(bounds[0], Math.min(bounds[1], lx))
            const w = hostLocalToWorldXY(host, sPx, 0)
            matched = {
              apparatusId: item.id,
              hostId: host.id,
              hostType: host.type,
              x: w.x,
              y: w.y,
              z: 25,
              rotation: host.rotation,
              pitchRad: 0,
              railCoordPx: sPx,
              railBoundsPx: bounds,
              mountLabel: '光具座导轨'
            }
          }
        }
      } else if (host.type === 'digital-scale') {
        const distPan = Math.hypot(lx, ly + 10)
        if (distPan <= 72 && distPan < bestScore) {
          bestScore = distPan
          const panWorld = hostLocalToWorldXY(host, lx * 0.45, -10 + (ly + 10) * 0.45)
          matched = {
            apparatusId: item.id,
            hostId: host.id,
            hostType: host.type,
            x: panWorld.x,
            y: panWorld.y,
            z: 44,
            rotation: item.rotation,
            pitchRad: 0,
            mountLabel: '电子天平秤盘'
          }
        }
      } else if (host.type === 'oil-film-tray' && item.type === 'grid-plate') {
        if (Math.abs(lx) <= 160 && Math.abs(ly) <= 160) {
          const score = Math.hypot(lx, ly)
          if (score < bestScore) {
            bestScore = score
            matched = {
              apparatusId: item.id,
              hostId: host.id,
              hostType: host.type,
              x: item.x,
              y: item.y,
              z: 27,
              rotation: item.rotation,
              pitchRad: 0,
              mountLabel: '油膜浅水盘'
            }
          }
        }
      } else if (host.type === 'water-bath-heater' && THERMAL_SENSORS.has(item.type)) {
        const dist = Math.hypot(lx, ly)
        const maxR = item.type === 'gas-syringe' ? 140 : 88
        if (dist <= maxR && dist < bestScore) {
          bestScore = dist
          const heaterOn = Boolean(host.params.heaterOn ?? true)
          const bathTemp = heaterOn ? Number(host.params.targetTempC ?? 60) : 25
          coupledTempCById[item.id] = bathTemp
          if (item.type !== 'gas-syringe') {
            matched = {
              apparatusId: item.id,
              hostId: host.id,
              hostType: host.type,
              x: host.x + lx * 0.35,
              y: host.y + ly * 0.35,
              z: item.type === 'thermometer' ? 52 : 58,
              rotation: item.rotation,
              pitchRad: 0,
              mountLabel: '恒温水浴烧杯'
            }
          }
        }
      } else if (host.type === 'projectile-chute' && item.type === 'collision-ball') {
        if (Math.abs(lx) <= 190 && Math.abs(ly) <= 85) {
          const score = Math.abs(ly)
          if (score < bestScore) {
            bestScore = score
            const relH = Math.max(5, Math.min(24, Number(host.params.releaseHeightCm ?? 20)))
            const hostZ = host.z ?? 0
            // Exact quarter-ellipse rail match with ProjectileChute3D (cx=65, cy=238, rx=222, ry=168)
            const tFrac = Math.max(0, Math.min(1, (24 - relH) / 19))
            const theta = Math.PI * 1.045 + tFrac * (Math.PI * 1.44 - Math.PI * 1.045)
            const relX = 65 + 222 * Math.cos(theta)
            const relZ = hostZ + 238 + 168 * Math.sin(theta) + 8
            const w = hostLocalToWorldXY(host, relX, 0)
            const lipW = hostLocalToWorldXY(host, 172, 0)
            const dirRad = (host.rotation * Math.PI) / 180
            const strobeCam = apparatus.find((a) => a.type === 'strobe-camera')
            matched = {
              apparatusId: item.id,
              hostId: host.id,
              hostType: host.type,
              x: w.x,
              y: w.y,
              z: relZ,
              rotation: host.rotation,
              pitchRad: 0,
              mountLabel: '平抛斜槽轨道'
            }
            projectileByBallId[item.id] = {
              chuteId: host.id,
              ballId: item.id,
              strobeCameraId: strobeCam?.id,
              releaseHeightCm: relH,
              lipWorldPx: { x: lipW.x, y: lipW.y, z: hostZ + 74 },
              launchDirXY: { x: Math.cos(dirRad), y: Math.sin(dirRad) }
            }
          }
        }
      }
    }

    if (matched) {
      byId[item.id] = matched
      if (matched.hostType === 'digital-scale') {
        scaleMassGramsByHostId[matched.hostId] =
          (scaleMassGramsByHostId[matched.hostId] ?? 0) + getApparatusMassGrams(item)
      }
    }
  }

  // Lab-Cart Recessed Cargo Well Mounting (prioritized over inclined-track so weights dragged onto a cart seat cleanly inside it!)
  const labCarts = apparatus.filter((a) => a.type === 'lab-cart')
  if (labCarts.length > 0) {
    const cartCandidates = new Map<
      string,
      {
        cart: ApparatusInstance
        cartPose: { x: number; y: number; z: number; rotation: number; pitchRad: number }
        items: { weight: ApparatusInstance; lx: number; dist: number }[]
      }
    >()

    for (const item of apparatus) {
      if (item.type !== 'hooked-weight') continue
      if (pulleyWeightIds.has(item.id)) continue
      if (hanging?.byId[item.id]?.parentConnectionId) continue
      if (item.floating && (item.z ?? 0) > 10) continue

      let bestCart: ApparatusInstance | null = null
      let bestPose: { x: number; y: number; z: number; rotation: number; pitchRad: number } | null = null
      let bestLx = 0
      let bestDist = Infinity

      for (const cart of labCarts) {
        const cm = byId[cart.id]
        const cartPose = {
          x: cm ? cm.x : cart.x,
          y: cm ? cm.y : cart.y,
          z: cm ? cm.z : cart.z ?? 0,
          rotation: cm ? cm.rotation : cart.rotation,
          pitchRad: cm ? cm.pitchRad : 0
        }
        const { lx, ly } = worldToHostLocalXY(cartPose, item.x, item.y)
        if (Math.abs(lx) <= 78 && Math.abs(ly) <= 58) {
          const dist = Math.hypot(lx, ly)
          if (dist < bestDist) {
            bestDist = dist
            bestCart = cart
            bestPose = cartPose
            bestLx = lx
          }
        }
      }

      if (bestCart && bestPose) {
        const prevMount = byId[item.id]
        if (prevMount?.hostType === 'digital-scale') {
          scaleMassGramsByHostId[prevMount.hostId] = Math.max(
            0,
            (scaleMassGramsByHostId[prevMount.hostId] ?? 0) - getApparatusMassGrams(item)
          )
        }
        if (!cartCandidates.has(bestCart.id)) {
          cartCandidates.set(bestCart.id, { cart: bestCart, cartPose: bestPose, items: [] })
        }
        cartCandidates.get(bestCart.id)!.items.push({ weight: item, lx: bestLx, dist: bestDist })
      }
    }

    for (const [cartId, bucket] of cartCandidates.entries()) {
      bucket.items.sort((a, b) => a.lx - b.lx)
      const count = bucket.items.length
      const slotSpacing = count <= 1 ? 0 : Math.min(34, 84 / Math.max(1, count - 1))
      const cargoEntries: CartCargoEntry[] = []
      let totalCargoG = 0

      bucket.items.forEach(({ weight }, idx) => {
        const slotLocalX = count <= 1 ? 0 : -((count - 1) * slotSpacing) / 2 + idx * slotSpacing
        const slotLocalY = count > 4 ? (idx % 2 === 0 ? -10 : 10) : 0
        const seatZ = 31
        const massG = getApparatusMassGrams(weight)
        totalCargoG += massG

        const posed = evalCartCargoWorldPose(bucket.cartPose, slotLocalX, slotLocalY, seatZ)
        byId[weight.id] = {
          apparatusId: weight.id,
          hostId: cartId,
          hostType: 'lab-cart',
          x: posed.x,
          y: posed.y,
          z: posed.z,
          rotation: posed.rotation,
          pitchRad: posed.pitchRad,
          mountLabel: '实验小车配重槽'
        }
        cargoEntries.push({
          weightId: weight.id,
          slotLocalX,
          slotLocalY,
          seatZ,
          massGrams: massG
        })
      })

      cartCargoByCartId[cartId] = cargoEntries
      cartCargoMassGramsByCartId[cartId] = totalCargoG

      const cartMount = byId[cartId]
      if (cartMount?.hostType === 'digital-scale') {
        scaleMassGramsByHostId[cartMount.hostId] =
          (scaleMassGramsByHostId[cartMount.hostId] ?? 0) + totalCargoG
      }
    }
  }

  // Vertical Free-Fall Ticker Tape Setup (Exp 07 — Conservation of Mechanical Energy)
  const elevatedTickers = apparatus.filter(
    (a) => a.type === 'ticker-timer' && !byId[a.id] && ((a.z ?? 0) >= 180 || Boolean(a.params.vertical))
  )
  for (const tk of elevatedTickers) {
    const tkZ = Math.max(240, tk.z ?? 340)
    const heavyWeight = apparatus.find(
      (w) =>
        w.type === 'hooked-weight' &&
        !pulleyWeightIds.has(w.id) &&
        !hanging?.byId[w.id]?.parentConnectionId &&
        Math.hypot(w.x - tk.x, w.y - tk.y) < 120
    )
    if (!heavyWeight) continue
    const tape = apparatus.find(
      (tp) =>
        tp.type === 'paper-tape' &&
        !Boolean(tp.params.detached) &&
        Math.hypot(tp.x - tk.x, tp.y - tk.y) < 160
    )
    const startWZ = Math.max(120, Math.min(tkZ - 65, heavyWeight.z > 60 ? heavyWeight.z : tkZ - 80))
    byId[heavyWeight.id] = {
      apparatusId: heavyWeight.id,
      hostId: tk.id,
      hostType: 'vertical-ticker',
      x: tk.x + 22,
      y: tk.y,
      z: startWZ,
      rotation: tk.rotation,
      pitchRad: 0,
      mountLabel: '自由落体打点重锤'
    }
    freeFallByWeightId[heavyWeight.id] = {
      tickerId: tk.id,
      weightId: heavyWeight.id,
      tapeId: tape?.id,
      startWeightZPx: startWZ,
      tickerZPx: tkZ
    }
    if (tape) {
      const topZ = tkZ + 80
      const botZ = startWZ + 32
      const spanCm = Math.max(8, (topZ - botZ) / 10)
      byId[tape.id] = {
        apparatusId: tape.id,
        hostId: tk.id,
        hostType: 'vertical-ticker',
        x: tk.x + 22,
        y: tk.y,
        z: (topZ + botZ) / 2,
        rotation: tk.rotation,
        pitchRad: -Math.PI / 2,
        mountLabel: '自由落体纸带'
      }
      tapeLinks[tape.id] = {
        tapeId: tape.id,
        tickerId: tk.id,
        weightId: heavyWeight.id,
        vertical: true,
        spanCm,
        startWorldPx: { x: tk.x + 22, y: tk.y, z: topZ },
        endWorldPx: { x: tk.x + 22, y: tk.y, z: botZ },
        rotation: tk.rotation,
        pitchRad: -Math.PI / 2
      }
    }
  }

  // Link horizontal / inclined paper-tapes (ONLY if NOT detached and NOT already linked to vertical free-fall!)
  const tapes = apparatus.filter((a) => a.type === 'paper-tape' && !Boolean(a.params.detached) && !tapeLinks[a.id])
  const tickers = apparatus.filter((a) => a.type === 'ticker-timer' && !elevatedTickers.some((e) => e.id === a.id))
  const carts = apparatus.filter((a) => a.type === 'lab-cart')

  for (const tape of tapes) {
    const tapeMount = byId[tape.id]
    let bestTicker: ApparatusInstance | undefined
    let bestTickerDist = Infinity
    for (const tk of tickers) {
      const tkM = byId[tk.id]
      const sameHost = tapeMount && tkM && tapeMount.hostId === tkM.hostId
      const tx = tkM?.x ?? tk.x
      const ty = tkM?.y ?? tk.y
      const d = Math.hypot(tx - (tapeMount?.x ?? tape.x), ty - (tapeMount?.y ?? tape.y))
      if ((sameHost || d < 420) && d < bestTickerDist) {
        bestTickerDist = d
        bestTicker = tk
      }
    }

    let bestCart: ApparatusInstance | undefined
    let bestCartDist = Infinity
    const refHostId = (bestTicker && byId[bestTicker.id]?.hostId) || tapeMount?.hostId
    const refX = bestTicker ? (byId[bestTicker.id]?.x ?? bestTicker.x) : (tapeMount?.x ?? tape.x)
    const refY = bestTicker ? (byId[bestTicker.id]?.y ?? bestTicker.y) : (tapeMount?.y ?? tape.y)

    for (const c of carts) {
      const cM = byId[c.id]
      const sameHost = refHostId && cM && cM.hostId === refHostId
      const cx = cM?.x ?? c.x
      const cy = cM?.y ?? c.y
      const d = Math.hypot(cx - refX, cy - refY)
      if ((sameHost || d < 560) && d < bestCartDist) {
        bestCartDist = d
        bestCart = c
      }
    }

    if (bestTicker && bestCart) {
      const tkM = byId[bestTicker.id]
      const cM = byId[bestCart.id]
      const host = refHostId ? apparatus.find((a) => a.id === refHostId) : undefined

      let startWorldPx: { x: number; y: number; z: number }
      let endWorldPx: { x: number; y: number; z: number }
      let pitchRad = tkM?.pitchRad ?? 0
      let rotation = tkM?.rotation ?? bestTicker.rotation

      if (host && host.type === 'inclined-track' && tkM?.railCoordPx !== undefined && cM?.railCoordPx !== undefined) {
        const sStart = tkM.railCoordPx + 24
        const sEnd = Math.max(sStart + 25, cM.railCoordPx - 64)
        const p0 = evalInclinedTrackPoint(host, sStart, 24)
        const p1 = evalInclinedTrackPoint(host, sEnd, 24)
        startWorldPx = { x: p0.x, y: p0.y, z: p0.z }
        endWorldPx = { x: p1.x, y: p1.y, z: p1.z }
        pitchRad = p0.pitchRad
        rotation = host.rotation
        const midPt = evalInclinedTrackPoint(host, (sStart + sEnd) / 2, 24)
        byId[tape.id] = {
          apparatusId: tape.id,
          hostId: host.id,
          hostType: host.type,
          x: midPt.x,
          y: midPt.y,
          z: midPt.z,
          rotation: host.rotation,
          pitchRad: midPt.pitchRad,
          railCoordPx: (sStart + sEnd) / 2,
          mountLabel: '打点纸带（已穿入小车）'
        }
      } else {
        const tkPos = { x: tkM?.x ?? bestTicker.x, y: tkM?.y ?? bestTicker.y, z: (tkM?.z ?? bestTicker.z) + 25 }
        const cPos = { x: cM?.x ?? bestCart.x, y: cM?.y ?? bestCart.y, z: (cM?.z ?? bestCart.z) + 25 }
        const sOff = hostLocalToWorldXY({ x: tkPos.x, y: tkPos.y, rotation: bestTicker.rotation }, 24, 0)
        const eOff = hostLocalToWorldXY({ x: cPos.x, y: cPos.y, rotation: bestCart.rotation }, -64, 0)
        startWorldPx = { x: sOff.x, y: sOff.y, z: tkPos.z }
        endWorldPx = { x: eOff.x, y: eOff.y, z: cPos.z }
        rotation = (Math.atan2(endWorldPx.y - startWorldPx.y, endWorldPx.x - startWorldPx.x) * 180) / Math.PI
        pitchRad = 0
        byId[tape.id] = {
          apparatusId: tape.id,
          hostId: bestTicker.id,
          hostType: 'ticker-timer',
          x: (startWorldPx.x + endWorldPx.x) / 2,
          y: (startWorldPx.y + endWorldPx.y) / 2,
          z: (startWorldPx.z + endWorldPx.z) / 2,
          rotation,
          pitchRad: 0,
          mountLabel: '打点纸带（已穿入小车）'
        }
      }

      const spanPx = Math.hypot(
        endWorldPx.x - startWorldPx.x,
        endWorldPx.y - startWorldPx.y,
        endWorldPx.z - startWorldPx.z
      )
      tapeLinks[tape.id] = {
        tapeId: tape.id,
        tickerId: bestTicker.id,
        cartId: bestCart.id,
        hostTrackId: host?.id,
        spanCm: Math.max(4, spanPx / 10),
        startWorldPx,
        endWorldPx,
        rotation,
        pitchRad
      }
    }
  }

  // Boyle's Law Gas Syringe -> Pressure Sensor live coupling (Exp 20)
  const syringes = apparatus.filter((a) => a.type === 'gas-syringe')
  for (const ps of apparatus) {
    if (ps.type !== 'pressure-sensor') continue
    let nearest: ApparatusInstance | undefined
    let bestD = 320
    for (const sy of syringes) {
      const d = Math.hypot(sy.x - ps.x, sy.y - ps.y)
      if (d < bestD) {
        bestD = d
        nearest = sy
      }
    }
    if (nearest) {
      const volMl = Number(nearest.params.volumeMl ?? 30)
      const tempC = coupledTempCById[nearest.id] ?? Number(nearest.params.temperatureC ?? 25)
      coupledPressureKPaById[ps.id] = calcIdealGasPressureKPa(volMl, tempC)
    }
  }

  // Double-Slit Interference Coupling on Optical Bench (Exp 15 — checks real optical axis & lamp direction!)
  const slits = apparatus.filter((a) => a.type === 'slit-plate')
  const sources = apparatus.filter(
    (a) =>
      (a.type === 'monochromatic-uv-lamp' && Boolean(a.params.enabled ?? true)) ||
      (a.type === 'laser-pointer' && Boolean(a.params.beamOn ?? true))
  )
  for (const screen of apparatus) {
    if (screen.type !== 'light-screen') continue
    const scPos = byId[screen.id] ?? { x: screen.x, y: screen.y, rotation: screen.rotation }
    for (const slit of slits) {
      const slPos = byId[slit.id] ?? { x: slit.x, y: slit.y, rotation: slit.rotation }
      for (const src of sources) {
        const sPos = byId[src.id] ?? { x: src.x, y: src.y, rotation: src.rotation }
        const rad = ((sPos.rotation ?? src.rotation) * Math.PI) / 180
        const dirX = Math.cos(rad)
        const dirY = Math.sin(rad)

        // Slit must sit in FRONT of the lamp along its emission axis, and screen must sit BEHIND the slit!
        const toSlitX = slPos.x - sPos.x
        const toSlitY = slPos.y - sPos.y
        const alongSlit = toSlitX * dirX + toSlitY * dirY
        const perpSlit = Math.abs(-toSlitX * dirY + toSlitY * dirX)
        if (alongSlit < 35 || perpSlit > 55) continue

        const toScrX = scPos.x - slPos.x
        const toScrY = scPos.y - slPos.y
        const alongScr = toScrX * dirX + toScrY * dirY
        const perpScr = Math.abs(-toScrX * dirY + toScrY * dirX)
        const distCm = alongScr / 10
        if (distCm < 8 || perpScr > 75) continue

        const wl = Number(src.params.wavelengthNm ?? 632)
        const dMm = Math.max(0.05, Number(slit.params.slitSepMm ?? 0.25))
        const fringeMm = calcDoubleSlitFringeMm(wl, dMm, Math.max(15, distCm))
        doubleSlitByScreenId[screen.id] = {
          screenId: screen.id,
          wavelengthNm: wl,
          slitSeparationMm: dMm,
          screenDistanceCm: distCm,
          fringeSpacingMm: fringeMm,
          active: true
        }
        break
      }
      if (doubleSlitByScreenId[screen.id]) break
    }
  }

  // Force Composition Board <-> Nearby Spring Scales Live Vector Coupling (Exp 03)
  const freeScales = apparatus.filter(
    (a) => a.type === 'spring-scale' && !hanging?.byId[a.id]?.parentConnectionId
  )
  for (const board of apparatus) {
    if (board.type !== 'rubber-band-board') continue
    const nodeW = hostLocalToWorldXY(board, 0, 0)
    const nearby = freeScales
      .map((sc) => {
        const local = worldToHostLocalXY(board, sc.x, sc.y)
        const dist = Math.hypot(sc.x - nodeW.x, sc.y - nodeW.y)
        return { sc, local, dist }
      })
      .filter((e) => e.dist <= 500)
      .sort((a, b) => a.local.lx - b.local.lx)

    if (nearby.length === 0) continue
    const left = nearby[0]
    const right = nearby[1]

    const maxA = Math.max(1, Number(left.sc.params.maxForce ?? 5))
    const f1N = Number(Math.max(0.2, Math.min(maxA, (left.dist - 80) / 82)).toFixed(2))
    coupledScaleTensionById[left.sc.id] = f1N

    const v1x = left.sc.x - nodeW.x
    const v1y = left.sc.y - nodeW.y
    const u1x = v1x / Math.max(1, left.dist)
    const u1y = v1y / Math.max(1, left.dist)
    // Lay scale flat on the board with its S-hook (offset 81px from center) aimed directly toward node O!
    const hookOffset1 = Math.min(81, Math.max(0, left.dist - 12))
    coupledScaleFlatPoseById[left.sc.id] = {
      pullYawWorldRad: Math.atan2(-u1x, -u1y)
    }
    const scaleAHookWorldPx = {
      x: left.sc.x - u1x * hookOffset1,
      y: left.sc.y - u1y * hookOffset1,
      z: (left.sc.z ?? 0) + 21.5
    }

    let f2N = 0
    let angleBetweenDeg = 0
    let resultantN = f1N
    let scaleBHookWorldPx: { x: number; y: number; z: number } | undefined
    let scaleBLocalXY: { x: number; y: number } | undefined

    if (right) {
      const maxB = Math.max(1, Number(right.sc.params.maxForce ?? 5))
      f2N = Number(Math.max(0.2, Math.min(maxB, (right.dist - 80) / 82)).toFixed(2))
      coupledScaleTensionById[right.sc.id] = f2N

      const v2x = right.sc.x - nodeW.x
      const v2y = right.sc.y - nodeW.y
      const u2x = v2x / Math.max(1, right.dist)
      const u2y = v2y / Math.max(1, right.dist)
      const cosAng = Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y))
      angleBetweenDeg = Math.round((Math.acos(cosAng) * 180) / Math.PI)
      resultantN = Number(
        Math.hypot(f1N * u1x + f2N * u2x, f1N * u1y + f2N * u2y).toFixed(2)
      )
      const hookOffset2 = Math.min(81, Math.max(0, right.dist - 12))
      coupledScaleFlatPoseById[right.sc.id] = {
        pullYawWorldRad: Math.atan2(-u2x, -u2y)
      }
      scaleBHookWorldPx = {
        x: right.sc.x - u2x * hookOffset2,
        y: right.sc.y - u2y * hookOffset2,
        z: (right.sc.z ?? 0) + 21.5
      }
      scaleBLocalXY = { x: right.local.lx, y: right.local.ly }
    }

    forceBoardById[board.id] = {
      boardId: board.id,
      scaleAId: left.sc.id,
      scaleBId: right?.sc.id,
      f1N,
      f2N,
      angleBetweenDeg,
      resultantN,
      nodeWorldPx: { x: nodeW.x, y: nodeW.y, z: (board.z ?? 0) + 21.5 },
      scaleAHookWorldPx,
      scaleBHookWorldPx,
      scaleALocalXY: { x: left.local.lx, y: left.local.ly },
      scaleBLocalXY
    }
  }

  return {
    byId,
    scaleMassGramsByHostId,
    cartCargoByCartId,
    cartCargoMassGramsByCartId,
    coupledTempCById,
    coupledPressureKPaById,
    coupledScaleTensionById,
    coupledScaleFlatPoseById,
    forceBoardById,
    tapeLinks,
    pulleyDrivesByCartId,
    freeFallByWeightId,
    projectileByBallId,
    doubleSlitByScreenId
  }
}

export type CompositeGroupMode = 'children-only' | 'full-assembly'

/**
 * Collect all apparatus IDs that belong to the same assembled group as `rootId`.
 * - `'children-only'`: follows parent -> mounted/hung/linked children recursively
 *   (so dragging a track, bench, stand, scale, chute, or tray carries all items assembled on it).
 * - `'full-assembly'`: follows mounting, hanging, electrical wiring, tape/pulley & gas couplings
 *   bidirectionally so an entire assembled rig or circuit moves rigidly as one unit.
 */
export function collectCompositeGroupIds(
  rootId: string,
  apparatus: ApparatusInstance[],
  connections: Connection[],
  mounting: MountingSolution,
  hanging?: HangingSolution,
  mode: CompositeGroupMode = 'children-only'
): string[] {
  const byAppId = new Map<string, ApparatusInstance>()
  for (const a of apparatus) byAppId.set(a.id, a)
  const root = byAppId.get(rootId)
  if (!root || root.locked) return []

  const adj = new Map<string, Set<string>>()
  const link = (from: string | undefined, to: string | undefined, bidirectional: boolean) => {
    if (!from || !to || from === to) return
    const f = byAppId.get(from)
    const t = byAppId.get(to)
    if (!f || !t) return
    if (f.locked || t.locked) return
    if (!adj.has(from)) adj.set(from, new Set())
    adj.get(from)!.add(to)
    if (bidirectional) {
      if (!adj.has(to)) adj.set(to, new Set())
      adj.get(to)!.add(from)
    }
  }

  const bi = mode === 'full-assembly'

  // 1. Surface mounting (track, air-track, optical-bench, scale, chute, tray, water bath, vertical ticker)
  for (const pose of Object.values(mounting.byId)) {
    link(pose.hostId, pose.apparatusId, bi)
  }

  // 2. Mechanical hanging (retort-stand -> spring -> weights, pulley chains)
  if (hanging) {
    for (const [childId, h] of Object.entries(hanging.byId)) {
      if (h.parentApparatusId) {
        link(h.parentApparatusId, childId, bi)
      }
    }
  }
  for (const c of connections) {
    if (c.type === 'mechanical') {
      link(c.fromApparatusId, c.toApparatusId, bi)
    } else if (bi && (c.type === 'electrical' || c.type === 'optical')) {
      link(c.fromApparatusId, c.toApparatusId, true)
    }
  }

  // 3. Coupled paper-tapes & pulley drives
  for (const tl of Object.values(mounting.tapeLinks)) {
    link(tl.hostTrackId, tl.tapeId, bi)
    link(tl.tickerId, tl.tapeId, bi)
    if (bi) {
      link(tl.cartId, tl.tapeId, true)
      link(tl.weightId, tl.tapeId, true)
    }
  }
  for (const pd of Object.values(mounting.pulleyDrivesByCartId)) {
    link(pd.hostTrackId, pd.cartId, bi)
    link(pd.hostTrackId, pd.weightId, bi)
    if (bi) {
      link(pd.cartId, pd.weightId, true)
    }
  }

  // 4. Proximity thermal / Boyle pressure couplings
  const heaters = apparatus.filter((a) => a.type === 'water-bath-heater')
  for (const sy of apparatus) {
    if (sy.type !== 'gas-syringe' || mounting.coupledTempCById[sy.id] === undefined) continue
    let bestH: ApparatusInstance | undefined
    let bestD = 145
    for (const h of heaters) {
      const d = Math.hypot(sy.x - h.x, sy.y - h.y)
      if (d < bestD) {
        bestD = d
        bestH = h
      }
    }
    if (bestH) link(bestH.id, sy.id, bi)
  }

  if (bi) {
    const syringes = apparatus.filter((a) => a.type === 'gas-syringe')
    for (const ps of apparatus) {
      if (ps.type !== 'pressure-sensor' || mounting.coupledPressureKPaById[ps.id] === undefined) continue
      let bestSy: ApparatusInstance | undefined
      let bestD = 325
      for (const sy of syringes) {
        const d = Math.hypot(sy.x - ps.x, sy.y - ps.y)
        if (d < bestD) {
          bestD = d
          bestSy = sy
        }
      }
      if (bestSy) link(ps.id, bestSy.id, true)
    }
  }

  // BFS from rootId
  const visited = new Set<string>([rootId])
  const queue: string[] = [rootId]
  while (queue.length > 0) {
    const cur = queue.shift()!
    const neighbors = adj.get(cur)
    if (!neighbors) continue
    for (const nxt of neighbors) {
      if (!visited.has(nxt)) {
        visited.add(nxt)
        queue.push(nxt)
      }
    }
  }

  return Array.from(visited)
}
