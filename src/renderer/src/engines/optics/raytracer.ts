import type { ApparatusInstance } from '@renderer/core/types'
import { wavelengthToHex } from './spectrum'

export interface Vec2 {
  x: number
  y: number
}

export interface RaySegment2D {
  from: Vec2
  to: Vec2
  color: string
  /** Height above bench in logical px (10px = 1cm) */
  zPx: number
  intensity: number
}

export interface TracedLaserResult {
  laserId: string
  wavelengthNm: number
  color: string
  segments: RaySegment2D[]
  /** Optional Snell law diagnostics for HUD/Inspector */
  lastIncidenceDeg?: number
  lastRefractionDeg?: number
  totalInternalReflection?: boolean
}

export interface PhototubeIllumination {
  wavelengthNm: number
  intensity: number
  distanceCm: number
  sourceId: string
}

export interface ScreenRayHit {
  /** Lateral offset along screen width in logical px */
  localY: number
  color: string
  intensity: number
}

export interface OpticalSceneSolution {
  rays: TracedLaserResult[]
  phototubeById: Record<string, PhototubeIllumination>
  photoresistorLuxById: Record<string, number>
  screenHitsById: Record<string, ScreenRayHit[]>
  hasAnyLightSource: boolean
}

interface OpticalPolygon {
  id: string
  kind: 'glass' | 'mirror' | 'screen' | 'blocker' | 'phototube-body' | 'photoresistor'
  vertices: Vec2[]
  refractiveIndex: number
  center: Vec2
  rotationDeg: number
  topZ: number
}

interface OpticalThinLens {
  id: string
  center: Vec2
  rotationDeg: number
  halfAperture: number
  focalLengthPx: number
  a: Vec2
  b: Vec2
}

interface OpticalPlaneFilter {
  id: string
  kind: 'polarizer' | 'phototube-window'
  center: Vec2
  rotationDeg: number
  axisAngleDeg: number
  acceptNormal: Vec2
  a: Vec2
  b: Vec2
}

const EPS = 1e-6
const MAX_BOUNCES = 10
const MAX_RAY_LENGTH = 1600 // 160 cm max trace distance across bench

const OPAQUE_BLOCKER_DIMS: Record<string, { w: number; h: number; topZ: number }> = {
  'dc-power-supply': { w: 170, h: 118, topZ: 108 },
  'ac-signal-source': { w: 165, h: 112, topZ: 100 },
  ammeter: { w: 110, h: 88, topZ: 92 },
  voltmeter: { w: 110, h: 88, topZ: 92 },
  galvanometer: { w: 110, h: 88, topZ: 92 },
  microammeter: { w: 110, h: 88, topZ: 92 },
  'inductor-coil': { w: 116, h: 66, topZ: 74 },
  'slide-rheostat': { w: 185, h: 58, topZ: 82 },
  transformer: { w: 150, h: 100, topZ: 105 },
  'lab-cart': { w: 132, h: 70, topZ: 56 },
  'water-bath-heater': { w: 120, h: 120, topZ: 120 }
}

function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y
}

function normalize(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y)
  return len > EPS ? { x: v.x / len, y: v.y / len } : { x: 1, y: 0 }
}

function rotateLocal(lx: number, ly: number, deg: number): Vec2 {
  const rad = (deg * Math.PI) / 180
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return { x: lx * c - ly * s, y: lx * s + ly * c }
}

function makeBoxVerts(cx: number, cy: number, rotDeg: number, hw: number, hh: number): Vec2[] {
  const local: Vec2[] = [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh }
  ]
  return local.map((c) => {
    const r = rotateLocal(c.x, c.y, rotDeg)
    return { x: cx + r.x, y: cy + r.y }
  })
}

