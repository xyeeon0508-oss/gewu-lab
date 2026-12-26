import type { ApparatusInstance, Connection } from '@renderer/core/types'
import { solveMechanicalHanging, type HangingSolution } from './mechanics/hanging'
import { solveSurfaceMounting, type MountingSolution } from './mechanics/mounting'
import { solveCircuitDC, type CircuitSolution } from './circuit/mna'
import { solveOpticalScene, type TracedLaserResult } from './optics/raytracer'

export interface CombinedSimulationSnapshot {
  hanging: HangingSolution
  mounting: MountingSolution
  circuit: CircuitSolution
  optics: TracedLaserResult[]
  apparatusOutputs: Record<string, Record<string, unknown>>
  warnings: string[]
}

export function solveScenePhysics(
  apparatus: ApparatusInstance[],
  connections: Connection[]
): CombinedSimulationSnapshot {
  const hanging = solveMechanicalHanging(apparatus, connections)
  const mounting = solveSurfaceMounting(apparatus, hanging, connections)
  const opticalScene = solveOpticalScene(apparatus, mounting.byId)
  const circuit = solveCircuitDC(apparatus, connections, mounting.coupledTempCById, {
    phototubeById: opticalScene.phototubeById,
    photoresistorLuxById: opticalScene.photoresistorLuxById,
    hasAnyLightSource: opticalScene.hasAnyLightSource
  })
  const optics = opticalScene.rays
  const apparatusOutputs: Record<string, Record<string, unknown>> = {}

  const opticsByLaser = new Map(optics.map((r) => [r.laserId, r]))

  for (const item of apparatus) {
    const h = hanging.byId[item.id]
    const m = mounting.byId[item.id]
    const c = circuit.byApparatusId[item.id]
    const o = opticsByLaser.get(item.id)
    const scaleMassG = mounting.scaleMassGramsByHostId[item.id]
    const cartCargoList = mounting.cartCargoByCartId[item.id]
    const cartCargoMassG = mounting.cartCargoMassGramsByCartId[item.id] ?? 0
    const coupledTempC = mounting.coupledTempCById[item.id]
    const coupledPressureKPa = mounting.coupledPressureKPaById[item.id]
    const tapeLink = mounting.tapeLinks[item.id]
    const slitData = mounting.doubleSlitByScreenId[item.id]
    const screenHits = opticalScene.screenHitsById[item.id]
    const photoIllum = opticalScene.phototubeById[item.id]
    const coupledLux = opticalScene.photoresistorLuxById[item.id]
    const coupledScaleTensionN = mounting.coupledScaleTensionById[item.id]
    const coupledScaleFlatPose = mounting.coupledScaleFlatPoseById[item.id]
    const forceBoardData = mounting.forceBoardById[item.id]

    apparatusOutputs[item.id] = {
      ...(h
        ? {
            tensionN: h.tensionN,
            stretchPx: h.stretchPx,
            stretchM: h.stretchM,
            suspendedMassKg: h.suspendedMassKg
          }
        : {}),
      ...(coupledScaleTensionN !== undefined && !h?.parentConnectionId
        ? {
            tensionN: coupledScaleTensionN,
            ...(coupledScaleFlatPose
              ? {
                  flatOnBoard: true,
                  pullYawWorldRad: coupledScaleFlatPose.pullYawWorldRad
                }
              : {})
          }
        : {}),
      ...(forceBoardData
        ? {
            coupledF1N: forceBoardData.f1N,
            coupledF2N: forceBoardData.f2N,
            coupledAngleDeg: forceBoardData.angleBetweenDeg,
            coupledResultantN: forceBoardData.resultantN,
            scaleALocalXY: forceBoardData.scaleALocalXY,
            scaleBLocalXY: forceBoardData.scaleBLocalXY
          }
        : {}),
      ...(m
        ? {
            mountedOnId: m.hostId,
            mountedOnType: m.hostType,
            mountLabel: m.mountLabel,
            pitchRad: m.pitchRad
          }
        : {}),
      ...(scaleMassG !== undefined ? { measuredMassG: scaleMassG } : {}),
      ...(item.type === 'lab-cart' && cartCargoMassG > 0
        ? {
            loadedMassG: cartCargoMassG,
            loadedWeightCount: cartCargoList?.length ?? 0,
            totalMassKg: Number(item.params.massKg ?? 0.25) + cartCargoMassG / 1000
          }
        : {}),
      ...(coupledTempC !== undefined ? { coupledTempC } : {}),
      ...(coupledPressureKPa !== undefined ? { coupledPressureKPa } : {}),
      ...(coupledLux !== undefined ? { coupledLux } : {}),
      ...(photoIllum
        ? {
            coupledWavelengthNm: photoIllum.wavelengthNm,
            coupledIntensity: photoIllum.intensity,
            beamActive: photoIllum.intensity > 0.1
          }
        : item.type === 'phototube' && opticalScene.hasAnyLightSource
          ? {
              coupledIntensity: 0,
              beamActive: false
            }
          : {}),
      ...(screenHits && screenHits.length > 0 ? { screenHits } : {}),
      ...(slitData
        ? {
            interferenceActive: true,
            interferenceWavelengthNm: slitData.wavelengthNm,
            interferenceFringeMm: slitData.fringeSpacingMm,
            screenDistanceCm: slitData.screenDistanceCm
          }
        : {}),
      ...(tapeLink
        ? {
            tapeLinked: true,
            tapeSpanCm: tapeLink.spanCm,
            tapeTickerId: tapeLink.tickerId,
            tapeCartId: tapeLink.cartId,
            tapeVertical: Boolean(tapeLink.vertical)
          }
        : {}),
      ...(c ? { ...c } : {}),
      ...(o
        ? {
            incidenceDeg: o.lastIncidenceDeg,
            refractionDeg: o.lastRefractionDeg,
            totalInternalReflection: o.totalInternalReflection
          }
        : {})
    }
  }

  return {
    hanging,
    mounting,
    circuit,
    optics,
    apparatusOutputs,
    warnings: [...circuit.warnings]
  }
}

