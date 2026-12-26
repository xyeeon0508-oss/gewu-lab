import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  ContactShadows,
  Environment,
  Grid,
  Html,
  Lightformer,
  Line as DreiLine,
  OrbitControls
} from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import {
  AlertTriangle,
  Anchor,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  Cloud,
  Compass,
  Copy,
  Crosshair,
  Eye,
  Hand,
  Layers,
  Link2,
  LocateFixed,
  Play,
  RotateCw,
  Scissors,
  Trash2,
  ZoomIn
} from 'lucide-react'
import {
  getApparatusDimensions,
  PORT_TYPE_COLOR,
  type ApparatusInstance,
  type SceneDocument
} from '@renderer/core/types'
import { apparatusRegistry } from '@renderer/core/registry'
import { useLabStore } from '@renderer/store/useLabStore'
import { getSharedScenePhysics, useScenePhysics } from '@renderer/engines/useScenePhysics'
import {
  DEFAULT_GRAVITY,
  findNearestHangParentAny,
  findNearestHangSnap,
  getApparatusPorts,
  listAvailableHangParents,
  portToWorldPx,
  type AvailableHangParent,
  type SnapCandidate
} from '@renderer/engines/mechanics/hanging'
import {
  collectCompositeGroupIds,
  createEmptyTrackKinematics,
  evalInclinedTrackPoint,
  formatPaperTapeDotsCsv,
  listCompatibleMountHosts,
  parsePaperTapeDotsCsv,
  stepTrackKinematics,
  type CapacitorTransientState,
  type MountedPose,
  type MountHostHighlight,
  type PaperTapeDynState,
  type PhotogateDynState,
  type ProjectileDynState,
  type TrackKinematicsState
} from '@renderer/engines/mechanics'
import {
  getDragBoundsXY,
  getFloorZForApparatus,
  getSurfaceFloorZPx,
  stepGravityFall,
  stepSpringOscillation,
  type FallBodyState,
  type SpringOscState
} from '@renderer/engines/mechanics/dynamics'
import { buildApparatusObstacle, routeElectricalWire3D } from '@renderer/engines/circuit'
import { wavelengthToHex } from '@renderer/engines/optics/spectrum'
import { PLAYABLE_PRESETS } from '@renderer/presets'
import { DRAG_MIME_TYPE } from './ApparatusDock'
import { getGlassPanelClass, getSubcardClass } from './glassTheme'
import { supportsPrecisionView } from './PrecisionInstrumentModal'
import { useFps } from './useFps'
import { createWireFlowTexture, getLabBenchTexture } from '@renderer/apparatus/models/shared/labTextures'

/** True 1:1 cm physical scale: 1 Three.js unit = 10 cm = 100 logical px (10 px = 1 cm) */
export const PX_TO_WORLD = 0.01
const WORLD_TO_PX = 100
const DRAG_THRESHOLD_MOUSE_PX = 5
const DRAG_THRESHOLD_TOUCH_PX = 9

const TABLE_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const VERTICAL_BOARD_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)

export type CameraPresetKey = 'iso' | 'top' | 'front' | 'reset'
export type CameraNavMode = 'orbit' | 'pan'

const CAMERA_PRESETS: Record<
  'iso' | 'top' | 'front',
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  iso: { pos: [3.2, 7.8, 11.4], target: [0, 1.0, 0] },
  top: { pos: [0, 12.2, 0.01], target: [0, 0, 0] },
  front: { pos: [0, 2.5, 9.6], target: [0, 1.8, 0] }
}

const VERTICAL_CAMERA_PRESETS: Record<
  'iso' | 'top' | 'front',
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  front: { pos: [0, 0, 13.8], target: [0, 0, 0] },
  iso: { pos: [3.2, -1.6, 12.4], target: [0, 0, 0] },
  top: { pos: [0, 4.8, 11.4], target: [0, 0, 0] }
}

const CAMERA_DIRECTIONS: Record<'iso' | 'top' | 'front', THREE.Vector3> = {
  iso: new THREE.Vector3(3.2, 6.8, 11.4).normalize(),
  top: new THREE.Vector3(0, 1, 0.001).normalize(),
  front: new THREE.Vector3(0, 0.08, 1).normalize()
}

const VERTICAL_CAMERA_DIRECTIONS: Record<'iso' | 'top' | 'front', THREE.Vector3> = {
  front: new THREE.Vector3(0, 0, 1),
  iso: new THREE.Vector3(3.2, -1.6, 12.4).normalize(),
  top: new THREE.Vector3(0, 4.8, 11.4).normalize()
}

function benchToWorldVec(bx: number, by: number, bz: number, verticalBoard: boolean): THREE.Vector3 {
  return verticalBoard ? new THREE.Vector3(bx, -bz, by) : new THREE.Vector3(bx, by, bz)
}

const ORBIT_MOUSE_BUTTONS = {
  LEFT: THREE.MOUSE.ROTATE,
  MIDDLE: THREE.MOUSE.PAN,
  RIGHT: THREE.MOUSE.PAN
}
const PAN_MOUSE_BUTTONS = {
  LEFT: THREE.MOUSE.PAN,
  MIDDLE: THREE.MOUSE.ROTATE,
  RIGHT: THREE.MOUSE.ROTATE
}
const ORBIT_TOUCHES = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
const PAN_TOUCHES = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }

interface DragGroupOrigin {
  x: number
  y: number
  z: number
  skipZTranslate: boolean
}

interface PendingDrag {
  kind: 'xy' | 'z'
  id: string
  startClientX: number
  startClientY: number
  thresholdPx: number
  activated: boolean
  isHung: boolean
  parentInGroup: boolean
  resolvedX: number
  resolvedY: number
  resolvedZ: number
  planeY: number
  offsetX: number
  offsetZ: number
  worldX: number
  worldZ: number
  startHitY: number
  groupIds: string[]
  groupOrigins: Record<string, DragGroupOrigin>
}

/** Shared live cache of punched paper-tape dots so one-click detach preserves every dot mid-run */
const liveTapeDotsCache = new Map<string, number[]>()

export function togglePaperTapeDetach(tapeId: string): void {
  const state = useLabStore.getState()
  const item = state.apparatus.find((a) => a.id === tapeId)
  if (!item || item.type !== 'paper-tape') return

  const isDetached = Boolean(item.params.detached ?? false)
  state.commitHistorySnapshot()

  if (!isDetached) {
    const liveDots = liveTapeDotsCache.get(tapeId) ?? []
    const existingDots = parsePaperTapeDotsCsv(item.params.recordedDotsCsv)
    const dots = liveDots.length > 0 ? liveDots : existingDots
    state.updateApparatusParam(tapeId, 'recordedDotsCsv', formatPaperTapeDotsCsv(dots), false)
    state.updateApparatusParam(tapeId, 'detached', true, false)

    // Lay detached tape flat in foreground clear area right beside any ruler on bench
    const ruler = state.apparatus.find((a) => a.type === 'lab-ruler')
    const targetX = ruler ? ruler.x : Math.max(-420, Math.min(420, item.x))
    const targetY = ruler ? Math.max(-360, ruler.y - 42) : Math.min(310, item.y + 150)
    state.updateApparatusProps(tapeId, { x: targetX, y: targetY, z: 0, rotation: 0, floating: false })
    if (state.simStatus === 'running') {
      state.setSimStatus('paused')
    }
    state.showToast(
      dots.length > 0
        ? `已取出纸带（完整保留 ${dots.length} 个点迹），可对照刻度尺测量计数点间距`
        : '已取出纸带到桌面空位，可对照刻度尺放置',
      'success'
    )
  } else {
    liveTapeDotsCache.delete(tapeId)
    state.updateApparatusParam(tapeId, 'detached', false, false)
    state.updateApparatusParam(tapeId, 'recordedDotsCsv', '', false)
    const ticker = state.apparatus.find((a) => a.type === 'ticker-timer')
    if (ticker) {
      state.updateApparatusProps(tapeId, {
        x: ticker.x + 80,
        y: ticker.y,
        z: ticker.z ?? 0,
        rotation: ticker.rotation,
        floating: false
      })
    }
    state.showToast('已重新穿入打点计时器，点击「重置 / 运行」即可重新打点', 'info')
  }
}

const FEATURED_WELCOME_IDS = new Set([
  'exp-01-velocity',
  'exp-02-hooke-law',
  'exp-09-resistivity',
  'exp-14-refraction'
])

interface Workbench3DProps {
  onOpenHall: () => void
  onLoadPreset: (doc: SceneDocument, title: string) => void
  onOpenPrecision?: (id: string) => void
}