function buildOpticalElements(
  apparatus: ApparatusInstance[],
  poseById?: Record<string, { x: number; y: number; z: number; rotation: number }>
): {
  polys: OpticalPolygon[]
  lenses: OpticalThinLens[]
  filters: OpticalPlaneFilter[]
} {
  const polys: OpticalPolygon[] = []
  const lenses: OpticalThinLens[] = []
  const filters: OpticalPlaneFilter[] = []

  for (const item of apparatus) {
    const pose = poseById?.[item.id]
    const ix = pose?.x ?? item.x
    const iy = pose?.y ?? item.y
    const iz = pose?.z ?? (item.z ?? 0)
    const irot = pose?.rotation ?? item.rotation

    if (item.type === 'glass-block') {
      const widthCm = Math.max(2, Number(item.params.widthCm ?? 10))
      const depthCm = Math.max(1, Number(item.params.depthCm ?? 5.2))
      polys.push({
        id: item.id,
        kind: 'glass',
        refractiveIndex: Math.max(1.01, Number(item.params.refractiveIndex ?? 1.52)),
        vertices: makeBoxVerts(ix, iy, irot, widthCm * 5, depthCm * 5),
        center: { x: ix, y: iy },
        rotationDeg: irot,
        topZ: iz + 65
      })
    } else if (item.type === 'glass-prism') {
      const R =
        item.params.sideCm !== undefined
          ? Math.max(15, (Number(item.params.sideCm) / Math.sqrt(3)) * 10)
          : 38
      const localCorners: Vec2[] = [0, 1, 2].map((k) => {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / 3
        return { x: Math.cos(a) * R, y: Math.sin(a) * R }
      })
      polys.push({
        id: item.id,
        kind: 'glass',
        refractiveIndex: Math.max(1.01, Number(item.params.refractiveIndex ?? 1.62)),
        vertices: localCorners.map((c) => {
          const r = rotateLocal(c.x, c.y, irot)
          return { x: ix + r.x, y: iy + r.y }
        }),
        center: { x: ix, y: iy },
        rotationDeg: irot,
        topZ: iz + 70
      })
    } else if (item.type === 'semicircle-glass') {
      const R = Math.max(15, Number(item.params.diameterCm ?? 9) * 5)
      const steps = 16
      const localCorners: Vec2[] = []
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI
        localCorners.push({ x: Math.cos(a) * R, y: Math.sin(a) * R })
      }
      polys.push({
        id: item.id,
        kind: 'glass',
        refractiveIndex: Math.max(1.01, Number(item.params.refractiveIndex ?? 1.52)),
        vertices: localCorners.map((c) => {
          const r = rotateLocal(c.x, c.y, irot)
          return { x: ix + r.x, y: iy + r.y }
        }),
        center: { x: ix, y: iy },
        rotationDeg: irot,
        topZ: iz + 60
      })
    } else if (item.type === 'plane-mirror') {
      const hw = Math.max(15, Number(item.params.widthCm ?? 9) * 5)
      polys.push({
        id: item.id,
        kind: 'mirror',
        refractiveIndex: 1,
        vertices: makeBoxVerts(ix, iy, irot, hw, 4),
        center: { x: ix, y: iy },
        rotationDeg: irot,
        topZ: iz + 95
      })
    } else if (item.type === 'light-screen') {
      const hh = Math.max(15, Number(item.params.widthCm ?? 8) * 5)
      polys.push({
        id: item.id,
        kind: 'screen',
        refractiveIndex: 1,
        vertices: makeBoxVerts(ix, iy, irot, 4, hh),
        center: { x: ix, y: iy },
        rotationDeg: irot,
        topZ: iz + 95
      })
    } else if (item.type === 'convex-lens' || item.type === 'concave-lens') {
      const defaultF = item.type === 'convex-lens' ? 15 : -15
      const fCm = Number(item.params.focalLengthCm ?? defaultF)
      const halfAperture = Math.max(14, Number(item.params.diameterCm ?? 5) * 5.5)
      const top = rotateLocal(0, -halfAperture, irot)
      const bot = rotateLocal(0, halfAperture, irot)
      lenses.push({
        id: item.id,
        center: { x: ix, y: iy },
        rotationDeg: irot,
        halfAperture,
        focalLengthPx: (Math.abs(fCm) < 1 ? defaultF : fCm) * 10,
        a: { x: ix + top.x, y: iy + top.y },
        b: { x: ix + bot.x, y: iy + bot.y }
      })
    } else if (item.type === 'polarizer') {
      const halfAperture = 34
      const top = rotateLocal(0, -halfAperture, irot)
      const bot = rotateLocal(0, halfAperture, irot)
      filters.push({
        id: item.id,
        kind: 'polarizer',
        center: { x: ix, y: iy },
        rotationDeg: irot,
        axisAngleDeg: Number(item.params.angleDeg ?? item.params.axisDeg ?? 0),
        acceptNormal: { x: 0, y: 0 },
        a: { x: ix + top.x, y: iy + top.y },
        b: { x: ix + bot.x, y: iy + bot.y }
      })
    } else if (item.type === 'phototube') {
      // Quartz light-entrance window faces local -X at x = -34, y in [-30..+30]
      const wTop = rotateLocal(-34, -30, irot)
      const wBot = rotateLocal(-34, 30, irot)
      const winNormal = normalize(rotateLocal(-1, 0, irot))
      filters.push({
        id: item.id,
        kind: 'phototube-window',
        center: { x: ix, y: iy },
        rotationDeg: irot,
        axisAngleDeg: 0,
        acceptNormal: winNormal,
        a: { x: ix + wTop.x, y: iy + wTop.y },
        b: { x: ix + wBot.x, y: iy + wBot.y }
      })
      // Solid tube body behind the quartz window stops grazing or rear-entering beams
      polys.push({
        id: item.id,
        kind: 'phototube-body',
        refractiveIndex: 1,
        vertices: makeBoxVerts(ix, iy, irot, 28, 32),
        center: { x: ix, y: iy },
        rotationDeg: irot,
        topZ: iz + 95
      })
    } else if (item.type === 'photoresistor') {
      polys.push({
        id: item.id,
        kind: 'photoresistor',
        refractiveIndex: 1,
        vertices: makeBoxVerts(ix, iy, irot, 24, 18),
        center: { x: ix, y: iy },
        rotationDeg: irot,
        topZ: iz + 52
      })
    } else if (OPAQUE_BLOCKER_DIMS[item.type]) {
      const d = OPAQUE_BLOCKER_DIMS[item.type]
      polys.push({
        id: item.id,
        kind: 'blocker',
        refractiveIndex: 1,
        vertices: makeBoxVerts(ix, iy, irot, d.w / 2, d.h / 2),
        center: { x: ix, y: iy },
        rotationDeg: irot,
        topZ: iz + d.topZ
      })
    }
  }

  return { polys, lenses, filters }
}