export function checkSceneSimulatable(
  apparatus: ApparatusInstance[],
  connections: Connection[]
): { ok: boolean; reason: string } {
  if (apparatus.length === 0) {
    return {
      ok: false,
      reason: '实验台暂无器材：请从左侧摆放装置，或点击顶部「实验大厅」一键加载预设。'
    }
  }

  const hasMechanicalHang = connections.some((c) => c.type === 'mechanical')
  const hasElectricalWire = connections.some((c) => c.type === 'electrical')
  const hasActiveLaser = apparatus.some(
    (a) => a.type === 'laser-pointer' && Boolean(a.params.beamOn ?? true)
  )
  const hasElevatedBody = apparatus.some((a) => (a.z ?? 0) > 1 && !a.locked)
  const hasDynamicApparatus = apparatus.some((a) =>
    a.type === 'lab-cart' ||
    a.type === 'air-slider' ||
    a.type === 'ticker-timer' ||
    a.type === 'pendulum-bob' ||
    a.type === 'centripetal-demo' ||
    a.type === 'stopwatch' ||
    a.type === 'water-bath-heater' ||
    a.type === 'projectile-chute' ||
    a.type === 'capacitor' ||
    a.type === 'rubber-band-board' ||
    a.type === 'transformer' ||
    a.type === 'phototube' ||
    a.type === 'oil-film-tray' ||
    a.type === 'gas-syringe' ||
    a.type === 'slit-plate'
  )

  if (!hasMechanicalHang && !hasElectricalWire && !hasActiveLaser && !hasElevatedBody && !hasDynamicApparatus) {
    return {
      ok: false,
      reason:
        '当前画布尚未建立可仿真装置：可挂载弹簧与钩码、将小车放到斜面上、连接电路导线，或从「实验大厅」一键加载预设。'
    }
  }

  return { ok: true, reason: '' }
}