export const Workbench3D: React.FC<Workbench3DProps> = ({
  onOpenHall,
  onLoadPreset,
  onOpenPrecision
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const projectorRef = useRef<
    ((clientX: number, clientY: number) => { x: number; y: number } | null) | null
  >(null)

  const [cameraGoal, setCameraGoal] = useState<{ key: CameraPresetKey; seq: number }>({
    key: 'iso',
    seq: 0
  })
  const [navMode, setNavMode] = useState<CameraNavMode>('orbit')
  const [wiringFrom, setWiringFrom] = useState<{ apparatusId: string; portId: string } | null>(null)
  const [showHeightGizmo, setShowHeightGizmo] = useState(false)

  const fps = useFps()
  const apparatus = useLabStore((s) => s.apparatus)
  const connections = useLabStore((s) => s.connections)
  const selectedId = useLabStore((s) => s.selectedId)
  const settings = useLabStore((s) => s.settings)
  const simStatus = useLabStore((s) => s.simStatus)
  const groupMoveMode = useLabStore((s) => s.groupMoveMode)

  // Keep blue Z-elevation arrow hidden by default; auto-hide when switching selection, toggling vertical board, or running sim
  useEffect(() => {
    setShowHeightGizmo(false)
  }, [selectedId, settings.verticalBoard, simStatus])

  const addApparatus = useLabStore((s) => s.addApparatus)
  const rotateApparatus = useLabStore((s) => s.rotateApparatus)
  const setApparatusZ = useLabStore((s) => s.setApparatusZ)
  const toggleApparatusFloating = useLabStore((s) => s.toggleApparatusFloating)
  const toggleGroupMoveMode = useLabStore((s) => s.toggleGroupMoveMode)
  const updateApparatusProps = useLabStore((s) => s.updateApparatusProps)
  const duplicateApparatus = useLabStore((s) => s.duplicateApparatus)
  const removeApparatus = useLabStore((s) => s.removeApparatus)
  const selectApparatus = useLabStore((s) => s.selectApparatus)
  const selectConnection = useLabStore((s) => s.selectConnection)
  const connectPorts = useLabStore((s) => s.connectPorts)
  const requestFocusApparatus = useLabStore((s) => s.requestFocusApparatus)
  const requestInspectFront = useLabStore((s) => s.requestInspectFront)
  const showToast = useLabStore((s) => s.showToast)

  const physics = useScenePhysics()

  const selectedItem = useMemo(
    () => apparatus.find((a) => a.id === selectedId) ?? null,
    [apparatus, selectedId]
  )
  const selectedDef = selectedItem ? apparatusRegistry.get(selectedItem.type) : undefined
  const selectedResolved = selectedItem ? physics.hanging.byId[selectedItem.id] : undefined
  const selectedNearestHook = useMemo(() => {
    if (!selectedItem || selectedResolved?.parentConnectionId) return null
    return findNearestHangParentAny(selectedItem, apparatus, connections, physics.hanging)
  }, [selectedItem, selectedResolved?.parentConnectionId, apparatus, connections, physics.hanging])
  const selectedFullGroupIds = useMemo(() => {
    if (!selectedItem) return []
    return collectCompositeGroupIds(
      selectedItem.id,
      apparatus,
      connections,
      physics.mounting,
      physics.hanging,
      'full-assembly'
    )
  }, [selectedItem, apparatus, connections, physics.mounting, physics.hanging])

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    const type = e.dataTransfer.getData(DRAG_MIME_TYPE) || e.dataTransfer.getData('text/plain')
    if (!type || !apparatusRegistry.has(type)) return

    const worldPt = projectorRef.current?.(e.clientX, e.clientY)
    const placed = addApparatus(type, worldPt?.x ?? 0, worldPt?.y ?? 0, 0)
    if (!placed) return

    const state = useLabStore.getState()
    const nextPhysics = getSharedScenePhysics(state.apparatus, state.connections)
    const snap = findNearestHangSnap(
      placed,
      { x: placed.x, y: placed.y, z: placed.z },
      state.apparatus,
      state.connections,
      nextPhysics.hanging,
      95
    )
    if (snap) {
      connectPorts(
        snap.parentApparatusId,
        snap.parentPortId,
        placed.id,
        snap.childPortId,
        'mechanical',
        undefined,
        false
      )
      showToast('已自动磁吸悬挂至挂钩', 'success')
    }
  }

  const triggerPreset = (key: CameraPresetKey) => {
    setCameraGoal((prev) => ({ key, seq: prev.seq + 1 }))
  }

  const hudEntries = useMemo(() => {
    if (!settings.projectionMode) return []
    const targets: ApparatusInstance[] = selectedId
      ? apparatus.filter((item) => item.id === selectedId)
      : apparatus.slice(0, 4)

    return targets
      .map((item) => {
        const def = apparatusRegistry.get(item.type)
        if (!def?.getReadout) return null
        return {
          id: item.id,
          name: item.label || def.name,
          readouts: def.getReadout(item, physics.apparatusOutputs[item.id])
        }
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry && entry.readouts.length > 0))
  }, [settings.projectionMode, selectedId, apparatus, physics])

  const dark = settings.darkRoom
  const verticalBoard = Boolean(settings.verticalBoard)
  const glassClass = getGlassPanelClass(settings.glassStyle, dark)
  const subcardClass = getSubcardClass(dark)

  return (
    <div
      ref={wrapperRef}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 w-full h-full overflow-hidden gw-touch-canvas ${
        navMode === 'pan' ? 'cursor-grab' : ''
      } ${dark ? 'gw-ambient-darkroom' : 'gw-ambient-bg'}`}
    >
      <Canvas
        shadows={!settings.performanceMode}
        dpr={settings.performanceMode ? 1 : [1, 2]}
        camera={{
          position: verticalBoard ? VERTICAL_CAMERA_PRESETS.front.pos : CAMERA_PRESETS.iso.pos,
          fov: 38,
          near: 0.08,
          far: 140
        }}
        onPointerMissed={() => {
          selectApparatus(null)
          selectConnection(null)
          setWiringFrom(null)
        }}
        gl={{
          antialias: !settings.performanceMode,
          alpha: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: dark ? 1.02 : 1.12
        }}
      >
        <LabScene3D
          cameraGoal={cameraGoal}
          navMode={navMode}
          wiringFrom={wiringFrom}
          setWiringFrom={setWiringFrom}
          showHeightGizmo={showHeightGizmo}
          physics={physics}
          wrapperRef={wrapperRef}
          projectorRef={projectorRef}
        />
      </Canvas>

      {/* Live Circuit Warnings */}
      {physics.warnings.length > 0 && (
        <div className="fixed top-[76px] left-1/2 -translate-x-1/2 z-30 max-w-lg pointer-events-none">
          <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-red-600/90 text-white text-xs font-medium shadow-xl backdrop-blur-md border border-red-300/40">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{physics.warnings[0]}</span>
          </div>
        </div>
      )}

      {/* Wiring Mode Hint */}
      {wiringFrom && (
        <div className="fixed top-[76px] left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="px-4 py-1.5 rounded-2xl bg-[#3056d3]/92 text-white text-xs font-medium shadow-lg backdrop-blur-md">
            连线中：移动鼠标并点击目标电学接线柱完成连接（点空白处或按 Esc 取消）
          </div>
        </div>
      )}

      {/* First-Screen Experiment Quick Entry Card */}
      {apparatus.length === 0 && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-10 px-6">
          <div
            className={`pointer-events-auto max-w-2xl w-full rounded-[22px] p-6 ${glassClass} ${
              dark ? 'text-slate-100' : 'text-[#1c2333]'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight">格物云实验 · 3D 物理沙盒</h2>
                <p className={`text-[13px] mt-1 ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                  一键加载课标实验场景，或从左侧拖放真实比例器材搭建（支持重力落地、阻尼弹簧振动与斯涅尔折射）
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenHall}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3056d3] hover:bg-[#2546b8] text-white text-xs font-semibold shadow-md shrink-0 transition-all"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>21 个必做实验大厅</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
              {PLAYABLE_PRESETS.filter((p) => FEATURED_WELCOME_IDS.has(p.id)).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onLoadPreset(preset.document, preset.title)}
                  className={`text-left rounded-2xl p-3.5 transition-all hover:-translate-y-0.5 group ${subcardClass} ${
                    dark ? 'hover:bg-white/14' : 'hover:bg-white/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#3056d3]/12 text-[#3056d3]">
                      {preset.module} · {preset.discipline}
                    </span>
                    <Play className="w-3.5 h-3.5 text-[#3056d3] opacity-70 group-hover:opacity-100" />
                  </div>
                  <div className="text-[13.5px] font-semibold mt-2 leading-snug">{preset.title}</div>
                  <p
                    className={`text-xs mt-1.5 line-clamp-2 leading-relaxed ${
                      dark ? 'text-slate-300/85' : 'text-slate-600'
                    }`}
                  >
                    {preset.summary}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Classroom Projection High-Contrast Readout HUD */}
      {settings.projectionMode && hudEntries.length > 0 && (
        <div className="fixed top-20 right-[304px] z-20 flex flex-col gap-2.5 max-w-sm pointer-events-none">
          {hudEntries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-2xl bg-slate-950/88 text-white border border-white/25 shadow-2xl px-4 py-3 backdrop-blur-md"
            >
              <div className="text-sm font-semibold text-sky-300 tracking-wide mb-1.5">
                {entry.name} · 实时读数
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                {entry.readouts.map((r) => (
                  <div key={r.label} className="flex items-baseline gap-1.5">
                    <span className="text-xs text-slate-300">{r.label}</span>
                    <span className="text-2xl font-mono font-bold text-cyan-300">{r.value}</span>
                    {r.unit && <span className="text-sm font-mono text-slate-300">{r.unit}</span>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tablet / Seewo Whiteboard Floating Touch Action Bar for Selected Apparatus */}
      {selectedItem && (
        <div
          className={`fixed bottom-[64px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-2xl px-2.5 py-1.5 text-xs shadow-xl max-w-[94vw] overflow-x-auto ${glassClass} ${
            dark ? 'text-slate-100' : 'text-slate-800'
          }`}
        >
          <span className="font-semibold px-2 whitespace-nowrap text-[12.5px]">
            {selectedItem.label || selectedDef?.name}
          </span>

          <div className={`h-5 w-px shrink-0 ${dark ? 'bg-white/20' : 'bg-slate-400/35'}`} />

          <button
            type="button"
            onClick={() => requestFocusApparatus(selectedItem.id)}
            className={`min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-medium whitespace-nowrap transition-colors ${
              dark ? 'hover:bg-white/15 active:bg-white/25 text-sky-300' : 'hover:bg-white/75 active:bg-white text-[#3056d3]'
            }`}
            title="将此器材设为画面中心 (C / 双击器材)"
          >
            <Crosshair className="w-4 h-4" />
            <span>聚焦</span>
          </button>

          <button
            type="button"
            onClick={() => requestInspectFront(selectedItem.id)}
            className="min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-semibold whitespace-nowrap bg-sky-500 text-white hover:bg-sky-600 shadow-sm transition-colors"
            title="镜头平滑正对仪器读数面并放大特写（无俯视歪斜，可直接读数与操作）"
          >
            <Eye className="w-4 h-4" />
            <span>正对特写</span>
          </button>

          {selectedFullGroupIds.length > 1 && (
            <button
              type="button"
              onClick={() => {
                const next = toggleGroupMoveMode()
                showToast(
                  next
                    ? `已开启整体组合移动（拖动将同步平移 ${selectedFullGroupIds.length} 件联动器材）`
                    : '已切回智能组合移动（拖底座整体走，拖子件单独微调）',
                  'info'
                )
              }}
              className={`min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-medium whitespace-nowrap transition-colors ${
                groupMoveMode
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : dark
                    ? 'hover:bg-white/15 active:bg-white/25 text-emerald-300'
                    : 'hover:bg-white/75 active:bg-white text-emerald-700'
              }`}
              title="切换整体组合移动 (G / 按住 Alt 拖动也可临时整体平移)"
            >
              <Link2 className="w-4 h-4" />
              <span>
                {groupMoveMode
                  ? `组合中 (${selectedFullGroupIds.length}件)`
                  : `组合移动 (${selectedFullGroupIds.length}件)`}
              </span>
            </button>
          )}

          {onOpenPrecision && supportsPrecisionView(selectedItem.type) && (
            <button
              type="button"
              onClick={() => onOpenPrecision(selectedItem.id)}
              className="min-h-[38px] px-3 rounded-xl flex items-center gap-1 font-semibold whitespace-nowrap bg-[#3056d3] text-white hover:bg-[#2546b8] shadow-sm transition-colors"
              title="打开高精度矢量放大测量与微调面板"
            >
              <ZoomIn className="w-4 h-4" />
              <span>放大测量</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => rotateApparatus(selectedItem.id, 45)}
            className={`min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-medium whitespace-nowrap transition-colors ${
              dark ? 'hover:bg-white/15 active:bg-white/25' : 'hover:bg-white/75 active:bg-white'
            }`}
            title="旋转 45°"
          >
            <RotateCw className="w-4 h-4 text-[#3056d3]" />
            <span>旋转</span>
          </button>

          {!verticalBoard && !selectedItem.locked && !selectedResolved?.parentConnectionId && (
            <>
              <button
                type="button"
                onClick={() => setShowHeightGizmo((v) => !v)}
                className={`min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-medium whitespace-nowrap transition-colors ${
                  showHeightGizmo
                    ? 'bg-[#3056d3] text-white shadow-sm font-semibold'
                    : dark
                      ? 'hover:bg-white/15 active:bg-white/25'
                      : 'hover:bg-white/75 active:bg-white'
                }`}
                title="显示或隐藏仪器上方 3D 蓝色升降箭头（默认隐藏，也可按住 Shift 键临时呼出）"
              >
                <ArrowUpDown className="w-4 h-4 text-sky-400" />
                <span>{showHeightGizmo ? '隐藏箭头' : '调高度'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextZ = Math.min(560, Math.round((selectedItem.z ?? 0) + 50))
                  updateApparatusProps(selectedItem.id, { z: nextZ, floating: true })
                }}
                className={`min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-medium whitespace-nowrap transition-colors ${
                  dark ? 'hover:bg-white/15 active:bg-white/25' : 'hover:bg-white/75 active:bg-white'
                }`}
                title="升高 5 cm 并保持悬停"
              >
                <ArrowUp className="w-4 h-4 text-sky-500" />
                <span>升高</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const floorZ = getFloorZForApparatus(selectedItem.type, selectedItem.x, selectedItem.y)
                  const nextZ = Math.max(floorZ, Math.round((selectedItem.z ?? 0) - 50))
                  setApparatusZ(selectedItem.id, nextZ, false, true)
                }}
                className={`min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-medium whitespace-nowrap transition-colors ${
                  dark ? 'hover:bg-white/15 active:bg-white/25' : 'hover:bg-white/75 active:bg-white'
                }`}
                title="降低 5 cm（悬垂钩码可降至桌面以下，常规仪器稳妥停在台面）"
              >
                <ArrowDown className="w-4 h-4 text-sky-500" />
                <span>降低</span>
              </button>
              {(selectedItem.z ?? 0) < -5 && (
                <button
                  type="button"
                  onClick={() => {
                    const b = getDragBoundsXY(selectedItem.type)
                    const safeX = THREE.MathUtils.clamp(selectedItem.x, Math.max(-740, b.minX), Math.min(740, b.maxX))
                    const safeY = THREE.MathUtils.clamp(selectedItem.y, Math.max(-420, b.minY), Math.min(420, b.maxY))
                    updateApparatusProps(selectedItem.id, { x: safeX, y: safeY, z: 0, floating: false })
                    showToast('已一键放回实验桌面', 'success')
                  }}
                  className="min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-semibold whitespace-nowrap bg-emerald-500 text-white hover:bg-emerald-600 shadow-sm transition-colors"
                  title="将位于桌面下方的器材一键放回桌面"
                >
                  <ArrowUp className="w-4 h-4" />
                  <span>放回桌面</span>
                </button>
              )}
            </>
          )}

          {!verticalBoard && (
            <button
              type="button"
              onClick={() => {
                toggleApparatusFloating(selectedItem.id)
                showToast(selectedItem.floating ? '已关闭空中悬停' : '已开启空中悬停', 'info')
              }}
              className={`min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-medium whitespace-nowrap transition-colors ${
                selectedItem.floating
                  ? 'bg-cyan-500 text-white shadow-sm'
                  : dark
                    ? 'hover:bg-white/15 active:bg-white/25'
                    : 'hover:bg-white/75 active:bg-white'
              }`}
              title="切换空中悬停 (F)"
            >
              <Cloud className="w-4 h-4" />
              <span>{selectedItem.floating ? '悬停中' : '悬停'}</span>
            </button>
          )}

          {selectedItem.type === 'paper-tape' && (
            <button
              type="button"
              onClick={() => togglePaperTapeDetach(selectedItem.id)}
              className={`min-h-[38px] px-3 rounded-xl flex items-center gap-1 font-semibold whitespace-nowrap shadow-sm transition-colors ${
                selectedItem.params.detached
                  ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                  : 'bg-amber-500 text-white hover:bg-amber-600'
              }`}
              title={
                selectedItem.params.detached
                  ? '将纸带重新穿回打点计时器'
                  : '完整保留已打点迹并取出至桌面刻度尺旁测量'
              }
            >
              <Scissors className="w-4 h-4" />
              <span>{selectedItem.params.detached ? '重新穿入' : '取出纸带'}</span>
            </button>
          )}

          {selectedNearestHook && (
            <button
              type="button"
              onClick={() => {
                connectPorts(
                  selectedNearestHook.parentApparatusId,
                  selectedNearestHook.parentPortId,
                  selectedItem.id,
                  selectedNearestHook.childPortId,
                  'mechanical',
                  undefined,
                  true
                )
                showToast(`已挂到 ${selectedNearestHook.parentName}`, 'success')
              }}
              className="min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-medium whitespace-nowrap bg-amber-500 text-white hover:bg-amber-600 shadow-sm transition-colors"
              title={`挂到 ${selectedNearestHook.parentName}`}
            >
              <Anchor className="w-4 h-4" />
              <span>挂上挂钩</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => duplicateApparatus(selectedItem.id)}
            className={`min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-medium whitespace-nowrap transition-colors ${
              dark ? 'hover:bg-white/15 active:bg-white/25' : 'hover:bg-white/75 active:bg-white'
            }`}
            title="复制器材"
          >
            <Copy className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => removeApparatus(selectedItem.id)}
            className="min-h-[38px] px-2.5 rounded-xl flex items-center gap-1 font-medium whitespace-nowrap text-red-500 hover:bg-red-500/15 active:bg-red-500/25 transition-colors"
            title="删除器材"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bottom Floating Liquid Glass Camera & FPS Pill */}
      <div
        className={`fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-2xl px-2.5 py-1.5 text-xs ${glassClass} ${
          dark ? 'text-slate-100' : 'text-slate-700'
        }`}
      >
        {verticalBoard ? (
          <>
            <CameraBtn
              active={cameraGoal.key === 'front' || cameraGoal.key === 'reset'}
              darkRoom={dark}
              onClick={() => triggerPreset('front')}
              icon={<Eye className="w-3.5 h-3.5" />}
              label="正视板面"
              title="垂直正对磁性板面，零视差操作"
            />
            <CameraBtn
              active={cameraGoal.key === 'iso'}
              darkRoom={dark}
              onClick={() => triggerPreset('iso')}
              icon={<Compass className="w-3.5 h-3.5" />}
              label="微倾立体"
              title="微微侧倾查看仪器 3D 厚度与投影"
            />
            <CameraBtn
              active={cameraGoal.key === 'top'}
              darkRoom={dark}
              onClick={() => triggerPreset('top')}
              icon={<Layers className="w-3.5 h-3.5" />}
              label="俯仰侧看"
              title="从斜上方俯瞰竖直板面立体层次"
            />
          </>
        ) : (
          <>
            <CameraBtn
              active={cameraGoal.key === 'iso' || cameraGoal.key === 'reset'}
              darkRoom={dark}
              onClick={() => triggerPreset('iso')}
              icon={<Compass className="w-3.5 h-3.5" />}
              label="立体"
            />
            <CameraBtn
              active={cameraGoal.key === 'top'}
              darkRoom={dark}
              onClick={() => triggerPreset('top')}
              icon={<Layers className="w-3.5 h-3.5" />}
              label="俯视"
            />
            <CameraBtn
              active={cameraGoal.key === 'front'}
              darkRoom={dark}
              onClick={() => triggerPreset('front')}
              icon={<Eye className="w-3.5 h-3.5" />}
              label="平视"
            />
          </>
        )}

        <div className={`h-4 w-px mx-0.5 ${dark ? 'bg-white/20' : 'bg-slate-400/35'}`} />

        <CameraBtn
          active={navMode === 'pan'}
          darkRoom={dark}
          onClick={() => setNavMode((m) => (m === 'pan' ? 'orbit' : 'pan'))}
          icon={<Hand className="w-3.5 h-3.5" />}
          label={navMode === 'pan' ? '平移中' : '平移'}
          title="切换左键/单指为自由平移模式（平时也可直接按住鼠标右键或中键平移视角）"
        />

        <CameraBtn
          active={groupMoveMode}
          darkRoom={dark}
          onClick={() => {
            const next = toggleGroupMoveMode()
            showToast(
              next
                ? '已开启整体组合移动（拖动任一联动/接线器材可整体平移）'
                : '已切回智能组合移动（拖轨道/铁架台等底座自动带走子件，拖子件可单独微调）',
              'info'
            )
          }}
          icon={<Link2 className="w-3.5 h-3.5" />}
          label={groupMoveMode ? '组合中' : '组合移动'}
          title="开启后拖动任一已组装/接线器材将整体平移（快捷键 G，或按住 Alt 拖动；关闭时拖底座也会自动带走子件）"
        />

        {selectedItem && (
          <CameraBtn
            active={false}
            darkRoom={dark}
            onClick={() => requestFocusApparatus(selectedItem.id)}
            icon={<Crosshair className="w-3.5 h-3.5 text-[#3056d3]" />}
            label="聚焦"
            title="将选中器材设为画面中心 (C / 双击器材)"
          />
        )}

        <CameraBtn
          active={false}
          darkRoom={dark}
          onClick={() => triggerPreset('reset')}
          icon={<LocateFixed className="w-3.5 h-3.5" />}
          label="复位"
          title="回到完整实验台默认视角 (Home / 0)"
        />

        <div className={`h-4 w-px mx-0.5 ${dark ? 'bg-white/20' : 'bg-slate-400/35'}`} />

        <span
          className="hidden lg:inline-flex items-center gap-1 text-[11px] opacity-80 px-1 whitespace-nowrap"
          title="左键旋转、右键或中键自由平移；双击任意仪器或板面角落即可设为画面与旋转中心"
        >
          <span>
            {verticalBoard
              ? '竖直无重力磁性台 · 拖仪器贴板平移'
              : navMode === 'pan'
                ? '左键平移 · 右键旋转'
                : '右键平移 · 双击居中'}
          </span>
        </span>

        <span className="text-xs opacity-80 px-1 font-medium whitespace-nowrap">器材 {apparatus.length}</span>

        <span
          className={`text-[11px] font-mono px-1.5 py-0.5 rounded-lg whitespace-nowrap ${
            fps >= 45
              ? dark
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-emerald-500/12 text-emerald-700'
              : 'bg-amber-500/20 text-amber-600'
          }`}
        >
          {fps} FPS
        </span>
      </div>
    </div>
  )
}

interface LabScene3DProps {
  cameraGoal: { key: CameraPresetKey; seq: number }
  navMode: CameraNavMode
  wiringFrom: { apparatusId: string; portId: string } | null
  setWiringFrom: (w: { apparatusId: string; portId: string } | null) => void
  showHeightGizmo: boolean
  physics: ReturnType<typeof useScenePhysics>
  wrapperRef: React.RefObject<HTMLDivElement | null>
  projectorRef: React.MutableRefObject<
    ((clientX: number, clientY: number) => { x: number; y: number } | null) | null
  >
}

const LabScene3D: React.FC<LabScene3DProps> = ({
  cameraGoal,
  navMode,
  wiringFrom,
  setWiringFrom,
  showHeightGizmo,
  physics,
  wrapperRef,
  projectorRef
}) => {
  const { camera, gl } = useThree()
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const targetInitializedRef = useRef(false)
  const animRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null)
  const [focusPulse, setFocusPulse] = useState<{ pos: [number, number, number]; startedAt: number } | null>(
    null
  )

  // Drag state stored in ref for zero-lag window-level pointer tracking with touch-adaptive activation threshold
  const pendingDragRef = useRef<PendingDrag | null>(null)
  const [orbitLocked, setOrbitLocked] = useState(false)
  const [partDragging, setPartDragging] = useState(false)
  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [activeDragGroupIds, setActiveDragGroupIds] = useState<string[]>([])
  const [activeDragKind, setActiveDragKind] = useState<'xy' | 'z' | null>(null)
  const [activeSnap, setActiveSnap] = useState<SnapCandidate | null>(null)
  const activeSnapRef = useRef<SnapCandidate | null>(null)

  const [hoveredPortKey, setHoveredPortKey] = useState<string | null>(null)
  const [wireCursor3D, setWireCursor3D] = useState<[number, number, number] | null>(null)
  const [shiftHeld, setShiftHeld] = useState(false)

  // Real-time dynamics refs: damped spring harmonic oscillation + gravity free-fall to bench
  const springDynRef = useRef<Map<string, SpringOscState>>(new Map())
  const fallingRef = useRef<Map<string, FallBodyState>>(new Map())
  const [dynStretchOverrides, setDynStretchOverrides] = useState<Record<string, number>>({})
  const trackKinRef = useRef<TrackKinematicsState>(createEmptyTrackKinematics())
  const [trackDynSnap, setTrackDynSnap] = useState<{
    riders: Record<string, MountedPose>
    wheelAngles: Record<string, number>
    speedsMs: Record<string, number>
    accelsMs2: Record<string, number>
    gates: Record<string, PhotogateDynState>
    tapes: Record<string, PaperTapeDynState>
    projectiles: Record<string, ProjectileDynState>
    capacitors: Record<string, CapacitorTransientState>
    pulleyAngles: Record<string, number>
    inducedMicroA: Record<string, number>
  }>({
    riders: {},
    wheelAngles: {},
    speedsMs: {},
    accelsMs2: {},
    gates: {},
    tapes: {},
    projectiles: {},
    capacitors: {},
    pulleyAngles: {},
    inducedMicroA: {}
  })
  const lastDynEpochRef = useRef(0)

  const apparatus = useLabStore((s) => s.apparatus)
  const connections = useLabStore((s) => s.connections)
  const selectedId = useLabStore((s) => s.selectedId)
  const selectedConnectionId = useLabStore((s) => s.selectedConnectionId)
  const settings = useLabStore((s) => s.settings)
  const simStatus = useLabStore((s) => s.simStatus)
  const prevSimStatusRef = useRef(simStatus)
  const simSpeed = useLabStore((s) => s.simSpeed)
  const dynamicsEpoch = useLabStore((s) => s.dynamicsEpoch)
  const cameraCommand = useLabStore((s) => s.cameraCommand)

  const selectApparatus = useLabStore((s) => s.selectApparatus)
  const selectConnection = useLabStore((s) => s.selectConnection)
  const moveApparatus = useLabStore((s) => s.moveApparatus)
  const moveApparatusGroup = useLabStore((s) => s.moveApparatusGroup)
  const groupMoveMode = useLabStore((s) => s.groupMoveMode)
  const setApparatusZ = useLabStore((s) => s.setApparatusZ)
  const updateApparatusParam = useLabStore((s) => s.updateApparatusParam)
  const commitHistorySnapshot = useLabStore((s) => s.commitHistorySnapshot)
  const connectPorts = useLabStore((s) => s.connectPorts)
  const detachHangAtPosition = useLabStore((s) => s.detachHangAtPosition)
  const showToast = useLabStore((s) => s.showToast)

  useEffect(() => {
    activeSnapRef.current = activeSnap
  }, [activeSnap])

  // Escape cancels active wiring
  useEffect(() => {
    if (!wiringFrom) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWiringFrom(null)
        setWireCursor3D(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [wiringFrom, setWiringFrom])

  // Excite damped spring oscillation & reset track kinematics cleanly when Reset fires
  useEffect(() => {
    const epochChanged = dynamicsEpoch !== lastDynEpochRef.current
    if (epochChanged) {
      lastDynEpochRef.current = dynamicsEpoch
      liveTapeDotsCache.clear()
      fallingRef.current.clear()
      trackKinRef.current = createEmptyTrackKinematics()
      setTrackDynSnap({
        riders: {},
        wheelAngles: {},
        speedsMs: {},
        accelsMs2: {},
        gates: {},
        tapes: {},
        projectiles: {},
        capacitors: {},
        pulleyAngles: {},
        inducedMicroA: {}
      })
    } else if (prevSimStatusRef.current === 'running' && simStatus !== 'running') {
      // Persist live punched dots when user pauses so InspectorPanel immediately displays textbook intervals & a
      for (const [tapeId, dots] of liveTapeDotsCache.entries()) {
        if (dots.length > 0) {
          updateApparatusParam(tapeId, 'recordedDotsCsv', formatPaperTapeDotsCsv(dots), false)
        }
      }
    }
    prevSimStatusRef.current = simStatus
    if (simStatus === 'running' || epochChanged) {
      for (const item of apparatus) {
        if (item.type !== 'coil-spring') continue
        const target = physics.hanging.byId[item.id]?.stretchPx ?? 0
        if (target > 2) {
          springDynRef.current.set(item.id, {
            stretchPx: target * 0.45,
            velocityPx: 0
          })
        }
      }
    }
  }, [simStatus, dynamicsEpoch, apparatus, physics.hanging])

  // Compute all available parent hooks & compatible 3D mounting surfaces once drag threshold is crossed!
  const availableHangParents: AvailableHangParent[] = useMemo(() => {
    if (!activeDragId) return []
    const draggedItem = apparatus.find((a) => a.id === activeDragId)
    if (!draggedItem) return []
    return listAvailableHangParents(draggedItem, apparatus, connections, physics.hanging)
  }, [activeDragId, apparatus, connections, physics.hanging])

  const availableMountHosts: MountHostHighlight[] = useMemo(() => {
    if (!activeDragId) return []
    const draggedItem = apparatus.find((a) => a.id === activeDragId)
    if (!draggedItem) return []
    return listCompatibleMountHosts(draggedItem.type, apparatus, physics.mounting.byId)
  }, [activeDragId, apparatus, physics.mounting.byId])

  // Compute true world ray from client (x, y) using active Three.js camera
  const rayFromClient = useCallback(
    (clientX: number, clientY: number): THREE.Ray | null => {
      const rect = gl.domElement.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return null
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      )
      const rc = new THREE.Raycaster()
      rc.setFromCamera(ndc, camera)
      return rc.ray
    },
    [camera, gl]
  )

  const makeCameraFacingVerticalPlane = useCallback(
    (wx: number, wz: number) => {
      const camDir = new THREE.Vector3()
      camera.getWorldDirection(camDir)
      camDir.y = 0
      if (camDir.lengthSq() < 1e-4) camDir.set(0, 0, -1)
      camDir.normalize()
      return new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, new THREE.Vector3(wx, 0, wz))
    },
    [camera]
  )

  // Expose drop projector for ApparatusDock HTML5 drag-and-drop (supports both horizontal desk & vertical board)
  useEffect(() => {
    projectorRef.current = (clientX: number, clientY: number) => {
      const ray = rayFromClient(clientX, clientY)
      if (!ray) return null
      const vb = Boolean(useLabStore.getState().settings.verticalBoard)
      const hit = new THREE.Vector3()
      if (!ray.intersectPlane(vb ? VERTICAL_BOARD_PLANE : TABLE_PLANE, hit)) return null
      return {
        x: THREE.MathUtils.clamp(hit.x * WORLD_TO_PX, -750, 750),
        y: THREE.MathUtils.clamp((vb ? -hit.y : hit.z) * WORLD_TO_PX, -430, 430)
      }
    }
    return () => {
      projectorRef.current = null
    }
  }, [rayFromClient, projectorRef])

  const verticalBoard = Boolean(settings.verticalBoard)
  const prevVerticalBoardRef = useRef(verticalBoard)

  // Temporarily reveal the 3D Z-elevation arrow while holding Shift on a selected apparatus
  useEffect(() => {
    if (!selectedId || verticalBoard) {
      setShiftHeld(false)
      return
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftHeld(true)
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftHeld(false)
    }
    const onBlur = () => setShiftHeld(false)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [selectedId, verticalBoard])

  // Set OrbitControls initial target ONCE on mount (never via reactive JSX prop, which resets target on every re-render!)
  useEffect(() => {
    if (controlsRef.current && !targetInitializedRef.current) {
      targetInitializedRef.current = true
      const initPreset = verticalBoard ? VERTICAL_CAMERA_PRESETS.front : CAMERA_PRESETS.iso
      camera.position.set(...initPreset.pos)
      controlsRef.current.target.set(...initPreset.target)
      controlsRef.current.update()
    }
  }, [camera, verticalBoard])

  // Smoothly swing camera whenever switching between 3D Horizontal Desk and 3D Vertical Magnetic Board!
  useEffect(() => {
    if (prevVerticalBoardRef.current === verticalBoard) return
    prevVerticalBoardRef.current = verticalBoard
    fallingRef.current.clear()
    const nextPreset = verticalBoard ? VERTICAL_CAMERA_PRESETS.front : CAMERA_PRESETS.iso
    animRef.current = {
      pos: new THREE.Vector3(...nextPreset.pos),
      target: new THREE.Vector3(...nextPreset.target)
    }
  }, [verticalBoard])

  // Smoothly pan camera & orbit center to any 3D point on the bench while preserving current viewing angle & zoom
  const focusWorldPoint = useCallback(
    (wx: number, wy: number, wz: number) => {
      const controls = controlsRef.current
      if (!controls) return
      const nextTarget = new THREE.Vector3(
        THREE.MathUtils.clamp(wx, -13.0, 13.0),
        THREE.MathUtils.clamp(wy, -5.0, 5.8),
        THREE.MathUtils.clamp(wz, -8.5, 8.5)
      )
      const offset = camera.position.clone().sub(controls.target)
      if (offset.lengthSq() < 0.01) {
        offset.copy(CAMERA_DIRECTIONS.iso).multiplyScalar(6.5)
      }
      animRef.current = {
        pos: nextTarget.clone().add(offset),
        target: nextTarget
      }
      setFocusPulse({ pos: [nextTarget.x, nextTarget.y, nextTarget.z], startedAt: performance.now() })
    },
    [camera]
  )

  // Smoothly focus camera orbit center onto any apparatus with size-aware framing distance
  const focusApparatusById = useCallback(
    (id: string) => {
      const controls = controlsRef.current
      if (!controls) return
      const state = useLabStore.getState()
      const item = state.apparatus.find((a) => a.id === id)
      if (!item) return
      const def = apparatusRegistry.get(item.type)
      const h = physics.hanging.byId[item.id]
      const simOut = physics.apparatusOutputs[item.id]
      const dims = getApparatusDimensions(def, item, simOut)
      const rx = h ? h.x : item.x
      const ry = h ? h.y : item.y
      const rz = h ? h.z : item.z ?? 0
      const vb = Boolean(state.settings.verticalBoard)
      const midZ = rz + Math.min(dims.heightZ, 260) * 0.45
      const nextTarget = benchToWorldVec(
        rx * PX_TO_WORLD,
        Math.max(0.22, midZ * PX_TO_WORLD),
        ry * PX_TO_WORLD,
        vb
      )

      const maxSpan = Math.max(dims.width, dims.height, Math.min(dims.heightZ, 260)) * PX_TO_WORLD
      const idealDist = THREE.MathUtils.clamp(maxSpan * 2.25 + 1.4, 2.0, 10.5)
      const curOffset = camera.position.clone().sub(controls.target)
      const curDist = curOffset.length()
      const dir =
        curDist > 0.05
          ? curOffset.normalize()
          : (vb ? VERTICAL_CAMERA_DIRECTIONS.front : CAMERA_DIRECTIONS.iso).clone()
      const targetDist = THREE.MathUtils.clamp(curDist, idealDist * 0.6, idealDist * 1.15)
      const nextPos = nextTarget.clone().add(dir.multiplyScalar(targetDist))
      if (vb) {
        nextPos.z = Math.max(0.85, nextPos.z)
      } else {
        nextPos.y = Math.max(0.35, nextPos.y)
      }

      animRef.current = { pos: nextPos, target: nextTarget }
      setFocusPulse({ pos: [nextTarget.x, nextTarget.y, nextTarget.z], startedAt: performance.now() })
    },
    [camera, physics.hanging, physics.apparatusOutputs]
  )

  // Swing camera dead-on perpendicular to the apparatus's true reading face for zero-parallax close-up measurement!
  const inspectApparatusFrontById = useCallback(
    (id: string) => {
      const state = useLabStore.getState()
      const item = state.apparatus.find((a) => a.id === id)
      if (!item) return
      const vb = Boolean(state.settings.verticalBoard)
      const def = apparatusRegistry.get(item.type)
      const h = physics.hanging.byId[item.id]
      const m = physics.mounting.byId[item.id]
      const simOut = physics.apparatusOutputs[item.id]
      const dims = getApparatusDimensions(def, item, simOut)
      const rx = m ? m.x : h ? h.x : item.x
      const ry = m ? m.y : h ? h.y : item.y
      const rz = m ? m.z : h ? h.z : item.z ?? 0
      const rot = m ? m.rotation : item.rotation
      const yawRad = -(rot * Math.PI) / 180

      const isSlopedMeter =
        item.type === 'ammeter' ||
        item.type === 'voltmeter' ||
        item.type === 'galvanometer' ||
        item.type === 'microammeter'
      const isFlatScale =
        (item.type === 'lab-ruler' && !Boolean(item.params.upright)) ||
        (item.type === 'spring-scale' && Boolean(simOut?.flatOnBoard)) ||
        item.type === 'paper-tape' ||
        item.type === 'vernier-caliper' ||
        item.type === 'micrometer' ||
        item.type === 'rubber-band-board' ||
        item.type === 'digital-scale' ||
        item.type === 'stopwatch' ||
        item.type === 'oil-film-tray' ||
        item.type === 'grid-plate' ||
        item.type === 'multimeter'

      // Local reading-face normal before yaw rotation
      let localDir: THREE.Vector3
      let targetYOffsetU: number
      let distU: number
      const maxSpanU = Math.max(dims.width, dims.height, Math.min(dims.heightZ, 260)) * PX_TO_WORLD

      if (vb) {
        // On the vertical magnetic board, face straight into the board (+Z) for crisp zero-parallax close-up reading!
        localDir = isSlopedMeter ? new THREE.Vector3(0, -0.22, 0.975).normalize() : new THREE.Vector3(0, 0, 1)
        targetYOffsetU = isFlatScale ? 0.16 : Math.min(dims.heightZ, 200) * PX_TO_WORLD * 0.4
        distU = isSlopedMeter ? 2.2 : THREE.MathUtils.clamp(maxSpanU * 1.45 + 0.65, 1.5, 5.4)
        const nextTarget = benchToWorldVec(
          rx * PX_TO_WORLD,
          rz * PX_TO_WORLD + targetYOffsetU,
          ry * PX_TO_WORLD,
          true
        )
        const nextPos = nextTarget.clone().add(localDir.multiplyScalar(distU))
        nextPos.z = Math.max(0.6, nextPos.z)
        animRef.current = { pos: nextPos, target: nextTarget }
        setFocusPulse({ pos: [nextTarget.x, nextTarget.y, nextTarget.z], startedAt: performance.now() })
        return
      }

      if (isSlopedMeter) {
        // Perpendicular to the 0.36 rad sloped J0407/J0408/J0409 dial face -> crisp zero-parallax face-on view!
        localDir = new THREE.Vector3(0, 0.37, 0.93).normalize()
        targetYOffsetU = 0.56
        distU = 2.05
      } else if (isFlatScale) {
        // Straight-down near-orthographic framing over flat ruler / caliper / force board / scale
        localDir = new THREE.Vector3(0, 0.988, 0.155).normalize()
        targetYOffsetU = 0.14
        distU = THREE.MathUtils.clamp(maxSpanU * 1.42 + 0.55, 1.35, 5.2)
      } else {
        // Straight face-on front elevation for PSU, phototube, upright ruler, spring scale, solenoid, etc.
        localDir = new THREE.Vector3(0, 0.14, 0.99).normalize()
        targetYOffsetU = Math.min(dims.heightZ, 280) * PX_TO_WORLD * 0.52
        distU = THREE.MathUtils.clamp(maxSpanU * 1.55 + 0.55, 1.6, 5.2)
      }

      const worldDir = localDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yawRad)
      const nextTarget = new THREE.Vector3(
        rx * PX_TO_WORLD,
        rz * PX_TO_WORLD + targetYOffsetU,
        ry * PX_TO_WORLD
      )
      const nextPos = nextTarget.clone().add(worldDir.multiplyScalar(distU))
      nextPos.y = Math.max(0.28, nextPos.y)

      animRef.current = { pos: nextPos, target: nextTarget }
      setFocusPulse({ pos: [nextTarget.x, nextTarget.y, nextTarget.z], startedAt: performance.now() })
    },
    [physics.hanging, physics.mounting, physics.apparatusOutputs]
  )

  // Camera smooth preset transition (rotates around CURRENT focus target; 'reset' returns to full bench/board overview)
  useEffect(() => {
    if (cameraGoal.seq === 0) return
    const presets = verticalBoard ? VERTICAL_CAMERA_PRESETS : CAMERA_PRESETS
    const dirs = verticalBoard ? VERTICAL_CAMERA_DIRECTIONS : CAMERA_DIRECTIONS
    const resetPreset = verticalBoard ? VERTICAL_CAMERA_PRESETS.front : CAMERA_PRESETS.iso
    if (cameraGoal.key === 'reset') {
      animRef.current = {
        pos: new THREE.Vector3(...resetPreset.pos),
        target: new THREE.Vector3(...resetPreset.target)
      }
      return
    }
    const controls = controlsRef.current
    if (!controls) {
      const preset = presets[cameraGoal.key]
      animRef.current = {
        pos: new THREE.Vector3(...preset.pos),
        target: new THREE.Vector3(...preset.target)
      }
      return
    }
    const curTarget = controls.target.clone()
    const curDist = THREE.MathUtils.clamp(camera.position.distanceTo(curTarget), 2.6, 15.0)
    const dir = dirs[cameraGoal.key]
    const targetForView =
      !verticalBoard && cameraGoal.key === 'top'
        ? new THREE.Vector3(curTarget.x, Math.min(curTarget.y, 0.5), curTarget.z)
        : curTarget
    const nextPos = targetForView.clone().add(dir.clone().multiplyScalar(curDist))
    if (verticalBoard) {
      nextPos.z = Math.max(0.9, nextPos.z)
    } else if (cameraGoal.key === 'front') {
      nextPos.y = Math.max(0.8, targetForView.y + 0.5)
    }
    animRef.current = { pos: nextPos, target: targetForView }
  }, [cameraGoal, camera, verticalBoard])

  // Respond to global focus/reset commands (C key, Home/0 key, Inspector Focus button)
  useEffect(() => {
    if (!cameraCommand) return
    if (cameraCommand.kind === 'reset') {
      const resetPreset = verticalBoard ? VERTICAL_CAMERA_PRESETS.front : CAMERA_PRESETS.iso
      animRef.current = {
        pos: new THREE.Vector3(...resetPreset.pos),
        target: new THREE.Vector3(...resetPreset.target)
      }
    } else if (cameraCommand.kind === 'focus-apparatus' && cameraCommand.apparatusId) {
      focusApparatusById(cameraCommand.apparatusId)
    } else if (cameraCommand.kind === 'inspect-front' && cameraCommand.apparatusId) {
      inspectApparatusFrontById(cameraCommand.apparatusId)
    }
  }, [cameraCommand, focusApparatusById, inspectApparatusFrontById, verticalBoard])

  // Window-level rubber-band wire cursor tracking while wiringFrom is active
  useEffect(() => {
    if (!wiringFrom) {
      setWireCursor3D(null)
      return
    }
    const wirePlane = verticalBoard
      ? new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.32)
      : new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.32)
    const onMove = (e: PointerEvent) => {
      const ray = rayFromClient(e.clientX, e.clientY)
      if (!ray) return
      const hit = new THREE.Vector3()
      if (ray.intersectPlane(wirePlane, hit)) {
        setWireCursor3D(
          verticalBoard
            ? [
                THREE.MathUtils.clamp(hit.x, -8, 8),
                Math.max(0.08, hit.z),
                THREE.MathUtils.clamp(-hit.y, -5, 5)
              ]
            : [
                THREE.MathUtils.clamp(hit.x, -8, 8),
                Math.max(0.08, hit.y),
                THREE.MathUtils.clamp(hit.z, -5, 5)
              ]
        )
      }
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [wiringFrom, rayFromClient, verticalBoard])

  // Window-level mathematical-plane pointermove & pointerup for silky XY & Z dragging!
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const p = pendingDragRef.current
      if (!p) return

      if (!p.activated) {
        const travel = Math.hypot(e.clientX - p.startClientX, e.clientY - p.startClientY)
        if (travel < p.thresholdPx) return

        // Crossed drag threshold -> commit ONE history snapshot & atomically detach only if dragging child alone!
        p.activated = true
        setActiveDragId(p.id)
        setActiveDragGroupIds(p.groupIds)
        setActiveDragKind(p.kind)
        for (const gid of p.groupIds) {
          fallingRef.current.delete(gid)
        }
        commitHistorySnapshot()
        if (p.isHung && !p.parentInGroup) {
          detachHangAtPosition(p.id, p.resolvedX, p.resolvedY, p.resolvedZ, false)
          if (p.groupOrigins[p.id]) {
            p.groupOrigins[p.id] = {
              x: p.resolvedX,
              y: p.resolvedY,
              z: p.resolvedZ,
              skipZTranslate: false
            }
          }
        }
      }

      const ray = rayFromClient(e.clientX, e.clientY)
      if (!ray) return

      const state = useLabStore.getState()
      const curItem = state.apparatus.find((a) => a.id === p.id)
      if (!curItem) return
      const curPhysics = getSharedScenePhysics(state.apparatus, state.connections)
      const isMultiGroup = p.groupIds.length > 1

      if (p.kind === 'z') {
        const vPlane = makeCameraFacingVerticalPlane(p.worldX, p.worldZ)
        const hit = new THREE.Vector3()
        if (!ray.intersectPlane(vPlane, hit)) return
        const rawDeltaZ = (hit.y - p.startHitY) * WORLD_TO_PX

        if (isMultiGroup) {
          let minDz = -Infinity
          let maxDz = Infinity
          for (const gid of p.groupIds) {
            const orig = p.groupOrigins[gid]
            const member = state.apparatus.find((a) => a.id === gid)
            if (!orig || orig.skipZTranslate) continue
            const floorZ = getFloorZForApparatus(member?.type ?? curItem.type, orig.x, orig.y)
            minDz = Math.max(minDz, floorZ - orig.z)
            maxDz = Math.min(maxDz, 580 - orig.z)
          }
          const dz = THREE.MathUtils.clamp(rawDeltaZ, minDz, maxDz)
          const patches: Array<{ id: string; x: number; y: number; z?: number }> = []
          for (const gid of p.groupIds) {
            const orig = p.groupOrigins[gid]
            if (!orig || orig.skipZTranslate) continue
            patches.push({ id: gid, x: orig.x, y: orig.y, z: orig.z + dz })
          }
          moveApparatusGroup(patches, false)
          setActiveSnap(null)
          return
        }

        const floorZ = getFloorZForApparatus(curItem.type, curItem.x, curItem.y)
        const nextZ = Math.max(floorZ, Math.min(580, p.resolvedZ + rawDeltaZ))
        setApparatusZ(p.id, nextZ, false, false)

        const snap = findNearestHangSnap(
          curItem,
          { x: curItem.x, y: curItem.y, z: nextZ },
          state.apparatus,
          state.connections,
          curPhysics.hanging,
          95
        )
        setActiveSnap(snap)
        return
      }

      const vb = Boolean(state.settings.verticalBoard)
      const hPlane = vb
        ? new THREE.Plane(new THREE.Vector3(0, 0, 1), -p.planeY)
        : new THREE.Plane(new THREE.Vector3(0, 1, 0), -p.planeY)
      const hit = new THREE.Vector3()
      if (!ray.intersectPlane(hPlane, hit)) return
      const hitBenchZ = vb ? -hit.y : hit.z
      const targetRootX = (hit.x - p.offsetX) * WORLD_TO_PX
      const targetRootY = (hitBenchZ - p.offsetZ) * WORLD_TO_PX

      if (isMultiGroup) {
        let minDx = -Infinity
        let maxDx = Infinity
        let minDy = -Infinity
        let maxDy = Infinity
        for (const gid of p.groupIds) {
          const orig = p.groupOrigins[gid]
          const member = state.apparatus.find((a) => a.id === gid)
          if (!orig) continue
          const b = vb
            ? { minX: -755, maxX: 755, minY: -435, maxY: 435 }
            : getDragBoundsXY(member?.type ?? curItem.type)
          minDx = Math.max(minDx, b.minX - orig.x)
          maxDx = Math.min(maxDx, b.maxX - orig.x)
          minDy = Math.max(minDy, b.minY - orig.y)
          maxDy = Math.min(maxDy, b.maxY - orig.y)
        }
        const dx = THREE.MathUtils.clamp(targetRootX - p.resolvedX, minDx, maxDx)
        const dy = THREE.MathUtils.clamp(targetRootY - p.resolvedY, minDy, maxDy)
        const patches = p.groupIds
          .map((gid) => {
            const orig = p.groupOrigins[gid]
            return orig ? { id: gid, x: orig.x + dx, y: orig.y + dy } : null
          })
          .filter((u): u is { id: string; x: number; y: number } => Boolean(u))
        moveApparatusGroup(patches, false)
        setActiveSnap(null)
        return
      }

      const bounds = vb
        ? { minX: -755, maxX: 755, minY: -435, maxY: 435 }
        : getDragBoundsXY(curItem.type)
      const nextX = THREE.MathUtils.clamp(targetRootX, bounds.minX, bounds.maxX)
      const nextY = THREE.MathUtils.clamp(targetRootY, bounds.minY, bounds.maxY)
      const curZ = Math.round(p.planeY * WORLD_TO_PX)

      // Smooth continuous drag (applySnap = false during drag, snap on release!)
      moveApparatus(p.id, nextX, nextY, false, curZ, false)

      const snap = findNearestHangSnap(
        curItem,
        { x: nextX, y: nextY, z: curZ },
        state.apparatus,
        state.connections,
        curPhysics.hanging,
        95
      )
      setActiveSnap(snap)
    }

    const onPointerUp = () => {
      const p = pendingDragRef.current
      if (!p) return
      pendingDragRef.current = null
      setOrbitLocked(false)
      setActiveDragId(null)
      setActiveDragGroupIds([])
      setActiveDragKind(null)

      if (!p.activated) {
        // Was a pure click -> zero move, zero detach, zero undo pollution!
        setActiveSnap(null)
        return
      }

      const snap = activeSnapRef.current
      setActiveSnap(null)

      if (snap && p.groupIds.length <= 1) {
        // RecordHistory = false because pre-drag snapshot already captured initial state (1 Undo per gesture)
        connectPorts(
          snap.parentApparatusId,
          snap.parentPortId,
          p.id,
          snap.childPortId,
          'mechanical',
          undefined,
          false
        )
        const state = useLabStore.getState()
        const parentItem = state.apparatus.find((a) => a.id === snap.parentApparatusId)
        const parentDef = parentItem ? apparatusRegistry.get(parentItem.type) : null
        showToast(`已磁吸挂接至 ${parentItem?.label || parentDef?.name || '挂钩'}`, 'success')
        return
      }

      // Snap cleanly on release: preserve rigid group offsets for composite moves, or dock/drop single items!
      const state = useLabStore.getState()
      const dropped = state.apparatus.find((a) => a.id === p.id)
      if (!dropped) return

      // Clear stale kinematics for any moved member so live motion starts cleanly from the new location
      let resetTapes = false
      for (const gid of p.groupIds) {
        delete trackKinRef.current.riders[gid]
        delete trackKinRef.current.freeFalls[gid]
        delete trackKinRef.current.projectiles[gid]
        const movedItem = state.apparatus.find((a) => a.id === gid)
        if (
          movedItem &&
          (movedItem.type === 'lab-cart' ||
            movedItem.type === 'inclined-track' ||
            movedItem.type === 'ticker-timer' ||
            movedItem.type === 'hooked-weight')
        ) {
          resetTapes = true
        }
      }
      if (resetTapes) {
        trackKinRef.current.tapes = {}
      }

      if (p.groupIds.length > 1) {
        if (p.kind === 'xy' && state.settings.gridSnap) {
          const rootOrig = p.groupOrigins[p.id]
          if (rootOrig) {
            const step = Math.min(10, Math.max(1, state.settings.gridSize))
            const rawDx = dropped.x - rootOrig.x
            const rawDy = dropped.y - rootOrig.y
            const snappedDx = Math.round(rawDx / step) * step
            const snappedDy = Math.round(rawDy / step) * step
            const patches = p.groupIds
              .map((gid) => {
                const orig = p.groupOrigins[gid]
                return orig
                  ? {
                      id: gid,
                      x: THREE.MathUtils.clamp(orig.x + snappedDx, -1250, 1250),
                      y: THREE.MathUtils.clamp(orig.y + snappedDy, -780, 780)
                    }
                  : null
              })
              .filter((u): u is { id: string; x: number; y: number } => Boolean(u))
            moveApparatusGroup(patches, false)
          }
        }
        showToast(`已组合移动 ${p.groupIds.length} 件联动器材`, 'success')
        return
      }

      const postPhysics = getSharedScenePhysics(state.apparatus, state.connections)
      const mounted = postPhysics.mounting.byId[p.id]

      // If user drags a punched paper-tape away from the track, automatically detach & preserve all dots!
      if (dropped.type === 'paper-tape' && !mounted) {
        const liveDots = liveTapeDotsCache.get(p.id) ?? []
        if (liveDots.length > 0 && !dropped.params.detached) {
          updateApparatusParam(p.id, 'recordedDotsCsv', formatPaperTapeDotsCsv(liveDots), false)
          updateApparatusParam(p.id, 'detached', true, false)
          delete trackKinRef.current.tapes[p.id]
          showToast(`已拖出纸带（保留 ${liveDots.length} 个点迹），可对照刻度尺测量`, 'success')
          return
        }
      }

      if (mounted) {
        if (mounted.hostType === 'lab-cart') {
          delete trackKinRef.current.riders[mounted.hostId]
        }
        moveApparatus(p.id, mounted.x, mounted.y, false, 0, false)
        showToast(`已贴合卡装至 ${mounted.mountLabel}`, 'success')
        return
      }

      if (state.settings.gridSnap) {
        moveApparatus(p.id, dropped.x, dropped.y, false, dropped.z, true)
      }
      if (!state.settings.verticalBoard) {
        const floorZ = getFloorZForApparatus(dropped.type, dropped.x, dropped.y)
        if (!dropped.locked && !dropped.floating && (dropped.z ?? 0) > floorZ + 1) {
          fallingRef.current.set(p.id, { z: dropped.z, vz: 0 })
        }
      }
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [
    rayFromClient,
    makeCameraFacingVerticalPlane,
    commitHistorySnapshot,
    detachHangAtPosition,
    moveApparatus,
    moveApparatusGroup,
    setApparatusZ,
    connectPorts,
    showToast
  ])

  // Animation loop: camera transitions + damped spring oscillation + gravity free-fall!
  useFrame((_state, rawDelta) => {
    const delta = Math.min(0.05, rawDelta)

    // 1. Camera preset transition
    if (animRef.current && controlsRef.current) {
      const alpha = Math.min(1, delta * 7)
      camera.position.lerp(animRef.current.pos, alpha)
      controlsRef.current.target.lerp(animRef.current.target, alpha)
      controlsRef.current.update()
      if (
        camera.position.distanceTo(animRef.current.pos) < 0.02 &&
        controlsRef.current.target.distanceTo(animRef.current.target) < 0.02
      ) {
        camera.position.copy(animRef.current.pos)
        controlsRef.current.target.copy(animRef.current.target)
        controlsRef.current.update()
        animRef.current = null
      }
    }

    // 2. Gravity free-fall for unsupported released objects (disabled completely in zero-gravity Vertical Magnetic Board mode!)
    const storeNow = useLabStore.getState()
    const livePhysics = getSharedScenePhysics(storeNow.apparatus, storeNow.connections)
    if (storeNow.settings.verticalBoard) {
      if (fallingRef.current.size > 0) fallingRef.current.clear()
    } else {
      // Automatically initiate gravity drop if user disables floating on an elevated unhung/unmounted object
      for (const item of storeNow.apparatus) {
        const isHungItem = Boolean(livePhysics.hanging.byId[item.id]?.parentConnectionId)
        const isMountedItem = Boolean(livePhysics.mounting.byId[item.id])
        const floorZ = getFloorZForApparatus(item.type, item.x, item.y)
        if (
          (item.z ?? 0) > floorZ + 1 &&
          !item.floating &&
          !item.locked &&
          !isHungItem &&
          !isMountedItem &&
          activeDragId !== item.id &&
          !fallingRef.current.has(item.id)
        ) {
          fallingRef.current.set(item.id, { z: item.z, vz: 0 })
        }
      }

      if (fallingRef.current.size > 0) {
        const dtSim = delta * simSpeed
        for (const [id, body] of Array.from(fallingRef.current.entries())) {
          const item = storeNow.apparatus.find((a) => a.id === id)
          if (!item || item.locked || item.floating || activeDragId === id) {
            fallingRef.current.delete(id)
            continue
          }
          const floorZ = getFloorZForApparatus(item.type, item.x, item.y)
          const { state: nextBody, landed } = stepGravityFall(body, dtSim, DEFAULT_GRAVITY, floorZ)
          if (landed) {
            fallingRef.current.delete(id)
            storeNow.setApparatusZ(id, floorZ, false, false)
          } else {
            fallingRef.current.set(id, nextBody)
            storeNow.setApparatusZ(id, nextBody.z, false, false)
          }
        }
      }
    }

    // 3. Damped harmonic spring oscillation (springs visibly bounce smoothly before settling at mg/k!)
    let anyOscDirty = false
    const nextOverrides: Record<string, number> = {}
    const dtSim = delta * simSpeed

    for (const item of apparatus) {
      if (item.type !== 'coil-spring') continue
      const h = physics.hanging.byId[item.id]
      if (!h) continue
      const target = h.stretchPx
      const cur = springDynRef.current.get(item.id)
      if (!cur) {
        // First time seeing this spring: initialize at current equilibrium without bogus jump
        springDynRef.current.set(item.id, { stretchPx: target, velocityPx: 0 })
        continue
      }
      if (Math.abs(cur.stretchPx - target) > 0.25 || Math.abs(cur.velocityPx) > 1.0) {
        const { state: nextOsc, settled } = stepSpringOscillation(
          cur,
          target,
          Number(item.params.stiffness ?? 20),
          h.suspendedMassKg,
          dtSim
        )
        springDynRef.current.set(item.id, nextOsc)
        if (!settled) {
          nextOverrides[item.id] = nextOsc.stretchPx
          anyOscDirty = true
        }
      }
    }

    if (anyOscDirty) {
      setDynStretchOverrides(nextOverrides)
    } else if (Object.keys(dynStretchOverrides).length > 0) {
      setDynStretchOverrides({})
    }

    // 4. Real-time track kinematics, photogate timing, 50Hz paper-tape dot punching & Faraday induction
    const kinStep = stepTrackKinematics(
      trackKinRef.current,
      storeNow.apparatus,
      storeNow.connections,
      livePhysics.mounting,
      dtSim,
      storeNow.simStatus === 'running'
    )
    trackKinRef.current = kinStep.state
    const hasInduced = Object.keys(kinStep.state.inducedMicroAById).length > 0
    const prevHadInduced = Object.keys(trackDynSnap.inducedMicroA).length > 0
    if (kinStep.changed || hasInduced || prevHadInduced) {
      const wheelAngles: Record<string, number> = {}
      const speedsMs: Record<string, number> = {}
      const accelsMs2: Record<string, number> = {}
      for (const [rid, rState] of Object.entries(kinStep.state.riders)) {
        wheelAngles[rid] = rState.wheelAngleRad
        speedsMs[rid] = Math.abs(rState.velocityPxS) / 1000
        accelsMs2[rid] = rState.accelMs2
      }
      for (const [tid, tState] of Object.entries(kinStep.state.tapes)) {
        if (tState.dotsCm.length > 0) {
          liveTapeDotsCache.set(tid, tState.dotsCm)
        }
      }
      setTrackDynSnap({
        riders: kinStep.resolvedRiderPositions,
        wheelAngles,
        speedsMs,
        accelsMs2,
        gates: { ...kinStep.state.gates },
        tapes: { ...kinStep.state.tapes },
        projectiles: { ...kinStep.state.projectiles },
        capacitors: { ...kinStep.state.capacitors },
        pulleyAngles: { ...kinStep.state.pulleyAnglesByTrackId },
        inducedMicroA: { ...kinStep.state.inducedMicroAById }
      })
    }
  })

  // Apply live hanging, 3D surface/rail mounting, dynamic cart/slider motion, and paper-tape stretching cleanly!
  const effectivePositions = useMemo(() => {
    const map: Record<
      string,
      {
        x: number
        y: number
        z: number
        rotation: number
        pitchRad: number
        stretchPx: number
      }
    > = {}
    const getAncestorDeltaZ = (id: string): number => {
      let deltaZ = 0
      let curId: string | null = id
      let guard = 0
      while (curId && guard < 12) {
        guard++
        const h: (typeof physics.hanging.byId)[string] | undefined = physics.hanging.byId[curId]
        const dynStretch = dynStretchOverrides[curId]
        if (h && dynStretch !== undefined) {
          deltaZ += h.stretchPx - dynStretch
        }
        curId = h?.parentApparatusId ?? null
      }
      return deltaZ
    }

    for (const item of apparatus) {
      const h = physics.hanging.byId[item.id]
      const dynRider = trackDynSnap.riders[item.id]
      const mounted = physics.mounting.byId[item.id]
      const dynStretch = dynStretchOverrides[item.id]

      if (h?.parentConnectionId) {
        const deltaZ = getAncestorDeltaZ(item.id)
        const floorZ = getSurfaceFloorZPx(h.x, h.y)
        map[item.id] = {
          x: h.x,
          y: h.y,
          z: Math.max(floorZ, h.z + deltaZ),
          rotation: item.rotation,
          pitchRad: 0,
          stretchPx: dynStretch !== undefined ? dynStretch : h.stretchPx
        }
      } else if (dynRider) {
        map[item.id] = {
          x: dynRider.x,
          y: dynRider.y,
          z: dynRider.z,
          rotation: dynRider.rotation,
          pitchRad: dynRider.pitchRad,
          stretchPx: 0
        }
      } else if (mounted) {
        map[item.id] = {
          x: mounted.x,
          y: mounted.y,
          z: mounted.z,
          rotation: mounted.rotation,
          pitchRad: mounted.pitchRad,
          stretchPx: 0
        }
      } else {
        const rx = h ? h.x : item.x
        const ry = h ? h.y : item.y
        const baseZ = h ? h.z : item.z ?? 0
        const deltaZ = getAncestorDeltaZ(item.id)
        const floorZ = getSurfaceFloorZPx(rx, ry)
        map[item.id] = {
          x: rx,
          y: ry,
          z: Math.max(floorZ, baseZ + deltaZ),
          rotation: item.rotation,
          pitchRad: 0,
          stretchPx: dynStretch !== undefined ? dynStretch : h?.stretchPx ?? 0
        }
      }
    }

    // Re-center any linked paper-tape dynamically between its ticker-timer and rolling cart / falling weight!
    for (const link of Object.values(physics.mounting.tapeLinks)) {
      if (link.vertical && link.tickerId && link.weightId) {
        const tk = apparatus.find((a) => a.id === link.tickerId)
        const wEff = map[link.weightId]
        if (tk && wEff) {
          const topZ = (tk.z ?? 300) + 22
          const botZ = wEff.z + 52
          map[link.tapeId] = {
            x: wEff.x,
            y: wEff.y,
            z: (topZ + botZ) / 2,
            rotation: tk.rotation,
            pitchRad: -Math.PI / 2,
            stretchPx: 0
          }
        }
        continue
      }
      if (!link.tickerId || !link.cartId) continue
      const host = link.hostTrackId ? apparatus.find((a) => a.id === link.hostTrackId) : undefined
      const tkM = physics.mounting.byId[link.tickerId]
      const cartDyn = trackDynSnap.riders[link.cartId]
      if (host && host.type === 'inclined-track' && tkM?.railCoordPx !== undefined && cartDyn?.railCoordPx !== undefined) {
        const sStart = tkM.railCoordPx + 24
        const sEnd = Math.max(sStart + 25, cartDyn.railCoordPx - 64)
        const midPt = evalInclinedTrackPoint(host, (sStart + sEnd) / 2, 24)
        map[link.tapeId] = {
          x: midPt.x,
          y: midPt.y,
          z: midPt.z,
          rotation: host.rotation,
          pitchRad: midPt.pitchRad,
          stretchPx: 0
        }
      }
    }

    return map
  }, [apparatus, physics.hanging, physics.mounting, dynStretchOverrides, trackDynSnap.riders])

  // Compute 3D taut braided pulley drive strings (cart tow-front -> grooved end pulley -> hanging driving weight!)
  const pulleyStrings3D = useMemo(() => {
    return Object.values(physics.mounting.pulleyDrivesByCartId)
      .map((pulley) => {
        const cartEff = effectivePositions[pulley.cartId]
        const weightEff = effectivePositions[pulley.weightId]
        const weightItem = apparatus.find((a) => a.id === pulley.weightId)
        const host = apparatus.find((a) => a.id === pulley.hostTrackId)
        if (!cartEff || !weightEff || !weightItem || !host) return null

        // Transform cart front tow eyelet (69, 0, 26) using cart's live pitch & yaw
        const lx = 69
        const lz = 26
        const pCos = Math.cos(cartEff.pitchRad)
        const pSin = Math.sin(cartEff.pitchRad)
        const px1 = lx * pCos - lz * pSin
        const pz1 = lx * pSin + lz * pCos
        const yRad = (cartEff.rotation * Math.PI) / 180
        const startX = cartEff.x + px1 * Math.cos(yRad)
        const startY = cartEff.y + px1 * Math.sin(yRad)
        const startZ = cartEff.z + pz1

        const hRad = (host.rotation * Math.PI) / 180
        const topPulley: [number, number, number] = [
          pulley.pulleyWorldPx.x * PX_TO_WORLD,
          (pulley.pulleyWorldPx.z + 14.5) * PX_TO_WORLD,
          pulley.pulleyWorldPx.y * PX_TO_WORLD
        ]
        const rimPulley: [number, number, number] = [
          (pulley.pulleyWorldPx.x + 14.5 * Math.cos(hRad)) * PX_TO_WORLD,
          pulley.pulleyWorldPx.z * PX_TO_WORLD,
          (pulley.pulleyWorldPx.y + 14.5 * Math.sin(hRad)) * PX_TO_WORLD
        ]
        const wPorts = getApparatusPorts(weightItem)
        const topHookZ = wPorts.find((p) => p.id === 'hook-top')?.offsetZ ?? 52
        const endPt: [number, number, number] = [
          weightEff.x * PX_TO_WORLD,
          (weightEff.z + topHookZ) * PX_TO_WORLD,
          weightEff.y * PX_TO_WORLD
        ]

        return {
          key: `${pulley.cartId}-${pulley.weightId}`,
          points: [
            [startX * PX_TO_WORLD, startZ * PX_TO_WORLD, startY * PX_TO_WORLD] as [number, number, number],
            topPulley,
            rimPulley,
            endPt
          ]
        }
      })
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
  }, [physics.mounting.pulleyDrivesByCartId, effectivePositions, apparatus])

  // Compute obstacle-avoiding 3D physical insulated banana-lead cables + live current velocity for animations
  const electricalWires3D = useMemo(() => {
    const obstacles = apparatus.map((a) => {
      const def = apparatusRegistry.get(a.type)
      const e = effectivePositions[a.id] ?? { x: a.x, y: a.y, z: a.z ?? 0, rotation: a.rotation }
      const dims = getApparatusDimensions(def, a, physics.apparatusOutputs[a.id])
      return buildApparatusObstacle(a.id, e.x, e.y, e.z, dims.width, dims.height, dims.heightZ, e.rotation)
    })

    const capActive = Object.values(trackDynSnap.capacitors)[0]
    const electricalConns = connections.filter((c) => c.type === 'electrical')

    return electricalConns
      .map((conn, connIdx) => {
        const a1 = apparatus.find((a) => a.id === conn.fromApparatusId)
        const a2 = apparatus.find((a) => a.id === conn.toApparatusId)
        if (!a1 || !a2) return null
        const p1 = getApparatusPorts(a1, physics.apparatusOutputs[a1.id]).find(
          (p) => p.id === conn.fromPortId
        )
        const p2 = getApparatusPorts(a2, physics.apparatusOutputs[a2.id]).find(
          (p) => p.id === conn.toPortId
        )
        if (!p1 || !p2) return null

        const e1 = effectivePositions[a1.id] ?? { x: a1.x, y: a1.y, z: a1.z }
        const e2 = effectivePositions[a2.id] ?? { x: a2.x, y: a2.y, z: a2.z }
        const w1 = portToWorldPx(e1.x, e1.y, e1.z, a1.rotation, p1)
        const w2 = portToWorldPx(e2.x, e2.y, e2.z, a2.rotation, p2)

        const laneOffsetPx = ((connIdx % 5) - 2) * 3
        const routedPx = routeElectricalWire3D(w1, w2, a1.id, a2.id, obstacles, laneOffsetPx)
        const points3D = routedPx.map(
          (v) => new THREE.Vector3(v.x * PX_TO_WORLD, v.z * PX_TO_WORLD, v.y * PX_TO_WORLD)
        )

        // Infer live current speed & mode (DC, reversing RC, oscillating AC, induced pulse, photoelectric)
        const out1 = physics.apparatusOutputs[a1.id]
        const out2 = physics.apparatusOutputs[a2.id]
        const isAc = a1.type === 'ac-signal-source' || a2.type === 'ac-signal-source' || a1.type === 'transformer' || a2.type === 'transformer'
        const isHighZVoltmeter =
          (a1.type === 'voltmeter' || a2.type === 'voltmeter') && !isAc
        let flowSpeed = 0
        if (!isHighZVoltmeter) {
          if (isAc && (Number(out1?.voltage ?? 0) > 0.05 || Number(out2?.voltage ?? 0) > 0.05)) {
            flowSpeed = 0.65 // AC oscillating
          } else if (capActive && Math.abs(capActive.currentMa) > 0.01) {
            flowSpeed = Math.sign(capActive.currentMa) * Math.min(1.1, Math.max(0.25, Math.abs(capActive.currentMa) * 3))
          } else {
            const dcA = Math.max(Math.abs(Number(out1?.current ?? 0)), Math.abs(Number(out2?.current ?? 0)))
            const uA = Math.max(
              Math.abs(Number(out1?.currentMicroA ?? 0)),
              Math.abs(Number(out2?.currentMicroA ?? 0)),
              Math.abs(trackDynSnap.inducedMicroA[a1.id] ?? 0),
              Math.abs(trackDynSnap.inducedMicroA[a2.id] ?? 0)
            )
            if (dcA > 0.005) flowSpeed = Math.min(1.2, 0.28 + dcA * 1.1)
            else if (uA > 2) flowSpeed = Math.min(1.0, 0.25 + uA / 120)
          }
        }

        return {
          id: conn.id,
          color: conn.color || '#dc2626',
          points3D,
          start3D: points3D[0],
          end3D: points3D[points3D.length - 1],
          flowSpeed,
          isAc
        }
      })
      .filter((w): w is NonNullable<typeof w> => Boolean(w))
  }, [connections, apparatus, physics, effectivePositions, trackDynSnap.capacitors, trackDynSnap.inducedMicroA])

  // Compute live rubber-band preview wire curve while wiringFrom is active
  const previewWirePoints = useMemo(() => {
    if (!wiringFrom || !wireCursor3D) return null
    const a1 = apparatus.find((a) => a.id === wiringFrom.apparatusId)
    if (!a1) return null
    const p1 = getApparatusPorts(a1, physics.apparatusOutputs[a1.id]).find(
      (p) => p.id === wiringFrom.portId
    )
    if (!p1) return null
    const e1 = effectivePositions[a1.id] ?? { x: a1.x, y: a1.y, z: a1.z }
    const w1 = portToWorldPx(e1.x, e1.y, e1.z, a1.rotation, p1)
    const start = new THREE.Vector3(w1.x * PX_TO_WORLD, w1.z * PX_TO_WORLD, w1.y * PX_TO_WORLD)
    const end = new THREE.Vector3(...wireCursor3D)
    const mid = start.clone().add(end).multiplyScalar(0.5)
    mid.y += 0.25
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end)
    return curve.getPoints(16).map((v) => [v.x, v.y, v.z] as [number, number, number])
  }, [wiringFrom, wireCursor3D, apparatus, physics, effectivePositions])

  const previewGroupIdSet = useMemo(() => {
    if (activeDragGroupIds.length > 1) return new Set(activeDragGroupIds)
    if (!groupMoveMode || !selectedId) return new Set<string>()
    const ids = collectCompositeGroupIds(
      selectedId,
      apparatus,
      connections,
      physics.mounting,
      physics.hanging,
      'full-assembly'
    )
    return ids.length > 1 ? new Set(ids) : new Set<string>()
  }, [activeDragGroupIds, groupMoveMode, selectedId, apparatus, connections, physics.mounting, physics.hanging])

  const captureDragGroup = useCallback((rootId: string, forceFull: boolean) => {
    const state = useLabStore.getState()
    const curPhysics = getSharedScenePhysics(state.apparatus, state.connections)
    const mode = state.groupMoveMode || forceFull ? 'full-assembly' : 'children-only'
    const collected = collectCompositeGroupIds(
      rootId,
      state.apparatus,
      state.connections,
      curPhysics.mounting,
      curPhysics.hanging,
      mode
    )
    const groupIds = collected.length > 0 ? collected : [rootId]
    const idSet = new Set(groupIds)
    const groupOrigins: Record<string, DragGroupOrigin> = {}
    for (const gid of groupIds) {
      const a = state.apparatus.find((it) => it.id === gid)
      if (!a) continue
      const mHost = curPhysics.mounting.byId[gid]?.hostId
      groupOrigins[gid] = {
        x: a.x,
        y: a.y,
        z: a.z ?? 0,
        skipZTranslate: Boolean(mHost && idSet.has(mHost))
      }
    }
    const hangParent = curPhysics.hanging.byId[rootId]?.parentApparatusId
    return {
      groupIds,
      groupOrigins,
      parentInGroup: Boolean(hangParent && idSet.has(hangParent))
    }
  }, [])

  const dark = settings.darkRoom
  const perf = settings.performanceMode
  const benchTex = useMemo(() => getLabBenchTexture(dark), [dark])

  return (
    <>
      {!perf && (
        <Environment resolution={256} frames={1}>
          {/* Primary broad studio softbox (faces down onto horizontal bench OR straight onto vertical magnetic board) */}
          <Lightformer
            form="rect"
            intensity={dark ? 1.0 : 2.6}
            position={verticalBoard ? [0, 3, 11] : [0, 10, 2]}
            rotation={verticalBoard ? [0, Math.PI, 0] : [Math.PI / 2, 0, 0]}
            scale={[16, 9, 1]}
            color={dark ? '#94a3b8' : '#ffffff'}
          />
          {/* Front-right warm key softbox catching acrylic meter bezels & brass hardware */}
          <Lightformer
            form="rect"
            intensity={dark ? 0.75 : 1.85}
            position={[9, 5.5, 7]}
            rotation={[0, -Math.PI / 3, 0]}
            scale={[9, 5.5, 1]}
            color={dark ? '#60a5fa' : '#fffaf0'}
          />
          {/* Left cool rim strip sculpting dark matte bakelite chamfers & steel rods */}
          <Lightformer
            form="rect"
            intensity={dark ? 0.9 : 1.55}
            position={[-10, 6.5, -4]}
            rotation={[0, Math.PI / 3, 0]}
            scale={[10, 4.5, 1]}
            color={dark ? '#818cf8' : '#e0f2fe'}
          />
          {/* Subtle neutral studio bounce */}
          <Lightformer
            form="ring"
            intensity={dark ? 0.28 : 0.55}
            position={[0, -4, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[12, 12, 1]}
            color="#cbd5e1"
          />
        </Environment>
      )}
      <hemisphereLight
        args={[dark ? '#64748b' : '#ffffff', dark ? '#0b1120' : '#475569', dark ? 0.52 : 0.8]}
      />
      <directionalLight
        position={verticalBoard ? [4.8, 5.8, 11.5] : [6.5, 12.5, 8.5]}
        intensity={dark ? 1.0 : 1.85}
        castShadow={!perf}
        shadow-mapSize={perf ? [512, 512] : [2048, 2048]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-bias={-0.00035}
        shadow-normalBias={0.015}
      />
      <directionalLight
        position={verticalBoard ? [-6.5, -3.8, 7.5] : [-7.5, 6.5, -5.5]}
        intensity={dark ? 0.45 : 0.62}
        color={dark ? '#818cf8' : '#e0f2fe'}
      />

      {/* Unified Lab Bench / Vertical Magnetic Demonstration Board Transform Stage */}
      <group rotation={[verticalBoard ? Math.PI / 2 : 0, 0, 0]}>
        {/* Realistic Laboratory Benchtop OR Wall-Mounted 3D Magnetic Demonstration Board */}
        <group>
          {/* Studio matte-graphite phenolic tabletop / magnetic demo board surface */}
          <mesh
            position={[0, -0.14, 0]}
            receiveShadow={!perf}
            onDoubleClick={(e) => {
              e.stopPropagation()
              focusWorldPoint(
                e.point.x,
                verticalBoard ? e.point.y : Math.max(0.15, e.point.y),
                verticalBoard ? Math.max(0.15, e.point.z) : e.point.z
              )
            }}
          >
            <boxGeometry args={[16.0, 0.28, 9.5]} />
            <meshStandardMaterial
              map={benchTex}
              color="#ffffff"
              roughness={dark ? 0.72 : 0.64}
              metalness={dark ? 0.12 : 0.08}
            />
          </mesh>

          {verticalBoard ? (
            <>
              {/* Brushed anodized aluminum wall-mounted magnetic demo board frame (4 raised rails + corner brackets + bottom marker ledge) */}
              <mesh position={[0, -0.11, -4.87]} castShadow={!perf} receiveShadow={!perf}>
                <boxGeometry args={[16.48, 0.36, 0.24]} />
                <meshStandardMaterial color={dark ? '#334155' : '#94a3b8'} metalness={0.72} roughness={0.28} />
              </mesh>
              <mesh position={[0, -0.11, 4.87]} castShadow={!perf} receiveShadow={!perf}>
                <boxGeometry args={[16.48, 0.36, 0.24]} />
                <meshStandardMaterial color={dark ? '#334155' : '#94a3b8'} metalness={0.72} roughness={0.28} />
              </mesh>
              <mesh position={[-8.12, -0.11, 0]} castShadow={!perf} receiveShadow={!perf}>
                <boxGeometry args={[0.24, 0.36, 9.5]} />
                <meshStandardMaterial color={dark ? '#334155' : '#94a3b8'} metalness={0.72} roughness={0.28} />
              </mesh>
              <mesh position={[8.12, -0.11, 0]} castShadow={!perf} receiveShadow={!perf}>
                <boxGeometry args={[0.24, 0.36, 9.5]} />
                <meshStandardMaterial color={dark ? '#334155' : '#94a3b8'} metalness={0.72} roughness={0.28} />
              </mesh>
              {/* Slim bottom aluminum magnetic chalk/stylus tray ledge along +Z (bottom edge when vertical) */}
              <mesh position={[0, 0.14, 4.94]} castShadow={!perf}>
                <boxGeometry args={[13.6, 0.28, 0.1]} />
                <meshStandardMaterial color={dark ? '#475569' : '#cbd5e1'} metalness={0.78} roughness={0.24} />
              </mesh>
              {/* 4 cast-aluminum corner mounting caps with brushed stainless bolts */}
              {[
                [-8.12, -4.87],
                [8.12, -4.87],
                [-8.12, 4.87],
                [8.12, 4.87]
              ].map(([cx, cz], ci) => (
                <group key={ci} position={[cx, 0.08, cz]}>
                  <mesh>
                    <boxGeometry args={[0.3, 0.06, 0.3]} />
                    <meshStandardMaterial color={dark ? '#1e293b' : '#64748b'} metalness={0.65} roughness={0.32} />
                  </mesh>
                  <mesh position={[0, 0.04, 0]}>
                    <cylinderGeometry args={[0.055, 0.055, 0.03, 12]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
                  </mesh>
                </group>
              ))}
            </>
          ) : (
            <>
              {/* Satin dark-walnut / anodized edge rim */}
              <mesh
                position={[0, -0.17, 0]}
                castShadow={!perf}
                receiveShadow={!perf}
                onDoubleClick={(e) => {
                  e.stopPropagation()
                  focusWorldPoint(e.point.x, Math.max(0.15, e.point.y), e.point.z)
                }}
              >
                <boxGeometry args={[16.34, 0.26, 9.84]} />
                <meshStandardMaterial
                  color={dark ? '#172030' : '#8c6b48'}
                  roughness={dark ? 0.48 : 0.56}
                  metalness={dark ? 0.35 : 0.08}
                />
              </mesh>

              {/* Apron frame + true 78cm tall steel legs (y = -0.3 to -7.8) + crossbars */}
              <mesh position={[0, -0.52, 0]}>
                <boxGeometry args={[14.8, 0.44, 8.3]} />
                <meshStandardMaterial color={dark ? '#0f172a' : '#263143'} metalness={0.55} roughness={0.48} />
              </mesh>
              {[
                [-7.2, -4.05, -3.95],
                [7.2, -4.05, -3.95],
                [-7.2, -4.05, 3.95],
                [7.2, -4.05, 3.95]
              ].map(([lx, ly, lz], i) => (
                <mesh key={i} position={[lx, ly, lz]}>
                  <boxGeometry args={[0.38, 7.5, 0.38]} />
                  <meshStandardMaterial color={dark ? '#1e293b' : '#334155'} metalness={0.65} roughness={0.4} />
                </mesh>
              ))}
              {/* Horizontal leg cross-braces */}
              <mesh position={[-7.2, -6.2, 0]}>
                <boxGeometry args={[0.22, 0.22, 7.9]} />
                <meshStandardMaterial color={dark ? '#1e293b' : '#334155'} metalness={0.6} roughness={0.42} />
              </mesh>
              <mesh position={[7.2, -6.2, 0]}>
                <boxGeometry args={[0.22, 0.22, 7.9]} />
                <meshStandardMaterial color={dark ? '#1e293b' : '#334155'} metalness={0.6} roughness={0.42} />
              </mesh>
              <mesh position={[0, -6.2, -3.95]}>
                <boxGeometry args={[14.4, 0.22, 0.22]} />
                <meshStandardMaterial color={dark ? '#1e293b' : '#334155'} metalness={0.6} roughness={0.42} />
              </mesh>

              {/* Grounded lab room floor + subtle off-table floor grid at y = -7.82 (78cm below benchtop!) */}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -7.82, 0]}>
                <planeGeometry args={[32, 24]} />
                <meshBasicMaterial
                  color="#0f172a"
                  transparent
                  opacity={dark ? 0.5 : 0.12}
                  depthWrite={false}
                />
              </mesh>
              <Grid
                position={[0, -7.8, 0]}
                args={[28, 20]}
                cellSize={1.0}
                cellThickness={0.5}
                cellColor={dark ? '#1e293b' : '#94a3b8'}
                sectionSize={4.0}
                sectionThickness={0.9}
                sectionColor={dark ? '#334155' : '#64748b'}
                fadeDistance={36}
                fadeStrength={1.5}
              />
            </>
          )}

          {/* Subtle top perimeter chamfer hairline */}
          <DreiLine
            points={[
              [-8.02, 0.006, -4.77],
              [8.02, 0.006, -4.77],
              [8.02, 0.006, 4.77],
              [-8.02, 0.006, 4.77],
              [-8.02, 0.006, -4.77]
            ]}
            color={dark ? '#38bdf8' : '#94a3b8'}
            lineWidth={1.1}
            transparent
            opacity={dark ? 0.4 : 0.38}
          />

          {/* Whisper-subtle etched precision cm tabletop/board reference grid */}
          <Grid
            position={[0, 0.003, 0]}
            args={[15.8, 9.3]}
            cellSize={0.2}
            cellThickness={0.32}
            cellColor={dark ? '#172030' : '#2d3440'}
            sectionSize={1.0}
            sectionThickness={0.62}
            sectionColor={dark ? '#243146' : '#3d4656'}
            fadeDistance={24}
            fadeStrength={1.35}
          />

          {!perf && !verticalBoard && (
            <ContactShadows
              position={[0, 0.002, 0]}
              opacity={dark ? 0.65 : 0.58}
              scale={17}
              blur={1.55}
              far={4.5}
              resolution={256}
            />
          )}

          {/* Coordinate Triad (adapts cleanly to 2D board axes X→ Y↑ when vertical!) */}
          <group position={[-7.3, 0.02, 4.1]}>
            <DreiLine points={[[0, 0, 0], [0.75, 0, 0]]} color="#f87171" lineWidth={2.5} />
            <DreiLine points={[[0, 0, 0], [0, 0, -0.75]]} color="#34d399" lineWidth={2.5} />
            {!verticalBoard && (
              <>
                <DreiLine points={[[0, 0, 0], [0, 0.85, 0]]} color="#60a5fa" lineWidth={2.5} />
                <mesh position={[0, 0.9, 0]}>
                  <coneGeometry args={[0.045, 0.14, 12]} />
                  <meshBasicMaterial color="#60a5fa" />
                </mesh>
                <Html position={[0, 1.08, 0]} center>
                  <span className="text-[11px] font-mono font-bold text-sky-300 pointer-events-none">Z↑</span>
                </Html>
              </>
            )}
            <Html position={[0.88, 0.02, 0]} center>
              <span className="text-[11px] font-mono font-bold text-red-400 pointer-events-none">X</span>
            </Html>
            <Html position={[0, 0.02, -0.88]} center>
              <span className="text-[11px] font-mono font-bold text-emerald-400 pointer-events-none">
                {verticalBoard ? 'Y↑' : 'Y'}
              </span>
            </Html>
          </group>
        </group>

      {/* Breathing Indicator Rings on ALL Free Parent Hooks Once Drag Threshold Crossed */}
      {availableHangParents.map((parent) => {
        const isLocked =
          activeSnap?.parentApparatusId === parent.parentApparatusId &&
          activeSnap?.parentPortId === parent.parentPortId
        return (
          <BreathingHookRing
            key={`${parent.parentApparatusId}:${parent.parentPortId}`}
            position={[
              parent.worldX * PX_TO_WORLD,
              parent.worldZ * PX_TO_WORLD,
              parent.worldY * PX_TO_WORLD
            ]}
            isActive={isLocked}
            label={`${parent.parentName} · ${parent.portLabel}`}
          />
        )
      })}

      {/* Glowing 3D Surface & Rail Docking Guides while dragging compatible apparatus */}
      {availableMountHosts.map((host) => {
        const hw = (host.widthPx * PX_TO_WORLD) / 2
        const hd = (host.depthPx * PX_TO_WORLD) / 2
        const rotY = -(host.rotation * Math.PI) / 180
        return (
          <group
            key={`mount-guide-${host.hostId}`}
            position={[host.x * PX_TO_WORLD, host.z * PX_TO_WORLD + 0.04, host.y * PX_TO_WORLD]}
            rotation={[0, rotY, 0]}
          >
            <DreiLine
              points={[
                [-hw, 0, -hd],
                [hw, 0, -hd],
                [hw, 0, hd],
                [-hw, 0, hd],
                [-hw, 0, -hd]
              ]}
              color="#10b981"
              lineWidth={2.5}
              dashed
              dashSize={0.14}
              gapSize={0.08}
            />
            <Html position={[0, 0.35, 0]} center>
              <div className="px-2 py-0.5 rounded-lg bg-emerald-600/92 text-white text-[11px] font-medium whitespace-nowrap shadow-lg pointer-events-none">
                {host.label}
              </div>
            </Html>
          </group>
        )
      })}

      {/* Volumetric 3D Glowing Optical Beams (UV Lamp, Laser, 3-Beam Parallel Source, Polarizer attenuation & impact spot!) */}
      {physics.optics.map((laser) => {
        const laserMountZ = physics.mounting.byId[laser.laserId]?.z ?? 0
        return laser.segments.map((seg, idx) => {
          const y3 = (seg.zPx + laserMountZ) * PX_TO_WORLD
          const pA = new THREE.Vector3(seg.from.x * PX_TO_WORLD, y3, seg.from.y * PX_TO_WORLD)
          const pB = new THREE.Vector3(seg.to.x * PX_TO_WORLD, y3, seg.to.y * PX_TO_WORLD)
          const deltaV = pB.clone().sub(pA)
          const len = deltaV.length()
          if (len < 0.01) return null
          const mid = pA.clone().add(pB).multiplyScalar(0.5)
          const quat = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            deltaV.clone().normalize()
          )
          const inten = Math.max(0.08, Math.min(1, seg.intensity))
          const isLast = idx === laser.segments.length - 1
          return (
            <group key={`${laser.laserId}-seg-${idx}`}>
              <group position={[mid.x, mid.y, mid.z]} quaternion={quat}>
                {/* Bright luminous inner beam core */}
                <mesh>
                  <cylinderGeometry args={[0.013 * (0.7 + inten * 0.45), 0.013 * (0.7 + inten * 0.45), len, 10, 1, true]} />
                  <meshBasicMaterial
                    color="#ffffff"
                    transparent
                    opacity={Math.min(0.95, 0.35 + inten * 0.6)}
                    depthWrite={false}
                  />
                </mesh>
                {/* Colored mid beam shaft */}
                <mesh>
                  <cylinderGeometry args={[0.028 * (0.75 + inten * 0.4), 0.028 * (0.75 + inten * 0.4), len, 12, 1, true]} />
                  <meshBasicMaterial
                    color={seg.color}
                    transparent
                    opacity={Math.min(0.75, 0.25 + inten * 0.5)}
                    depthWrite={false}
                  />
                </mesh>
                {/* Soft outer volumetric glow sheath */}
                <mesh>
                  <cylinderGeometry args={[0.064 * (0.75 + inten * 0.35), 0.064 * (0.75 + inten * 0.35), len, 12, 1, true]} />
                  <meshBasicMaterial
                    color={seg.color}
                    transparent
                    opacity={(dark ? 0.24 : 0.14) * inten}
                    depthWrite={false}
                  />
                </mesh>
              </group>
              {/* Luminous impact flare where beam hits target (phototube window / screen / blocker / lens) */}
              {isLast && len < 6.4 && (
                <mesh position={[pB.x, pB.y, pB.z]}>
                  <sphereGeometry args={[0.045 * (0.7 + inten * 0.5), 14, 14]} />
                  <meshBasicMaterial
                    color={seg.color}
                    transparent
                    opacity={0.55 * inten}
                    depthWrite={false}
                  />
                </mesh>
              )}
            </group>
          )
        })
      })}

      {/* Taut 3D Pull Cords coupling Force Composition Board node O to live Spring Scales (Exp 03) */}
      {Object.values(physics.mounting.forceBoardById).map((fb) => {
        const pO: [number, number, number] = [
          fb.nodeWorldPx.x * PX_TO_WORLD,
          fb.nodeWorldPx.z * PX_TO_WORLD,
          fb.nodeWorldPx.y * PX_TO_WORLD
        ]
        const pA: [number, number, number] = [
          fb.scaleAHookWorldPx.x * PX_TO_WORLD,
          fb.scaleAHookWorldPx.z * PX_TO_WORLD,
          fb.scaleAHookWorldPx.y * PX_TO_WORLD
        ]
        const pB: [number, number, number] | null = fb.scaleBHookWorldPx
          ? [
              fb.scaleBHookWorldPx.x * PX_TO_WORLD,
              fb.scaleBHookWorldPx.z * PX_TO_WORLD,
              fb.scaleBHookWorldPx.y * PX_TO_WORLD
            ]
          : null
        return (
          <group key={`fc-cords-${fb.boardId}`}>
            <DreiLine points={[pO, pA]} color="#fbbf24" lineWidth={3} />
            {pB && <DreiLine points={[pO, pB]} color="#fbbf24" lineWidth={3} />}
          </group>
        )
      })}

      {/* 3D Taut Pulley Drive Strings (cart front eyelet -> end pulley sheave -> hanging driving weight) */}
      {pulleyStrings3D.map((str) => (
        <DreiLine key={str.key} points={str.points} color="#f8fafc" lineWidth={2.6} />
      ))}

      {/* 3D Parabolic Strobe Ghost Spheres & Trajectory Arc for Projectile Motion (Exp 05) */}
      {Object.entries(trackDynSnap.projectiles).map(([ballId, proj]) => {
        if (proj.strobePoints.length === 0) return null
        const linePts = proj.strobePoints.map(
          (pt) => [pt.x * PX_TO_WORLD, pt.z * PX_TO_WORLD + 0.125, pt.y * PX_TO_WORLD] as [number, number, number]
        )
        return (
          <group key={`strobe-${ballId}`}>
            {linePts.length >= 2 && (
              <DreiLine
                points={linePts}
                color="#38bdf8"
                lineWidth={2.2}
                dashed
                dashSize={0.09}
                gapSize={0.06}
              />
            )}
            {proj.strobePoints.map((pt, idx) => (
              <mesh
                key={idx}
                position={[pt.x * PX_TO_WORLD, pt.z * PX_TO_WORLD + 0.125, pt.y * PX_TO_WORLD]}
              >
                <sphereGeometry args={[0.115, 16, 16]} />
                <meshStandardMaterial
                  color="#fbbf24"
                  emissive="#f59e0b"
                  emissiveIntensity={0.65}
                  transparent
                  opacity={0.55}
                />
              </mesh>
            ))}
          </group>
        )
      })}

      {/* Coherent Monochromatic Optical Beam Cone on Optical Bench for Double-Slit Interference (Exp 15) */}
      {Object.values(physics.mounting.doubleSlitByScreenId).map((ds) => {
        const sc = apparatus.find((a) => a.id === ds.screenId)
        const sl = apparatus.find((a) => a.type === 'slit-plate')
        const lamp = apparatus.find((a) => a.type === 'monochromatic-uv-lamp' || a.type === 'laser-pointer')
        if (!sc || !sl || !lamp) return null
        const scE = effectivePositions[sc.id]
        const slE = effectivePositions[sl.id]
        const lpE = effectivePositions[lamp.id]
        if (!scE || !slE || !lpE) return null
        const beamY = (lpE.z + 36) * PX_TO_WORLD
        const col = wavelengthToHex(ds.wavelengthNm)
        const pLamp: [number, number, number] = [(lpE.x + 60) * PX_TO_WORLD, beamY, lpE.y * PX_TO_WORLD]
        const pSlit: [number, number, number] = [slE.x * PX_TO_WORLD, beamY, slE.y * PX_TO_WORLD]
        const pScrL: [number, number, number] = [scE.x * PX_TO_WORLD, beamY, (scE.y - 38) * PX_TO_WORLD]
        const pScrC: [number, number, number] = [scE.x * PX_TO_WORLD, beamY, scE.y * PX_TO_WORLD]
        const pScrR: [number, number, number] = [scE.x * PX_TO_WORLD, beamY, (scE.y + 38) * PX_TO_WORLD]
        return (
          <group key={`ds-beam-${ds.screenId}`}>
            <DreiLine points={[pLamp, pSlit]} color={col} lineWidth={4} transparent opacity={0.85} />
            <DreiLine points={[pSlit, pScrC]} color={col} lineWidth={3} transparent opacity={0.62} />
            <DreiLine points={[pSlit, pScrL]} color={col} lineWidth={1.6} transparent opacity={0.34} />
            <DreiLine points={[pSlit, pScrR]} color={col} lineWidth={1.6} transparent opacity={0.34} />
          </group>
        )
      })}

      {/* Obstacle-Avoiding 3D Physical Insulated Banana-Lead Wires + Molded Plugs + Animated Current Beads */}
      {electricalWires3D.map((wire) => (
        <PhysicalWire3D
          key={wire.id}
          wire={wire}
          selected={wire.id === selectedConnectionId}
          onSelect={() => {
            selectConnection(wire.id)
            showToast('已选中导线（按 Delete 键可删除）', 'info')
          }}
        />
      ))}

      {/* Live Rubber-Band Wire Preview Tracking Cursor */}
      {previewWirePoints && (
        <DreiLine
          points={previewWirePoints}
          color="#f59e0b"
          lineWidth={3}
          dashed
          dashSize={0.14}
          gapSize={0.08}
        />
      )}

      {/* Render All 3D Apparatus Instances */}
      {apparatus.map((item) => {
        const def = apparatusRegistry.get(item.type)
        const resolved = physics.hanging.byId[item.id]
        const eff = effectivePositions[item.id] ?? {
          x: item.x,
          y: item.y,
          z: item.z ?? 0,
          rotation: item.rotation,
          pitchRad: 0,
          stretchPx: resolved?.stretchPx ?? 0
        }
        const gateDyn = trackDynSnap.gates[item.id]
        const tapeDyn = trackDynSnap.tapes[item.id]
        const inducedUa = trackDynSnap.inducedMicroA[item.id]
        const capEntries = Object.values(trackDynSnap.capacitors)
        const capOwn = trackDynSnap.capacitors[item.id]
        const capActive = capEntries.length > 0 ? capEntries[0] : undefined
        const baseOut = physics.apparatusOutputs[item.id] ?? {}
        const savedTapeDots =
          item.type === 'paper-tape' ? parsePaperTapeDotsCsv(item.params.recordedDotsCsv) : []
        const simOutput: Record<string, unknown> = {
          ...baseOut,
          stretchPx: eff.stretchPx,
          ...(trackDynSnap.wheelAngles[item.id] !== undefined
            ? {
                wheelAngleRad: trackDynSnap.wheelAngles[item.id],
                speedMs: trackDynSnap.speedsMs[item.id],
                accelMs2: trackDynSnap.accelsMs2[item.id]
              }
            : {}),
          ...(gateDyn
            ? {
                blocked: gateDyn.blocked,
                lastDeltaMs: gateDyn.lastDeltaMs,
                lastSpeedMs: gateDyn.lastSpeedMs,
                passCount: gateDyn.passCount
              }
            : {}),
          ...(tapeDyn
            ? {
                dotsCm: tapeDyn.dotsCm,
                tapeSpanCm: tapeDyn.spanCm,
                measuredAccelMs2: tapeDyn.measuredAccelMs2
              }
            : {}),
          ...(capOwn
            ? {
                voltage: capOwn.voltageV,
                currentMa: capOwn.currentMa
              }
            : {}),
          ...(capActive && item.type === 'voltmeter'
            ? { voltage: capActive.voltageV }
            : {}),
          ...(capActive && (item.type === 'galvanometer' || item.type === 'microammeter')
            ? { currentMicroA: Number(baseOut.currentMicroA ?? 0) + capActive.currentMa * 1000 }
            : {}),
          ...(trackDynSnap.pulleyAngles[item.id] !== undefined
            ? { pulleyAngleRad: trackDynSnap.pulleyAngles[item.id] }
            : {}),
          ...(inducedUa !== undefined
            ? { currentMicroA: Number(baseOut.currentMicroA ?? 0) + inducedUa }
            : {})
        }
        const wx = eff.x * PX_TO_WORLD
        const wy = eff.z * PX_TO_WORLD
        const wz = eff.y * PX_TO_WORLD
        const floorY = getSurfaceFloorZPx(eff.x, eff.y) * PX_TO_WORLD
        const rotY = -(eff.rotation * Math.PI) / 180
        const pitchRad = eff.pitchRad
        const isSelected = item.id === selectedId
        const isHung = Boolean(resolved?.parentConnectionId)
        const isMounted = Boolean(physics.mounting.byId[item.id])

        const ports = getApparatusPorts(item, simOutput)
        const dims = getApparatusDimensions(def, item, simOutput)
        const footprintR = Math.max(dims.width, dims.height) * PX_TO_WORLD * 0.65
        const gizmoTopY = (dims.heightZ + eff.stretchPx) * PX_TO_WORLD + 0.28

        return (
          <group key={item.id}>
            {/* Vertical Z-elevation drop-line + Hover Aura (horizontal desk mode only) */}
            {!verticalBoard && wy > floorY + 0.03 && !isMounted && (
              <group position={[wx, 0, wz]}>
                <DreiLine
                  points={[
                    [0, floorY + 0.01, 0],
                    [0, wy, 0]
                  ]}
                  color={item.floating ? '#06b6d4' : isSelected ? '#60a5fa' : isHung ? '#fbbf24' : '#cbd5e1'}
                  lineWidth={item.floating || isSelected ? 2 : 1.1}
                  dashed
                  dashSize={0.08}
                  gapSize={0.06}
                />
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, floorY + 0.008, 0]}>
                  <ringGeometry args={[0.04, 0.085, 24]} />
                  <meshBasicMaterial
                    color={item.floating ? '#06b6d4' : isSelected ? '#60a5fa' : '#cbd5e1'}
                    transparent
                    opacity={0.72}
                  />
                </mesh>
                {item.floating && isSelected && (
                  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, wy, 0]}>
                    <ringGeometry args={[Math.max(0.24, footprintR * 0.96), Math.max(0.29, footprintR * 1.08), 36]} />
                    <meshBasicMaterial color="#06b6d4" transparent opacity={0.55} side={THREE.DoubleSide} />
                  </mesh>
                )}
              </group>
            )}

            {/* Live Paper-Tape Dot Count & Calculated Acceleration 3D Telemetry Badge */}
            {item.type === 'paper-tape' &&
              ((tapeDyn && tapeDyn.dotsCm.length > 0) || savedTapeDots.length > 0) && (
                <Html position={[wx, wy + 0.42, wz]} center>
                  <div className="px-2.5 py-1 rounded-xl bg-slate-900/88 text-amber-200 border border-amber-400/40 text-[11px] font-mono font-semibold whitespace-nowrap shadow-lg pointer-events-none">
                    {Boolean(item.params.detached) ? '已取出纸带 ' : '纸带打点 '}
                    {(tapeDyn?.dotsCm.length || savedTapeDots.length)} 个
                    {(tapeDyn?.measuredAccelMs2 ?? 0) > 0.01
                      ? ` · a ≈ ${tapeDyn!.measuredAccelMs2.toFixed(2)} m/s²`
                      : ''}
                  </div>
                </Html>
              )}

            {/* Main 3D Apparatus Transform Group (applies local pitch tilt on inclined tracks + world yaw!) */}
            <group
              position={[wx, wy, wz]}
              rotation={[0, rotY, pitchRad]}
              onDoubleClick={(e) => {
                e.stopPropagation()
                selectApparatus(item.id)
                focusApparatusById(item.id)
              }}
              onPointerDown={(e) => {
                const isMouse = e.nativeEvent.pointerType === 'mouse'
                // Let right/middle mouse drag OR explicit Pan mode pass straight to OrbitControls!
                if ((isMouse && e.button !== 0) || navMode === 'pan') return
                e.stopPropagation()
                selectApparatus(item.id)
                if (item.locked) return
                const thresholdPx =
                  e.nativeEvent.pointerType === 'touch'
                    ? DRAG_THRESHOLD_TOUCH_PX
                    : DRAG_THRESHOLD_MOUSE_PX

                setOrbitLocked(true)
                const grp = captureDragGroup(item.id, e.altKey)
                if (e.shiftKey && !verticalBoard) {
                  const vPlane = makeCameraFacingVerticalPlane(wx, wz)
                  const hit = new THREE.Vector3()
                  if (e.ray.intersectPlane(vPlane, hit)) {
                    pendingDragRef.current = {
                      kind: 'z',
                      id: item.id,
                      startClientX: e.nativeEvent.clientX,
                      startClientY: e.nativeEvent.clientY,
                      thresholdPx,
                      activated: false,
                      isHung,
                      parentInGroup: grp.parentInGroup,
                      resolvedX: eff.x,
                      resolvedY: eff.y,
                      resolvedZ: eff.z,
                      planeY: wy,
                      offsetX: 0,
                      offsetZ: 0,
                      worldX: wx,
                      worldZ: wz,
                      startHitY: hit.y,
                      groupIds: grp.groupIds,
                      groupOrigins: grp.groupOrigins
                    }
                  }
                  return
                }

                const dragPlane = verticalBoard
                  ? new THREE.Plane(new THREE.Vector3(0, 0, 1), -wy)
                  : new THREE.Plane(new THREE.Vector3(0, 1, 0), -wy)
                const hit = new THREE.Vector3()
                if (e.ray.intersectPlane(dragPlane, hit)) {
                  const hitBenchZ = verticalBoard ? -hit.y : hit.z
                  pendingDragRef.current = {
                    kind: 'xy',
                    id: item.id,
                    startClientX: e.nativeEvent.clientX,
                    startClientY: e.nativeEvent.clientY,
                    thresholdPx,
                    activated: false,
                    isHung,
                    parentInGroup: grp.parentInGroup,
                    resolvedX: eff.x,
                    resolvedY: eff.y,
                    resolvedZ: eff.z,
                    planeY: wy,
                    offsetX: hit.x - wx,
                    offsetZ: hitBenchZ - wz,
                    worldX: wx,
                    worldZ: wz,
                    startHitY: wy,
                    groupIds: grp.groupIds,
                    groupOrigins: grp.groupOrigins
                  }
                }
              }}
            >
              {/* Selection / Composite Group Highlight Ring */}
              {(isSelected || previewGroupIdSet.has(item.id)) && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
                  <ringGeometry
                    args={[Math.max(0.22, footprintR * 0.88), Math.max(0.26, footprintR), 40]}
                  />
                  <meshBasicMaterial
                    color={isSelected ? '#60a5fa' : '#10b981'}
                    transparent
                    opacity={isSelected ? 0.9 : 0.72}
                  />
                </mesh>
              )}

              {/* True 3D Interactive Z-Axis Elevation Arrow Gizmo (hidden by default; shown on demand via 调高度 / Shift / active Z-drag) */}
              {!verticalBoard &&
                isSelected &&
                !item.locked &&
                (showHeightGizmo || shiftHeld || (activeDragKind === 'z' && activeDragId === item.id)) && (
                <group
                  position={[0, gizmoTopY, 0]}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    if (e.nativeEvent.pointerType === 'mouse' && e.button !== 0) return
                    setOrbitLocked(true)
                    const grp = captureDragGroup(item.id, e.altKey)
                    const vPlane = makeCameraFacingVerticalPlane(wx, wz)
                    const hit = new THREE.Vector3()
                    if (e.ray.intersectPlane(vPlane, hit)) {
                      pendingDragRef.current = {
                        kind: 'z',
                        id: item.id,
                        startClientX: e.nativeEvent.clientX,
                        startClientY: e.nativeEvent.clientY,
                        thresholdPx:
                          e.nativeEvent.pointerType === 'touch'
                            ? DRAG_THRESHOLD_TOUCH_PX
                            : DRAG_THRESHOLD_MOUSE_PX,
                        activated: false,
                        isHung,
                        parentInGroup: grp.parentInGroup,
                        resolvedX: eff.x,
                        resolvedY: eff.y,
                        resolvedZ: eff.z,
                        planeY: wy,
                        offsetX: 0,
                        offsetZ: 0,
                        worldX: wx,
                        worldZ: wz,
                        startHitY: hit.y,
                        groupIds: grp.groupIds,
                        groupOrigins: grp.groupOrigins
                      }
                    }
                  }}
                >
                  {/* Generous invisible touch hitbox cylinder for easy finger Z-axis dragging */}
                  <mesh position={[0, 0.18, 0]}>
                    <cylinderGeometry args={[0.22, 0.22, 0.65, 12]} />
                    <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, 0.14, 0]}>
                    <cylinderGeometry args={[0.025, 0.025, 0.34, 12]} />
                    <meshStandardMaterial color="#3b82f6" emissive="#3b82f6" emissiveIntensity={0.5} />
                  </mesh>
                  <mesh position={[0, 0.36, 0]}>
                    <coneGeometry args={[0.08, 0.18, 16]} />
                    <meshStandardMaterial color="#3b82f6" emissive="#3b82f6" emissiveIntensity={0.55} />
                  </mesh>
                  <mesh position={[0, -0.05, 0]} rotation={[Math.PI, 0, 0]}>
                    <coneGeometry args={[0.065, 0.12, 16]} />
                    <meshStandardMaterial color="#93c5fd" emissive="#3b82f6" emissiveIntensity={0.3} />
                  </mesh>
                  {activeDragKind === 'z' && activeDragId === item.id && (
                    <Html position={[0.28, 0.25, 0]} center>
                      <div className="px-2 py-0.5 rounded-lg bg-[#3056d3] text-white text-xs font-mono font-bold shadow-lg whitespace-nowrap pointer-events-none">
                        Z = {(eff.z / 10).toFixed(1)} cm
                      </div>
                    </Html>
                  )}
                </group>
              )}

              {/* 3D Apparatus Geometry (wired with direct on-instrument switches, knobs, sliders & pendulum drag) */}
              {def?.render3D ? (
                def.render3D({
                  instance: item,
                  definition: def,
                  selected: isSelected,
                  darkRoom: dark,
                  projectionMode: settings.projectionMode,
                  simOutput,
                  onParamChange: (key, value, recordHistory = true) =>
                    updateApparatusParam(item.id, key, value, recordHistory),
                  onCommitHistory: commitHistorySnapshot,
                  onPartDragChange: setPartDragging
                })
              ) : (
                <mesh position={[0, 0.3, 0]}>
                  <boxGeometry args={[0.8, 0.6, 0.6]} />
                  <meshStandardMaterial color="#94a3b8" />
                </mesh>
              )}

              {/* Standardized 3D Port Nodes with Generous Invisible Click Hitbox */}
              {ports.map((port) => {
                const key = `${item.id}:${port.id}`
                const isHov = hoveredPortKey === key
                const isWiringOrigin =
                  wiringFrom?.apparatusId === item.id && wiringFrom?.portId === port.id
                const portColor = isWiringOrigin
                  ? '#f59e0b'
                  : port.polarity === '+'
                    ? '#ef4444'
                    : port.polarity === '-'
                      ? '#1e293b'
                      : PORT_TYPE_COLOR[port.type]
                const px = port.offsetX * PX_TO_WORLD
                const py = (port.offsetZ ?? 20) * PX_TO_WORLD
                const pz = port.offsetY * PX_TO_WORLD

                const showPortNode =
                  isHov ||
                  isWiringOrigin ||
                  (Boolean(wiringFrom) && port.type === 'electrical') ||
                  (port.type !== 'electrical' && isSelected)

                return (
                  <group key={port.id} position={[px, py, pz]}>
                    {/* Show interactive terminal glow ONLY on hover or while wiring, keeping real 3D brass binding posts pristine! */}
                    {showPortNode && (
                      <mesh>
                        <sphereGeometry args={[isHov || isWiringOrigin ? 0.056 : 0.036, 14, 14]} />
                        <meshStandardMaterial
                          color={portColor}
                          emissive={portColor}
                          emissiveIntensity={isHov || isWiringOrigin ? 1.5 : 0.75}
                          transparent
                          opacity={isHov || isWiringOrigin ? 0.92 : 0.72}
                        />
                      </mesh>
                    )}
                    {/* Generous invisible hitbox (radius ~1cm) so clicking terminals is effortless */}
                    <mesh
                      onPointerOver={(e) => {
                        e.stopPropagation()
                        setHoveredPortKey(key)
                        if (wiringFrom && port.type === 'electrical') {
                          const wp = portToWorldPx(eff.x, eff.y, eff.z, item.rotation, port)
                          setWireCursor3D([wp.x * PX_TO_WORLD, wp.z * PX_TO_WORLD, wp.y * PX_TO_WORLD])
                        }
                      }}
                      onPointerOut={(e) => {
                        e.stopPropagation()
                        setHoveredPortKey((prev) => (prev === key ? null : prev))
                      }}
                      onPointerDown={(e) => {
                        if (port.type === 'electrical') {
                          e.stopPropagation()
                        }
                      }}
                      onClick={(e) => {
                        if (port.type !== 'electrical') return
                        e.stopPropagation()
                        if (!wiringFrom) {
                          setWiringFrom({ apparatusId: item.id, portId: port.id })
                        } else if (
                          wiringFrom.apparatusId === item.id &&
                          wiringFrom.portId === port.id
                        ) {
                          setWiringFrom(null)
                        } else {
                          const wireColor = port.polarity === '-' ? '#1e293b' : '#dc2626'
                          connectPorts(
                            wiringFrom.apparatusId,
                            wiringFrom.portId,
                            item.id,
                            port.id,
                            'electrical',
                            wireColor,
                            true
                          )
                          setWiringFrom(null)
                          showToast('已连接电学导线', 'success')
                        }
                      }}
                    >
                      <sphereGeometry args={[0.14, 10, 10]} />
                      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                    </mesh>
                    {isHov && (
                      <Html center position={[0, 0.17, 0]}>
                        <div className="px-2 py-0.5 rounded-lg bg-slate-900/92 text-white text-[11px] font-medium whitespace-nowrap shadow-lg pointer-events-none">
                          {item.label || def?.name} · {port.label}
                          {port.type === 'electrical' ? '（点击连线）' : ''}
                        </div>
                      </Html>
                    )}
                  </group>
                )
              })}
            </group>
          </group>
        )
      })}

      {/* End of Unified Lab Bench / Vertical Magnetic Demonstration Board Transform Stage */}
      </group>

      {focusPulse && (
        <FocusPivotMarker
          key={focusPulse.startedAt}
          position={focusPulse.pos}
          verticalBoard={verticalBoard}
          onDone={() => setFocusPulse((prev) => (prev?.startedAt === focusPulse.startedAt ? null : prev))}
        />
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={!orbitLocked && !partDragging}
        enablePan
        screenSpacePanning
        panSpeed={1.15}
        zoomSpeed={1.05}
        enableDamping
        dampingFactor={0.08}
        mouseButtons={navMode === 'pan' ? PAN_MOUSE_BUTTONS : ORBIT_MOUSE_BUTTONS}
        touches={navMode === 'pan' ? PAN_TOUCHES : ORBIT_TOUCHES}
        minDistance={0.75}
        maxDistance={32}
        minPolarAngle={verticalBoard ? 0.22 : 0.06}
        maxPolarAngle={verticalBoard ? Math.PI - 0.22 : Math.PI * 0.66}
        minAzimuthAngle={verticalBoard ? -Math.PI * 0.45 : -Infinity}
        maxAzimuthAngle={verticalBoard ? Math.PI * 0.45 : Infinity}
        onStart={() => {
          animRef.current = null
        }}
        onChange={() => {
          const c = controlsRef.current
          if (!c) return
          const tx = THREE.MathUtils.clamp(c.target.x, -13.5, 13.5)
          const ty = THREE.MathUtils.clamp(c.target.y, -5.5, 6.5)
          const tz = THREE.MathUtils.clamp(c.target.z, -9.5, 9.5)
          if (tx !== c.target.x || ty !== c.target.y || tz !== c.target.z) {
            const dx = tx - c.target.x
            const dy = ty - c.target.y
            const dz = tz - c.target.z
            c.target.set(tx, ty, tz)
            camera.position.x += dx
            camera.position.y += dy
            camera.position.z += dz
          }
        }}
      />
    </>
  )
}