function pointInPolygon(p: Vec2, verts: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i].x
    const yi = verts[i].y
    const xj = verts[j].x
    const yj = verts[j].y
    const intersect = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + EPS) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function intersectRaySegment(
  origin: Vec2,
  dir: Vec2,
  a: Vec2,
  b: Vec2
): { t: number; point: Vec2; normal: Vec2 } | null {
  const ex = b.x - a.x
  const ey = b.y - a.y
  const denom = dir.x * ey - dir.y * ex
  if (Math.abs(denom) < 1e-9) return null

  const ox = a.x - origin.x
  const oy = a.y - origin.y
  const t = (ox * ey - oy * ex) / denom
  const u = (ox * dir.y - oy * dir.x) / denom

  if (t > 1e-3 && u >= -1e-6 && u <= 1 + 1e-6) {
    let nx = -ey
    let ny = ex
    const nLen = Math.hypot(nx, ny)
    if (nLen < EPS) return null
    nx /= nLen
    ny /= nLen
    if (nx * dir.x + ny * dir.y > 0) {
      nx = -nx
      ny = -ny
    }
    return {
      t,
      point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t },
      normal: { x: nx, y: ny }
    }
  }
  return null
}

/**
 * Unified pure-TS spatial optical ray tracer & multi-instrument light coupling engine.
 * Traces laser-pointer, monochromatic-uv-lamp, and 3-beam parallel-light-source rays through
 * lenses, prisms, glass blocks, mirrors, polarizers (Malus's law), opaque blockers,
 * phototube quartz windows, photoresistors, and projection screens.
 */
