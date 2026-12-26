import type { ApparatusInstance, Connection } from '@renderer/core/types'
import { solvePhotoelectric } from '../modern'
import type { PhototubeIllumination } from '../optics/raytracer'

export interface CircuitElementOutput {
  current?: number
  currentMicroA?: number
  currentMa?: number
  voltage?: number
  power?: number
  resistance?: number
  measuredOhm?: number
  brightness?: number
  overload?: boolean
  shortCircuit?: boolean
  conducting?: boolean
  energized?: boolean
  coupledLux?: number
  coupledWavelengthNm?: number
  coupledIntensity?: number
  beamActive?: boolean
  emitsElectrons?: boolean
  stoppingVoltageV?: number
  cutoffWavelengthNm?: number
}

export interface OpticalCircuitCoupling {
  phototubeById?: Record<string, PhototubeIllumination>
  photoresistorLuxById?: Record<string, number>
  hasAnyLightSource?: boolean
}

/** Pure physics resistance helpers for sensors & metal wire resistivity board */
export function calcThermistorResistance(tempC: number, mode: string): number {
  const tK = Math.max(220, tempC + 273.15)
  const t0 = 298.15 // 25°C
  if (mode.toLowerCase() === 'ptc') {
    return Math.max(5, 100 * Math.exp(0.035 * (tempC - 25)))
  }
  // Standard NTC thermistor (R25 = 100 Ω, B = 3400 K)
  return Math.max(2, 100 * Math.exp(3400 * (1 / tK - 1 / t0)))
}

export function calcPhotoresistorResistance(lux: number): number {
  const clamped = Math.max(1, lux)
  // Typical CdS LDR: ~10 kΩ in dark (1 lux), ~30 Ω in bright light (1000 lux)
  return Math.max(15, 12000 * Math.pow(clamped, -0.78))
}

const WIRE_RESISTIVITY: Record<string, number> = {
  nichrome: 1.1e-6, // Ω·m
  constantan: 4.9e-7,
  iron: 1.0e-7,
  copper: 1.72e-8
}

export function calcMetalWireResistance(
  material: string,
  lengthCm: number,
  diameterMm: number
): number {
  const rho = WIRE_RESISTIVITY[material] ?? WIRE_RESISTIVITY.nichrome
  const L = Math.max(0.05, lengthCm / 100)
  const r = Math.max(0.05, diameterMm) / 2000
  const area = Math.PI * r * r
  return (rho * L) / area
}

export interface CircuitSolution {
  byApparatusId: Record<string, CircuitElementOutput>
  warnings: string[]
  hasActiveCircuit: boolean
}

interface ResistorStamp {
  a: number
  b: number
  r: number
}

interface VoltageSourceStamp {
  pos: number
  neg: number
  voltage: number
  apparatusId: string
}

class UnionFind {
  private parent = new Map<string, string>()

  find(x: string): string {
    if (!this.parent.has(x)) this.parent.set(x, x)
    let root = x
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!
    }
    let cur = x
    while (cur !== root) {
      const next = this.parent.get(cur)!
      this.parent.set(cur, root)
      cur = next
    }
    return root
  }

  union(a: string, b: string): void {
    const ra = this.find(a)
    const rb = this.find(b)
    if (ra !== rb) this.parent.set(ra, rb)
  }
}

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length
  if (n === 0) return []
  const M = A.map((row, i) => [...row, b[i]])

  for (let col = 0; col < n; col++) {
    let pivotRow = col
    let maxAbs = Math.abs(M[col][col])
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col])
      if (v > maxAbs) {
        maxAbs = v
        pivotRow = r
      }
    }
    if (maxAbs < 1e-13) return null
    if (pivotRow !== col) {
      const tmp = M[col]
      M[col] = M[pivotRow]
      M[pivotRow] = tmp
    }

    const pivot = M[col][col]
    for (let j = col; j <= n; j++) M[col][j] /= pivot

    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const factor = M[r][col]
      if (Math.abs(factor) < 1e-15) continue
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j]
      }
    }
  }
  return M.map((row) => row[n])
}

/**
 * Pure TypeScript DC Modified Nodal Analysis (MNA) circuit solver.
 * Handles DC power supply (E, r), SPST switch, fixed resistor, 4-post slide rheostat,
 * miniature bulb, dual-range ammeter (0.6A/3A), and dual-range voltmeter (3V/15V).
 */