/** Physical 3D insulated banana-lead cable + tapered molded plug boots + animated directional current-flow bands */
const PhysicalWire3D: React.FC<{
  wire: {
    id: string
    color: string
    points3D: THREE.Vector3[]
    start3D: THREE.Vector3
    end3D: THREE.Vector3
    flowSpeed: number
    isAc: boolean
  }
  selected: boolean
  onSelect: () => void
}> = ({ wire, selected, onSelect }) => {
  const activeFlow = Math.abs(wire.flowSpeed) >= 0.01
  const { tubeGeo, curveLen } = useMemo(() => {
    const c = new THREE.CatmullRomCurve3(wire.points3D, false, 'centripetal', 0.2)
    const segs = Math.min(84, Math.max(28, wire.points3D.length * 2))
    const g = new THREE.TubeGeometry(c, segs, selected ? 0.025 : 0.019, 10, false)
    return { tubeGeo: g, curveLen: Math.max(0.5, c.getLength()) }
  }, [wire.points3D, selected])

  const flowTex = useMemo(() => {
    const t = createWireFlowTexture(wire.color, wire.isAc)
    t.repeat.set(Math.max(2.5, curveLen * 2.2), 1)
    return t
  }, [wire.color, wire.isAc, curveLen])

  useEffect(() => () => tubeGeo.dispose(), [tubeGeo])
  useEffect(() => () => flowTex.dispose(), [flowTex])

  useFrame(({ clock }, rawDt) => {
    if (!activeFlow) return
    const dt = Math.min(0.05, rawDt)
    if (wire.isAc) {
      flowTex.offset.x = 0.42 * Math.sin(clock.getElapsedTime() * 7.2)
    } else {
      flowTex.offset.x = (flowTex.offset.x - wire.flowSpeed * 1.45 * dt + 100) % 1
    }
  })

  return (
    <group>
      {/* Main smooth 3D PVC-insulated wire tube (switches cleanly to scrolling directional current stripes when energized) */}
      <mesh
        geometry={tubeGeo}
        castShadow
        onClick={(e) => {
          e.stopPropagation()
          onSelect()
        }}
      >
        {activeFlow && !selected ? (
          <meshStandardMaterial
            map={flowTex}
            emissiveMap={flowTex}
            emissive="#ffffff"
            emissiveIntensity={0.32}
            roughness={0.3}
            metalness={0.12}
          />
        ) : (
          <meshStandardMaterial
            color={selected ? '#38bdf8' : wire.color}
            roughness={0.32}
            metalness={0.12}
            emissive={selected ? '#0284c7' : '#000000'}
            emissiveIntensity={selected ? 0.45 : 0}
          />
        )}
      </mesh>
      {/* Tapered molded banana-plug boots + brass collar seated cleanly into binding post sockets */}
      {[wire.start3D, wire.end3D].map((endPt, idx) => (
        <group key={idx} position={[endPt.x, endPt.y, endPt.z]}>
          <mesh position={[0, 0.012, 0]}>
            <cylinderGeometry args={[0.016, 0.014, 0.026, 12]} />
            <meshStandardMaterial color="#d4a23a" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.056, 0]} castShadow>
            <cylinderGeometry args={[0.024, 0.032, 0.078, 14]} />
            <meshStandardMaterial color={selected ? '#38bdf8' : wire.color} roughness={0.34} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.104, 0]}>
            <cylinderGeometry args={[0.018, 0.024, 0.028, 12]} />
            <meshStandardMaterial color="#181c22" roughness={0.48} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** Brief animated concentric reticle marking the new camera orbit pivot after double-click/focus */
const FocusPivotMarker: React.FC<{
  position: [number, number, number]
  verticalBoard?: boolean
  onDone: () => void
}> = ({ position, verticalBoard = false, onDone }) => {
  const ringRef = useRef<THREE.Mesh>(null)
  const matRef = useRef<THREE.MeshBasicMaterial>(null)
  const dotMatRef = useRef<THREE.MeshBasicMaterial>(null)
  const elapsedRef = useRef(0)
  const finishedRef = useRef(false)

  useFrame((_s, dt) => {
    if (finishedRef.current) return
    elapsedRef.current += Math.min(0.05, dt)
    const t = Math.min(1, elapsedRef.current / 1.15)
    if (ringRef.current) {
      ringRef.current.scale.setScalar(0.55 + t * 1.15)
    }
    const opacity = (1 - t) * 0.9
    if (matRef.current) matRef.current.opacity = opacity
    if (dotMatRef.current) dotMatRef.current.opacity = opacity
    if (t >= 1) {
      finishedRef.current = true
      onDone()
    }
  })

  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[0.04, 14, 14]} />
        <meshBasicMaterial ref={dotMatRef} color="#38bdf8" transparent opacity={0.9} depthTest={false} />
      </mesh>
      <mesh ref={ringRef} rotation={verticalBoard ? [0, 0, 0] : [-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.12, 0.165, 32]} />
        <meshBasicMaterial
          ref={matRef}
          color="#38bdf8"
          transparent
          opacity={0.9}
          side={THREE.DoubleSide}
          depthTest={false}
        />
      </mesh>
    </group>
  )
}