export function solveOpticalScene(
  apparatus: ApparatusInstance[],
  poseById?: Record<string, { x: number; y: number; z: number; rotation: number }>
): OpticalSceneSolution {
  const { polys, lenses, filters } = buildOpticalElements(apparatus, poseById)
  const rays: TracedLaserResult[] = []
  const phototubeById: Record<string, PhototubeIllumination> = {}
  const photoresistorLuxById: Record<string, number> = {}
  const screenHitsById: Record<string, ScreenRayHit[]> = {}

  let hasAnyLightSource = false

  for (const item of apparatus) {
    const isLaser = item.type === 'laser-pointer'
    const isUvLamp = item.type === 'monochromatic-uv-lamp'
    const isParallel = item.type === 'parallel-light-source'
    const isPoint = item.type === 'point-light-source'
    if (isLaser || isUvLamp || isParallel || isPoint) {
      hasAnyLightSource = true
    }

    if (!isLaser && !isUvLamp && !isParallel) continue

    const isOn = isUvLamp
      ? Boolean(item.params.enabled ?? true)
      : Boolean(item.params.beamOn ?? item.params.enabled ?? true)
    if (!isOn) continue

    const pose = poseById?.[item.id]
    const ix = pose?.x ?? item.x
    const iy = pose?.y ?? item.y
    const iz = pose?.z ?? (item.z ?? 0)
    const irot = pose?.rotation ?? item.rotation

    const wavelengthNm = Number(
      item.params.wavelengthNm ?? (isUvLamp ? 365 : isParallel ? 580 : 650)
    )
    const sourceIntensityPct = isUvLamp ? Math.max(0, Math.min(100, Number(item.params.intensity ?? 70))) : 85
    if (sourceIntensityPct <= 0.1) continue

    const color = wavelengthToHex(wavelengthNm)
    const zPx = iz + 36
    const baseDir = normalize(rotateLocal(1, 0, irot))

    const beamSpecs: Array<{ localX: number; localY: number }> = isParallel
      ? [
          { localX: 54, localY: -14 },
          { localX: 54, localY: 0 },
          { localX: 54, localY: 14 }
        ]
      : [{ localX: isLaser ? 72 : 60, localY: 0 }]

    const allSegments: RaySegment2D[] = []
    let lastIncidenceDeg: number | undefined
    let lastRefractionDeg: number | undefined
    let totalInternalReflection = false

    for (const spec of beamSpecs) {
      const ap = rotateLocal(spec.localX, spec.localY, irot)
      let origin: Vec2 = { x: ix + ap.x, y: iy + ap.y }
      let dir: Vec2 = { ...baseDir }
      let curIntensity = sourceIntensityPct / 100
      let polAngleDeg: number | null = null
      let traveledPx = 0

      for (let bounce = 0; bounce < MAX_BOUNCES; bounce++) {
        if (curIntensity < 0.015) break

        let closestPoly: {
          t: number
          point: Vec2
          normal: Vec2
          poly: OpticalPolygon
        } | null = null

        for (const poly of polys) {
          if (poly.id === item.id) continue
          if (zPx > poly.topZ) continue
          const verts = poly.vertices
          for (let i = 0; i < verts.length; i++) {
            const a = verts[i]
            const b = verts[(i + 1) % verts.length]
            const hit = intersectRaySegment(origin, dir, a, b)
            if (hit && hit.t < MAX_RAY_LENGTH && (!closestPoly || hit.t < closestPoly.t)) {
              closestPoly = { ...hit, poly }
            }
          }
        }

        let closestLens: {
          t: number
          point: Vec2
          normal: Vec2
          lens: OpticalThinLens
        } | null = null

        for (const lens of lenses) {
          const hit = intersectRaySegment(origin, dir, lens.a, lens.b)
          if (hit && hit.t < MAX_RAY_LENGTH && (!closestLens || hit.t < closestLens.t)) {
            closestLens = { ...hit, lens }
          }
        }

        let closestFilter: {
          t: number
          point: Vec2
          normal: Vec2
          filter: OpticalPlaneFilter
        } | null = null

        for (const flt of filters) {
          const hit = intersectRaySegment(origin, dir, flt.a, flt.b)
          if (hit && hit.t < MAX_RAY_LENGTH && (!closestFilter || hit.t < closestFilter.t)) {
            closestFilter = { ...hit, filter: flt }
          }
        }

        const tPoly = closestPoly?.t ?? Infinity
        const tLens = closestLens?.t ?? Infinity
        const tFilter = closestFilter?.t ?? Infinity
        const tMin = Math.min(tPoly, tLens, tFilter)

        if (!Number.isFinite(tMin)) {
          allSegments.push({
            from: origin,
            to: { x: origin.x + dir.x * 650, y: origin.y + dir.y * 650 },
            color,
            zPx,
            intensity: curIntensity
          })
          break
        }

        if (tFilter === tMin && closestFilter) {
          traveledPx += closestFilter.t
          allSegments.push({
            from: origin,
            to: closestFilter.point,
            color,
            zPx,
            intensity: curIntensity
          })

          if (closestFilter.filter.kind === 'polarizer') {
            if (polAngleDeg === null) {
              curIntensity *= 0.5
            } else {
              const rad = ((closestFilter.filter.axisAngleDeg - polAngleDeg) * Math.PI) / 180
              const c = Math.cos(rad)
              curIntensity *= c * c
            }
            polAngleDeg = closestFilter.filter.axisAngleDeg
            origin = {
              x: closestFilter.point.x + dir.x * 0.6,
              y: closestFilter.point.y + dir.y * 0.6
            }
            continue
          }

          // Phototube quartz light-entrance window: check ray enters from front side of window!
          const enterDot = dot(dir, closestFilter.filter.acceptNormal)
          if (enterDot < -0.25) {
            const distFactor = Math.min(1.5, Math.pow(220 / Math.max(95, traveledPx), 1.35))
            const effIntensity = Math.min(100, curIntensity * 100 * distFactor)
            const prev = phototubeById[closestFilter.filter.id]
            // Prefer shortest-wavelength (highest photon energy) or brightest beam hitting the cathode
            if (!prev || wavelengthNm < prev.wavelengthNm || effIntensity > prev.intensity) {
              phototubeById[closestFilter.filter.id] = {
                wavelengthNm,
                intensity: effIntensity,
                distanceCm: Number((traveledPx / 10).toFixed(1)),
                sourceId: item.id
              }
            }
          }
          break
        }

        if (tLens === tMin && closestLens) {
          traveledPx += closestLens.t
          allSegments.push({
            from: origin,
            to: closestLens.point,
            color,
            zPx,
            intensity: curIntensity
          })
          const relWorld = {
            x: closestLens.point.x - closestLens.lens.center.x,
            y: closestLens.point.y - closestLens.lens.center.y
          }
          const relLocal = rotateLocal(relWorld.x, relWorld.y, -closestLens.lens.rotationDeg)
          const dirLocal = rotateLocal(dir.x, dir.y, -closestLens.lens.rotationDeg)
          if (Math.abs(dirLocal.x) > 1e-3) {
            const sgn = dirLocal.x >= 0 ? 1 : -1
            const slopeIn = dirLocal.y / Math.abs(dirLocal.x)
            const slopeOut = slopeIn - relLocal.y / closestLens.lens.focalLengthPx
            const outLocal = normalize({ x: sgn, y: slopeOut })
            dir = normalize(rotateLocal(outLocal.x, outLocal.y, closestLens.lens.rotationDeg))
          }
          origin = {
            x: closestLens.point.x + dir.x * 0.5,
            y: closestLens.point.y + dir.y * 0.5
          }
          continue
        }

        const closest = closestPoly!
        traveledPx += closest.t
        allSegments.push({
          from: origin,
          to: closest.point,
          color,
          zPx,
          intensity: curIntensity
        })

        if (closest.poly.kind === 'screen') {
          const rel = rotateLocal(
            closest.point.x - closest.poly.center.x,
            closest.point.y - closest.poly.center.y,
            -closest.poly.rotationDeg
          )
          const list = screenHitsById[closest.poly.id] ?? []
          list.push({ localY: rel.y, color, intensity: curIntensity })
          screenHitsById[closest.poly.id] = list
          break
        }

        if (closest.poly.kind === 'photoresistor') {
          const distFactor = Math.min(2.2, Math.pow(200 / Math.max(70, traveledPx), 1.4))
          const addLux = Math.round(1600 * curIntensity * distFactor)
          photoresistorLuxById[closest.poly.id] =
            (photoresistorLuxById[closest.poly.id] ?? 20) + addLux
          break
        }

        if (closest.poly.kind === 'blocker' || closest.poly.kind === 'phototube-body') {
          break
        }

        const cosI = Math.min(1, Math.max(0, -dot(dir, closest.normal)))
        if (bounce === 0 && spec.localY === 0) {
          lastIncidenceDeg = (Math.acos(cosI) * 180) / Math.PI
        }

        if (closest.poly.kind === 'mirror') {
          dir = normalize({
            x: dir.x + 2 * cosI * closest.normal.x,
            y: dir.y + 2 * cosI * closest.normal.y
          })
          origin = {
            x: closest.point.x + dir.x * 0.2,
            y: closest.point.y + dir.y * 0.2
          }
          continue
        }

        const probeBehind: Vec2 = {
          x: closest.point.x - dir.x * 0.5,
          y: closest.point.y - dir.y * 0.5
        }
        const currentlyInside = pointInPolygon(probeBehind, closest.poly.vertices)
        const n1 = currentlyInside ? closest.poly.refractiveIndex : 1.0
        const n2 = currentlyInside ? 1.0 : closest.poly.refractiveIndex
        const eta = n1 / n2

        const sinI2 = Math.max(0, 1 - cosI * cosI)
        const sinT2 = eta * eta * sinI2

        if (sinT2 > 1.0 - 1e-7) {
          totalInternalReflection = true
          dir = normalize({
            x: dir.x + 2 * cosI * closest.normal.x,
            y: dir.y + 2 * cosI * closest.normal.y
          })
          origin = {
            x: closest.point.x + dir.x * 0.15,
            y: closest.point.y + dir.y * 0.15
          }
        } else {
          const cosT = Math.sqrt(Math.max(0, 1 - sinT2))
          if (bounce === 0 && spec.localY === 0) {
            lastRefractionDeg = (Math.acos(cosT) * 180) / Math.PI
          }
          dir = normalize({
            x: eta * dir.x + (eta * cosI - cosT) * closest.normal.x,
            y: eta * dir.y + (eta * cosI - cosT) * closest.normal.y
          })
          origin = {
            x: closest.point.x + dir.x * 0.15,
            y: closest.point.y + dir.y * 0.15
          }
        }
      }
    }

    rays.push({
      laserId: item.id,
      wavelengthNm,
      color,
      segments: allSegments,
      lastIncidenceDeg,
      lastRefractionDeg,
      totalInternalReflection
    })
  }

  // Omnidirectional point-light-source proximity illumination onto nearby photoresistors
  const pointLights = apparatus.filter(
    (a) => a.type === 'point-light-source' && Boolean(a.params.beamOn ?? a.params.enabled ?? true)
  )
  if (pointLights.length > 0) {
    for (const pr of apparatus) {
      if (pr.type !== 'photoresistor') continue
      for (const pl of pointLights) {
        const d = Math.hypot(pr.x - pl.x, pr.y - pl.y)
        if (d < 360) {
          const lux = Math.round(1400 * Math.pow(120 / Math.max(55, d), 2))
          photoresistorLuxById[pr.id] = (photoresistorLuxById[pr.id] ?? 20) + lux
        }
      }
    }
  }

  return {
    rays,
    phototubeById,
    photoresistorLuxById,
    screenHitsById,
    hasAnyLightSource
  }
}

/** Backward-compatible helper returning traced optical ray segments for all active light sources */
export function traceOpticalRays(apparatus: ApparatusInstance[]): TracedLaserResult[] {
  return solveOpticalScene(apparatus).rays
}