export function solveCircuitDC(
  apparatus: ApparatusInstance[],
  connections: Connection[],
  coupledTempCById?: Record<string, number>,
  opticalCoupling?: OpticalCircuitCoupling
): CircuitSolution {
  const elecConns = connections.filter((c) => c.type === 'electrical')
  const byApparatusId: Record<string, CircuitElementOutput> = {}
  const warnings: string[] = []

  if (elecConns.length === 0) {
    return { byApparatusId, warnings, hasActiveCircuit: false }
  }

  const uf = new UnionFind()
  const pinKey = (appId: string, portId: string) => `${appId}::${portId}`

  for (const conn of elecConns) {
    uf.union(pinKey(conn.fromApparatusId, conn.fromPortId), pinKey(conn.toApparatusId, conn.toPortId))
  }

  // Register internal auxiliary pins (e.g. DC source internal node, rheostat wiper)
  const rootToIndex = new Map<string, number>()
  const getNode = (key: string): number => {
    const r = uf.find(key)
    let idx = rootToIndex.get(r)
    if (idx === undefined) {
      idx = rootToIndex.size
      rootToIndex.set(r, idx)
    }
    return idx
  }

  // Pick ground reference: first DC power supply negative terminal, else multimeter black probe, else first node
  const firstSource = apparatus.find((a) => a.type === 'dc-power-supply')
  const firstOhmDmm = apparatus.find(
    (a) => a.type === 'multimeter' && String(a.params.mode ?? 'ohm-x10').startsWith('ohm')
  )
  if (firstSource) {
    getNode(pinKey(firstSource.id, 'neg')) // index 0 = GND
  } else if (firstOhmDmm) {
    getNode(pinKey(firstOhmDmm.id, 'black-probe'))
  }

  // Track which pins are wired on meters so unused range terminals don't confuse readings
  const wiredPins = new Set<string>()
  for (const conn of elecConns) {
    wiredPins.add(pinKey(conn.fromApparatusId, conn.fromPortId))
    wiredPins.add(pinKey(conn.toApparatusId, conn.toPortId))
  }

  // Helper building & solving linear MNA stamps for a given diode/relay switching state
  const solvePass = (
    diodeConducting: Map<string, boolean>,
    relayEnergized: Map<string, boolean>
  ): {
    sol: number[] | null
    sources: VoltageSourceStamp[]
    numV: number
    dmmOhmSourceIdx: Map<string, number>
  } => {
    const resistors: ResistorStamp[] = []
    const sources: VoltageSourceStamp[] = []
    const dmmOhmSourceIdx = new Map<string, number>()

    for (const item of apparatus) {
      switch (item.type) {
        case 'dc-power-supply': {
          const on = Boolean(item.params.powerOn ?? true)
          const emf = on ? Number(item.params.voltage ?? 6) : 0
          const rInt = Math.max(0.01, Number(item.params.internalResistance ?? 0.5))
          const nNeg = getNode(pinKey(item.id, 'neg'))
          const nPos = getNode(pinKey(item.id, 'pos'))
          const nMid = getNode(`${item.id}::__internal_emf`)
          sources.push({ pos: nMid, neg: nNeg, voltage: emf, apparatusId: item.id })
          resistors.push({ a: nMid, b: nPos, r: rInt })
          break
        }

        case 'spst-switch': {
          if (Boolean(item.params.closed ?? false)) {
            resistors.push({ a: getNode(pinKey(item.id, 't1')), b: getNode(pinKey(item.id, 't2')), r: 0.002 })
          }
          break
        }

        case 'spdt-switch': {
          const pos = String(item.params.throwPos ?? 'a')
          const nCom = getNode(pinKey(item.id, 'com'))
          if (pos === 'a') {
            resistors.push({ a: nCom, b: getNode(pinKey(item.id, 'a')), r: 0.002 })
          } else if (pos === 'b') {
            resistors.push({ a: nCom, b: getNode(pinKey(item.id, 'b')), r: 0.002 })
          }
          break
        }

        case 'fixed-resistor': {
          const r = Math.max(0.1, Number(item.params.resistance ?? 10))
          resistors.push({ a: getNode(pinKey(item.id, 't1')), b: getNode(pinKey(item.id, 't2')), r })
          break
        }

        case 'resistance-box': {
          const r = Math.max(0.05, Number(item.params.resistance ?? 100))
          resistors.push({ a: getNode(pinKey(item.id, 't1')), b: getNode(pinKey(item.id, 't2')), r })
          break
        }

        case 'thermistor': {
          const effTemp = coupledTempCById?.[item.id] ?? Number(item.params.temperatureC ?? 25)
          const r = calcThermistorResistance(effTemp, String(item.params.mode ?? 'ntc'))
          resistors.push({ a: getNode(pinKey(item.id, 't1')), b: getNode(pinKey(item.id, 't2')), r })
          break
        }

        case 'photoresistor': {
          const effLux =
            opticalCoupling?.photoresistorLuxById?.[item.id] ??
            Number(item.params.illuminanceLux ?? 200)
          const r = calcPhotoresistorResistance(effLux)
          resistors.push({ a: getNode(pinKey(item.id, 't1')), b: getNode(pinKey(item.id, 't2')), r })
          break
        }

        case 'metal-wire-board': {
          const r = calcMetalWireResistance(
            String(item.params.material ?? 'nichrome'),
            Number(item.params.lengthCm ?? 50),
            Number(item.params.diameterMm ?? 0.4)
          )
          resistors.push({ a: getNode(pinKey(item.id, 't1')), b: getNode(pinKey(item.id, 't2')), r })
          break
        }

        case 'galvanometer': {
          const rG = Math.max(10, Number(item.params.internalResistance ?? 100))
          resistors.push({ a: getNode(pinKey(item.id, 'pos')), b: getNode(pinKey(item.id, 'neg')), r: rG })
          break
        }

        case 'microammeter': {
          const rM = Math.max(10, Number(item.params.internalResistance ?? 50))
          resistors.push({ a: getNode(pinKey(item.id, 'pos')), b: getNode(pinKey(item.id, 'neg')), r: rM })
          break
        }

        case 'diode': {
          // Piecewise-linear polarity-aware diode: forward conducts (15 Ω), reverse blocks (10 MΩ)
          const isFwd = diodeConducting.get(item.id) ?? true
          resistors.push({
            a: getNode(pinKey(item.id, 'anode')),
            b: getNode(pinKey(item.id, 'cathode')),
            r: isFwd ? 15 : 1e7
          })
          break
        }

        case 'relay-module': {
          // Control electromagnet coil (40 Ω) + auto/manual NO contact switch
          resistors.push({ a: getNode(pinKey(item.id, 'coil-1')), b: getNode(pinKey(item.id, 'coil-2')), r: 40 })
          const isClosed = relayEnergized.get(item.id) ?? Boolean(item.params.energized ?? false)
          if (isClosed) {
            resistors.push({ a: getNode(pinKey(item.id, 'com')), b: getNode(pinKey(item.id, 'no')), r: 0.05 })
          }
          break
        }

        case 'multimeter': {
          const mode = String(item.params.mode ?? 'ohm-x10')
          const nRed = getNode(pinKey(item.id, 'red-probe'))
          const nBlk = getNode(pinKey(item.id, 'black-probe'))
          if (mode.startsWith('ohm')) {
            // Internal 1.5V ohmmeter battery (red-probe = internal + in digital DMM convention for intuitive diode forward test)
            const nMid = getNode(`${item.id}::__ohm_emf`)
            dmmOhmSourceIdx.set(item.id, sources.length)
            sources.push({ pos: nMid, neg: nBlk, voltage: 1.5, apparatusId: item.id })
            resistors.push({ a: nMid, b: nRed, r: 10 })
          } else if (mode.startsWith('dca')) {
            resistors.push({ a: nRed, b: nBlk, r: 0.2 })
          } else {
            resistors.push({ a: nRed, b: nBlk, r: 1e6 })
          }
          break
        }

        case 'phototube': {
          // High-impedance vacuum gap so voltmeter reads applied retarding voltage cleanly
          resistors.push({ a: getNode(pinKey(item.id, 'anode')), b: getNode(pinKey(item.id, 'cathode')), r: 1e6 })
          break
        }

        case 'slide-rheostat': {
          const rMax = Math.max(1, Number(item.params.maxResistance ?? 20))
          const p = Math.min(1, Math.max(0, Number(item.params.sliderPos ?? 0.5)))
          const nA = getNode(pinKey(item.id, 'A'))
          const nB = getNode(pinKey(item.id, 'B'))
          const nC = getNode(pinKey(item.id, 'C'))
          const nD = getNode(pinKey(item.id, 'D'))
          const nW = getNode(`${item.id}::__wiper`)
          resistors.push({ a: nA, b: nW, r: Math.max(0.02, rMax * p) })
          resistors.push({ a: nW, b: nB, r: Math.max(0.02, rMax * (1 - p)) })
          resistors.push({ a: nC, b: nW, r: 0.002 })
          resistors.push({ a: nD, b: nW, r: 0.002 })
          break
        }

        case 'light-bulb': {
          const uRated = Math.max(0.5, Number(item.params.ratedVoltage ?? 2.5))
          const iRated = Math.max(0.05, Number(item.params.ratedCurrent ?? 0.3))
          const rBulb = uRated / iRated
          resistors.push({ a: getNode(pinKey(item.id, 't1')), b: getNode(pinKey(item.id, 't2')), r: rBulb })
          break
        }

        case 'ammeter': {
          const rA = Math.max(0.01, Number(item.params.internalResistance ?? 0.1))
          const nNeg = getNode(pinKey(item.id, 'neg'))
          const activePos = wiredPins.has(pinKey(item.id, 'r3')) ? 'r3' : 'r06'
          const nPos = getNode(pinKey(item.id, activePos))
          resistors.push({ a: nPos, b: nNeg, r: rA })
          break
        }

        case 'voltmeter': {
          const rV = Math.max(500, Number(item.params.internalResistance ?? 3000))
          const nNeg = getNode(pinKey(item.id, 'neg'))
          const activePos = wiredPins.has(pinKey(item.id, 'r15')) ? 'r15' : 'r3'
          const nPos = getNode(pinKey(item.id, activePos))
          resistors.push({ a: nPos, b: nNeg, r: rV })
          break
        }
      }
    }

    const nodeCount = rootToIndex.size
    if (nodeCount <= 1 || sources.length === 0) {
      return { sol: null, sources, numV: Math.max(0, nodeCount - 1), dmmOhmSourceIdx }
    }

    const numV = nodeCount - 1
    const dim = numV + sources.length
    const A: number[][] = Array.from({ length: dim }, () => Array(dim).fill(0))
    const b: number[] = Array(dim).fill(0)

    const GMIN = 1e-10
    for (let i = 0; i < numV; i++) A[i][i] += GMIN

    for (const res of resistors) {
      const g = 1 / res.r
      if (res.a > 0) A[res.a - 1][res.a - 1] += g
      if (res.b > 0) A[res.b - 1][res.b - 1] += g
      if (res.a > 0 && res.b > 0) {
        A[res.a - 1][res.b - 1] -= g
        A[res.b - 1][res.a - 1] -= g
      }
    }

    sources.forEach((src, k) => {
      const row = numV + k
      if (src.pos > 0) {
        A[src.pos - 1][row] += 1
        A[row][src.pos - 1] += 1
      }
      if (src.neg > 0) {
        A[src.neg - 1][row] -= 1
        A[row][src.neg - 1] -= 1
      }
      b[row] = src.voltage
    })

    return { sol: solveLinearSystem(A, b), sources, numV, dmmOhmSourceIdx }
  }

  // Pass 1 -> detect reverse-biased diodes & sensor-triggered auto-relay pull-in -> Pass 2 if topology changed
  const diodeConducting = new Map<string, boolean>()
  const relayEnergized = new Map<string, boolean>()
  let pass = solvePass(diodeConducting, relayEnergized)
  if (pass.sol) {
    let topologyChanged = false
    const getV1 = (nodeIdx: number) => (nodeIdx === 0 ? 0 : pass.sol![nodeIdx - 1] ?? 0)

    for (const item of apparatus) {
      if (item.type === 'diode') {
        const vDrop = getV1(getNode(pinKey(item.id, 'anode'))) - getV1(getNode(pinKey(item.id, 'cathode')))
        if (vDrop < 0.02) {
          diodeConducting.set(item.id, false)
          topologyChanged = true
        } else {
          diodeConducting.set(item.id, true)
        }
      } else if (item.type === 'relay-module') {
        const vCoil = Math.abs(getV1(getNode(pinKey(item.id, 'coil-1'))) - getV1(getNode(pinKey(item.id, 'coil-2'))))
        const iCoilMa = (vCoil / 40) * 1000
        const thresholdMa = Number(item.params.pullInMa ?? 30)
        const shouldClose = Boolean(item.params.energized ?? false) || iCoilMa >= thresholdMa
        if (shouldClose !== Boolean(item.params.energized ?? false)) {
          relayEnergized.set(item.id, shouldClose)
          topologyChanged = true
        } else {
          relayEnergized.set(item.id, shouldClose)
        }
      }
    }

    if (topologyChanged) {
      pass = solvePass(diodeConducting, relayEnergized)
    }
  }

  const { sol, sources, numV, dmmOhmSourceIdx } = pass
  let hasActiveCurrent = false

  if (sol) {
    const getV = (nodeIdx: number) => (nodeIdx === 0 ? 0 : sol[nodeIdx - 1] ?? 0)

    for (let k = 0; k < sources.length; k++) {
      const src = sources[k]
      const current = Math.abs(sol[numV + k] ?? 0)
      if (current > 1e-4) hasActiveCurrent = true
      const isDmm = dmmOhmSourceIdx.get(src.apparatusId) === k
      if (!isDmm) {
        const shortCircuit = current > 10
        if (shortCircuit) {
          warnings.push(`警告：直流电源电流高达 ${current.toFixed(2)}A，疑似发生电源短路！`)
        }
        byApparatusId[src.apparatusId] = {
          current,
          voltage: src.voltage,
          power: current * src.voltage,
          shortCircuit
        }
      }
    }

    for (const item of apparatus) {
      if (item.type === 'ammeter') {
        const rA = Math.max(0.01, Number(item.params.internalResistance ?? 0.1))
        const activePos = wiredPins.has(pinKey(item.id, 'r3')) ? 'r3' : 'r06'
        const vDiff = getV(getNode(pinKey(item.id, activePos))) - getV(getNode(pinKey(item.id, 'neg')))
        const current = vDiff / rA
        const rangeMax = activePos === 'r3' ? 3 : Number(item.params.range ?? 0.6)
        const overload = Math.abs(current) > rangeMax * 1.05
        if (overload) {
          warnings.push(`电流表（${item.label || 'A'}）示数 ${Math.abs(current).toFixed(2)}A 超出量程 ${rangeMax}A！`)
        }
        byApparatusId[item.id] = { current: Math.abs(current), voltage: Math.abs(vDiff), overload }
      } else if (item.type === 'voltmeter') {
        const activePos = wiredPins.has(pinKey(item.id, 'r15')) ? 'r15' : 'r3'
        const vDiff = getV(getNode(pinKey(item.id, activePos))) - getV(getNode(pinKey(item.id, 'neg')))
        const rangeMax = activePos === 'r15' ? 15 : Number(item.params.range ?? 3)
        const overload = Math.abs(vDiff) > rangeMax * 1.05
        if (overload) {
          warnings.push(`电压表（${item.label || 'V'}）示数 ${Math.abs(vDiff).toFixed(2)}V 超出量程 ${rangeMax}V！`)
        }
        byApparatusId[item.id] = { voltage: Math.abs(vDiff), overload }
      } else if (item.type === 'light-bulb') {
        const uRated = Math.max(0.5, Number(item.params.ratedVoltage ?? 2.5))
        const iRated = Math.max(0.05, Number(item.params.ratedCurrent ?? 0.3))
        const rBulb = uRated / iRated
        const pRated = uRated * iRated
        const vDiff = Math.abs(getV(getNode(pinKey(item.id, 't1'))) - getV(getNode(pinKey(item.id, 't2'))))
        const current = vDiff / rBulb
        const power = vDiff * current
        const brightness = pRated > 0 ? Math.min(1.4, Math.pow(power / pRated, 0.7)) : 0
        byApparatusId[item.id] = {
          voltage: vDiff,
          current,
          power,
          brightness,
          overload: vDiff > uRated * 1.6
        }
      } else if (item.type === 'fixed-resistor' || item.type === 'resistance-box') {
        const r = Math.max(0.05, Number(item.params.resistance ?? 10))
        const vDiff = Math.abs(getV(getNode(pinKey(item.id, 't1'))) - getV(getNode(pinKey(item.id, 't2'))))
        byApparatusId[item.id] = { voltage: vDiff, current: vDiff / r, power: (vDiff * vDiff) / r, resistance: r }
      } else if (item.type === 'thermistor') {
        const effTemp = coupledTempCById?.[item.id] ?? Number(item.params.temperatureC ?? 25)
        const r = calcThermistorResistance(effTemp, String(item.params.mode ?? 'ntc'))
        const vDiff = Math.abs(getV(getNode(pinKey(item.id, 't1'))) - getV(getNode(pinKey(item.id, 't2'))))
        byApparatusId[item.id] = { voltage: vDiff, current: vDiff / r, resistance: r }
      } else if (item.type === 'photoresistor') {
        const coupledLux = opticalCoupling?.photoresistorLuxById?.[item.id]
        const effLux = coupledLux ?? Number(item.params.illuminanceLux ?? 200)
        const r = calcPhotoresistorResistance(effLux)
        const vDiff = Math.abs(getV(getNode(pinKey(item.id, 't1'))) - getV(getNode(pinKey(item.id, 't2'))))
        byApparatusId[item.id] = {
          voltage: vDiff,
          current: vDiff / r,
          resistance: r,
          ...(coupledLux !== undefined ? { coupledLux } : {})
        }
      } else if (item.type === 'metal-wire-board') {
        const r = calcMetalWireResistance(
          String(item.params.material ?? 'nichrome'),
          Number(item.params.lengthCm ?? 50),
          Number(item.params.diameterMm ?? 0.4)
        )
        const vDiff = Math.abs(getV(getNode(pinKey(item.id, 't1'))) - getV(getNode(pinKey(item.id, 't2'))))
        byApparatusId[item.id] = { voltage: vDiff, current: vDiff / r, resistance: r }
      } else if (item.type === 'diode') {
        const fwd = diodeConducting.get(item.id) ?? false
        const r = fwd ? 15 : 1e7
        const vDiff = getV(getNode(pinKey(item.id, 'anode'))) - getV(getNode(pinKey(item.id, 'cathode')))
        byApparatusId[item.id] = { voltage: vDiff, current: fwd ? vDiff / r : 0, resistance: r, conducting: fwd }
      } else if (item.type === 'relay-module') {
        const vCoil = Math.abs(getV(getNode(pinKey(item.id, 'coil-1'))) - getV(getNode(pinKey(item.id, 'coil-2'))))
        const iCoilMa = (vCoil / 40) * 1000
        const closed = relayEnergized.get(item.id) ?? Boolean(item.params.energized ?? false)
        byApparatusId[item.id] = { currentMa: iCoilMa, current: iCoilMa / 1000, energized: closed }
      } else if (item.type === 'multimeter') {
        const mode = String(item.params.mode ?? 'ohm-x10')
        const vDiff = getV(getNode(pinKey(item.id, 'red-probe'))) - getV(getNode(pinKey(item.id, 'black-probe')))
        if (mode.startsWith('ohm')) {
          const srcIdx = dmmOhmSourceIdx.get(item.id)
          const iTest = srcIdx !== undefined ? Math.abs(sol[numV + srcIdx] ?? 0) : 0
          const measuredOhm = iTest > 1e-6 ? Math.max(0, 1.5 / iTest - 10) : Infinity
          byApparatusId[item.id] = { measuredOhm, resistance: measuredOhm, current: iTest }
        } else if (mode.startsWith('dca')) {
          const current = vDiff / 0.2
          byApparatusId[item.id] = { current: Math.abs(current), currentMa: Math.abs(current) * 1000 }
        } else {
          byApparatusId[item.id] = { voltage: Math.abs(vDiff) }
        }
      } else if (item.type === 'spst-switch') {
        const closed = Boolean(item.params.closed ?? false)
        const vDiff = Math.abs(getV(getNode(pinKey(item.id, 't1'))) - getV(getNode(pinKey(item.id, 't2'))))
        byApparatusId[item.id] = { voltage: vDiff, current: closed ? vDiff / 0.002 : 0 }
      } else if (item.type === 'spdt-switch') {
        const pos = String(item.params.throwPos ?? 'a')
        const activePin = pos === 'a' ? 'a' : pos === 'b' ? 'b' : null
        const vDiff = activePin
          ? Math.abs(getV(getNode(pinKey(item.id, 'com'))) - getV(getNode(pinKey(item.id, activePin))))
          : 0
        byApparatusId[item.id] = { voltage: vDiff, current: activePin ? vDiff / 0.002 : 0 }
      } else if (item.type === 'slide-rheostat') {
        const rMax = Math.max(1, Number(item.params.maxResistance ?? 20))
        const ratio = Math.min(0.98, Math.max(0.02, Number(item.params.sliderPos ?? item.params.sliderRatio ?? 0.5)))
        const rL = Math.max(0.05, rMax * ratio)
        const rR = Math.max(0.05, rMax * (1 - ratio))
        const vA = getV(getNode(pinKey(item.id, 'A')))
        const vB = getV(getNode(pinKey(item.id, 'B')))
        const vW = getV(getNode(pinKey(item.id, 'C')))
        const iL = Math.abs(vA - vW) / rL
        const iR = Math.abs(vB - vW) / rR
        byApparatusId[item.id] = { current: Math.max(iL, iR), resistance: rL }
      } else if (item.type === 'galvanometer' || item.type === 'microammeter') {
        const rM = Math.max(10, Number(item.params.internalResistance ?? (item.type === 'galvanometer' ? 100 : 50)))
        const vDiff = getV(getNode(pinKey(item.id, 'pos'))) - getV(getNode(pinKey(item.id, 'neg')))
        const rawCurrent = vDiff / rM
        const current = Math.abs(rawCurrent) < 1e-9 ? 0 : rawCurrent
        byApparatusId[item.id] = { current, currentMicroA: current * 1e6, voltage: vDiff }
      }
    }
  }

  // AC Transformer Coupling (Exp 17): AC signal source -> transformer primary -> secondary voltmeters/multimeters
  const acSources = apparatus.filter((a) => a.type === 'ac-signal-source')
  const transformers = apparatus.filter((a) => a.type === 'transformer')
  const arePinsConnected = (aId: string, aPin: string, bId: string, bPin: string) =>
    uf.find(pinKey(aId, aPin)) === uf.find(pinKey(bId, bPin))

  for (const tf of transformers) {
    const n1 = Math.max(1, Number(tf.params.primaryTurns ?? 400))
    const n2 = Number(tf.params.secondaryTurns ?? 800)
    let u1 = Number(tf.params.primaryVoltageV ?? 6)
    const linkedAc = acSources.find(
      (ac) =>
        (arePinsConnected(ac.id, 'ac1', tf.id, 'p1') && arePinsConnected(ac.id, 'ac2', tf.id, 'p2')) ||
        (arePinsConnected(ac.id, 'ac1', tf.id, 'p2') && arePinsConnected(ac.id, 'ac2', tf.id, 'p1'))
    )
    if (linkedAc) {
      u1 = Boolean(linkedAc.params.powerOn ?? true) ? Number(linkedAc.params.voltageVrms ?? 6) : 0
    }
    const u2 = (u1 * n2) / n1
    byApparatusId[tf.id] = { ...(byApparatusId[tf.id] ?? {}), voltage: u2 }
    if (u1 > 0) hasActiveCurrent = true

    // Feed primary & secondary AC RMS readings to any wired voltmeter / multimeter
    for (const m of apparatus) {
      if (m.type !== 'voltmeter' && m.type !== 'multimeter') continue
      const pPos = m.type === 'multimeter' ? 'red-probe' : wiredPins.has(pinKey(m.id, 'r15')) ? 'r15' : 'r3'
      const pNeg = m.type === 'multimeter' ? 'black-probe' : 'neg'
      const onPrimary =
        (arePinsConnected(m.id, pPos, tf.id, 'p1') && arePinsConnected(m.id, pNeg, tf.id, 'p2')) ||
        (arePinsConnected(m.id, pPos, tf.id, 'p2') && arePinsConnected(m.id, pNeg, tf.id, 'p1'))
      const onSecondary =
        (arePinsConnected(m.id, pPos, tf.id, 's1') && arePinsConnected(m.id, pNeg, tf.id, 's2')) ||
        (arePinsConnected(m.id, pPos, tf.id, 's2') && arePinsConnected(m.id, pNeg, tf.id, 's1'))
      if (onPrimary) byApparatusId[m.id] = { ...(byApparatusId[m.id] ?? {}), voltage: u1 }
      else if (onSecondary) byApparatusId[m.id] = { ...(byApparatusId[m.id] ?? {}), voltage: u2 }
    }
  }

  // Helper: check whether a microammeter forms a real closed conductive loop with a phototube (Exp 21)
  const isClosedPhototubeLoop = (ptId: string, uaId: string): boolean => {
    const nAnode = getNode(pinKey(ptId, 'anode'))
    const nCath = getNode(pinKey(ptId, 'cathode'))
    const nUaPos = getNode(pinKey(uaId, 'pos'))
    const nUaNeg = getNode(pinKey(uaId, 'neg'))

    const directToAnode = nUaPos === nAnode || nUaNeg === nAnode
    const directToCath = nUaPos === nCath || nUaNeg === nCath
    if (!directToAnode && !directToCath) return false

    const adj = new Map<number, Set<number>>()
    const addEdge = (a: number, b: number) => {
      if (a === b) return
      if (!adj.has(a)) adj.set(a, new Set())
      if (!adj.has(b)) adj.set(b, new Set())
      adj.get(a)!.add(b)
      adj.get(b)!.add(a)
    }
    for (const item of apparatus) {
      if (item.id === ptId || item.id === uaId) continue
      if (item.type === 'dc-power-supply') {
        addEdge(getNode(pinKey(item.id, 'pos')), getNode(pinKey(item.id, 'neg')))
      } else if (item.type === 'slide-rheostat') {
        const nA = getNode(pinKey(item.id, 'A'))
        const nB = getNode(pinKey(item.id, 'B'))
        const nC = getNode(pinKey(item.id, 'C'))
        const nD = getNode(pinKey(item.id, 'D'))
        addEdge(nC, nD)
        addEdge(nA, nC)
        addEdge(nB, nC)
        addEdge(nA, nB)
      } else if (item.type === 'spst-switch') {
        if (Boolean(item.params.closed ?? false)) {
          addEdge(getNode(pinKey(item.id, 't1')), getNode(pinKey(item.id, 't2')))
        }
      } else if (item.type === 'spdt-switch') {
        const pos = String(item.params.throwPos ?? 'a')
        if (pos === 'a') addEdge(getNode(pinKey(item.id, 'com')), getNode(pinKey(item.id, 'a')))
        if (pos === 'b') addEdge(getNode(pinKey(item.id, 'com')), getNode(pinKey(item.id, 'b')))
      } else if (
        item.type === 'fixed-resistor' ||
        item.type === 'resistance-box' ||
        item.type === 'light-bulb' ||
        item.type === 'thermistor' ||
        item.type === 'photoresistor' ||
        item.type === 'metal-wire-board'
      ) {
        addEdge(getNode(pinKey(item.id, 't1')), getNode(pinKey(item.id, 't2')))
      } else if (item.type === 'ammeter') {
        const nNeg = getNode(pinKey(item.id, 'neg'))
        if (wiredPins.has(pinKey(item.id, 'r06'))) addEdge(nNeg, getNode(pinKey(item.id, 'r06')))
        if (wiredPins.has(pinKey(item.id, 'r3'))) addEdge(nNeg, getNode(pinKey(item.id, 'r3')))
      } else if (item.type === 'galvanometer' || item.type === 'microammeter') {
        addEdge(getNode(pinKey(item.id, 'pos')), getNode(pinKey(item.id, 'neg')))
      }
    }

    const canReach = (start: number, goal: number): boolean => {
      if (start === goal) return true
      const seen = new Set<number>([start])
      const q = [start]
      while (q.length > 0) {
        const cur = q.shift()!
        const nexts = adj.get(cur)
        if (!nexts) continue
        for (const nxt of nexts) {
          if (nxt === goal) return true
          if (!seen.has(nxt)) {
            seen.add(nxt)
            q.push(nxt)
          }
        }
      }
      return false
    }

    return (
      (canReach(nUaPos, nAnode) && canReach(nUaNeg, nCath)) ||
      (canReach(nUaNeg, nAnode) && canReach(nUaPos, nCath))
    )
  }

  // Photoelectric Effect Spatial Light + Closed-Loop Circuit Coupling (Exp 21)
  const sceneHasLightSource =
    opticalCoupling?.hasAnyLightSource ??
    apparatus.some((a) => a.type === 'monochromatic-uv-lamp' || a.type === 'laser-pointer')
  for (const pt of apparatus) {
    if (pt.type !== 'phototube') continue

    const illum = opticalCoupling?.phototubeById?.[pt.id]
    const wl = illum
      ? illum.wavelengthNm
      : sceneHasLightSource
        ? Number(
            apparatus.find((a) => a.type === 'monochromatic-uv-lamp')?.params.wavelengthNm ??
              pt.params.wavelengthNm ??
              365
          )
        : Number(pt.params.wavelengthNm ?? 365)
    const intensity = illum
      ? illum.intensity
      : sceneHasLightSource
        ? 0
        : Number(pt.params.intensity ?? 60)

    const res = solvePhotoelectric(wl, String(pt.params.cathode ?? 'sodium'), intensity)

    const uRev = sol
      ? Math.max(
          0,
          (getNode(pinKey(pt.id, 'cathode')) === 0 ? 0 : sol[getNode(pinKey(pt.id, 'cathode')) - 1] ?? 0) -
            (getNode(pinKey(pt.id, 'anode')) === 0 ? 0 : sol[getNode(pinKey(pt.id, 'anode')) - 1] ?? 0)
        )
      : 0

    const rawPhotoUa =
      intensity > 0.1 && res.emitsElectrons && res.stoppingVoltageV > 0 && uRev < res.stoppingVoltageV
        ? res.saturationCurrentMicroA * Math.pow(1 - uRev / res.stoppingVoltageV, 0.8)
        : 0

    let anyClosedMeter = false
    for (const ua of apparatus) {
      if (ua.type !== 'microammeter') continue
      if (isClosedPhototubeLoop(pt.id, ua.id)) {
        anyClosedMeter = true
        byApparatusId[ua.id] = {
          ...(byApparatusId[ua.id] ?? {}),
          currentMicroA: rawPhotoUa,
          current: rawPhotoUa * 1e-6
        }
        if (rawPhotoUa > 0.1) hasActiveCurrent = true
      }
    }

    const effectivePhotoUa = anyClosedMeter ? rawPhotoUa : 0
    byApparatusId[pt.id] = {
      ...(byApparatusId[pt.id] ?? {}),
      voltage: uRev,
      currentMicroA: effectivePhotoUa,
      conducting: effectivePhotoUa > 0.1,
      coupledWavelengthNm: wl,
      coupledIntensity: intensity,
      beamActive: intensity > 0.1,
      emitsElectrons: intensity > 0.1 && res.emitsElectrons,
      stoppingVoltageV: res.stoppingVoltageV,
      cutoffWavelengthNm: res.cutoffWavelengthNm
    }
  }

  return { byApparatusId, warnings, hasActiveCircuit: hasActiveCurrent }
}