/** Breathing glowing 3D hook ring shown on all available parent hooks during drag */
const BreathingHookRing: React.FC<{
  position: [number, number, number]
  isActive: boolean
  label: string
}> = ({ position, isActive, label }) => {
  const ringRef = useRef<THREE.Mesh>(null)
  const coreRef = useRef<THREE.Mesh>(null)

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const pulse = 1 + 0.22 * Math.sin(t * 5.2)
    if (ringRef.current) {
      ringRef.current.scale.setScalar(isActive ? pulse * 1.25 : pulse)
    }
    if (coreRef.current) {
      coreRef.current.scale.setScalar(isActive ? 1.15 : 0.78)
    }
  })

  const color = isActive ? '#f59e0b' : '#38bdf8'

  return (
    <group position={position}>
      <mesh ref={coreRef}>
        <sphereGeometry args={[0.072, 16, 16]} />
        <meshBasicMaterial color={color} transparent opacity={isActive ? 0.92 : 0.5} />
      </mesh>
      <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.11, 0.165, 28]} />
        <meshBasicMaterial color={color} transparent opacity={isActive ? 0.95 : 0.75} side={THREE.DoubleSide} />
      </mesh>
      {isActive && (
        <Html position={[0, 0.26, 0]} center>
          <div className="px-2.5 py-1 rounded-xl bg-amber-500 text-white text-xs font-semibold shadow-lg whitespace-nowrap pointer-events-none">
            松手挂接至 {label}
          </div>
        </Html>
      )}
    </group>
  )
}

interface CameraBtnProps {
  active: boolean
  darkRoom: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
  title?: string
}

const CameraBtn: React.FC<CameraBtnProps> = ({ active, darkRoom, onClick, icon, label, title }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
      active
        ? 'bg-white text-[#3056d3] shadow-sm font-semibold'
        : darkRoom
          ? 'text-slate-300 hover:bg-white/10 hover:text-white'
          : 'text-slate-600 hover:bg-white/55 hover:text-slate-900'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
)
