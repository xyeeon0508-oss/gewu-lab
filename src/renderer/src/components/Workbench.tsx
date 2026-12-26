import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Circle, Group, Layer, Line, Rect, Stage, Text } from 'react-konva'
import type Konva from 'konva'
import { BookOpen, Crosshair, LocateFixed, Minus, Play, Plus, RotateCw } from 'lucide-react'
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
  findNearestHangSnap,
  getApparatusPorts,
  portToWorldPx
} from '@renderer/engines/mechanics/hanging'
import { collectCompositeGroupIds } from '@renderer/engines/mechanics'
import { PLAYABLE_PRESETS } from '@renderer/presets'
import { DRAG_MIME_TYPE } from './ApparatusDock'
import { getGlassPanelClass, getSubcardClass } from './glassTheme'
import { useFps } from './useFps'

const MIN_SCALE = 0.35
const MAX_SCALE = 2.5

interface WorkbenchProps {
  stageContainerRef?: React.RefObject<HTMLElement>
  onOpenHall: () => void
  onLoadPreset: (doc: SceneDocument, title: string) => void
}

export const Workbench: React.FC<WorkbenchProps> = ({
  stageContainerRef,
  onOpenHall,
  onLoadPreset
}) => {
  const internalRef = useRef<HTMLElement>(null)
  const containerRef = stageContainerRef ?? internalRef
  const stageRef = useRef<Konva.Stage | null>(null)
  const centeredOnceRef = useRef(false)

  const [size, setSize] = useState({ width: 1200, height: 800 })
  const [hoveredPort, setHoveredPort] = useState<{ label: string; x: number; y: number } | null>(
    null
  )
  const [wiringFrom, setWiringFrom] = useState<{ apparatusId: string; portId: string } | null>(null)
  const [wireCursor2D, setWireCursor2D] = useState<{ x: number; y: number } | null>(null)
  const [isPanning, setIsPanning] = useState(false)
  const panAnchorRef = useRef<{ clientX: number; clientY: number; vx: number; vy: number } | null>(
    null
  )

  const fps = useFps()
  const apparatus = useLabStore((s) => s.apparatus)
  const connections = useLabStore((s) => s.connections)
  const selectedId = useLabStore((s) => s.selectedId)
  const selectedConnectionId = useLabStore((s) => s.selectedConnectionId)
  const settings = useLabStore((s) => s.settings)
  const viewport = useLabStore((s) => s.viewport)
  const cameraCommand = useLabStore((s) => s.cameraCommand)

  const addApparatus = useLabStore((s) => s.addApparatus)
  const moveApparatus = useLabStore((s) => s.moveApparatus)
  const moveApparatusGroup = useLabStore((s) => s.moveApparatusGroup)
  const groupMoveMode = useLabStore((s) => s.groupMoveMode)
  const commitHistorySnapshot = useLabStore((s) => s.commitHistorySnapshot)
  const rotateApparatus = useLabStore((s) => s.rotateApparatus)
  const selectApparatus = useLabStore((s) => s.selectApparatus)
  const selectConnection = useLabStore((s) => s.selectConnection)
  const setViewport = useLabStore((s) => s.setViewport)
  const updateSettings = useLabStore((s) => s.updateSettings)
  const connectPorts = useLabStore((s) => s.connectPorts)
  const detachHangAtPosition = useLabStore((s) => s.detachHangAtPosition)
  const showToast = useLabStore((s) => s.showToast)

  const isFrontView = settings.view2DPlane === 'front'

  const physics = useScenePhysics()

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const updateSize = () => {
      const w = Math.max(320, el.clientWidth)
      const h = Math.max(240, el.clientHeight)
      setSize({ width: w, height: h })
      const cur = useLabStore.getState().viewport
      if (!centeredOnceRef.current && cur.x === 0 && cur.y === 0) {
        centeredOnceRef.current = true
        setViewport({
          x: Math.round(w / 2),
          y: Math.round(isFrontView ? h * 0.78 : h / 2),
          scale: cur.scale
        })
      }
    }
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [containerRef, setViewport, isFrontView])

  const resetToCenter = useCallback(
    (frontMode = isFrontView) => {
      setViewport({
        x: Math.round(size.width / 2),
        y: Math.round(frontMode ? size.height * 0.78 : size.height / 2),
        scale: 1
      })
    },
    [size.width, size.height, setViewport, isFrontView]
  )

  const focus2DPoint = useCallback(
    (worldX: number, worldStageY: number, minScale?: number) => {
      const curScale = useLabStore.getState().viewport.scale
      const nextScale = minScale ? Math.min(MAX_SCALE, Math.max(curScale, minScale)) : curScale
      setViewport({
        scale: Number(nextScale.toFixed(4)),
        x: Math.round(size.width / 2 - worldX * nextScale),
        y: Math.round(size.height / 2 - worldStageY * nextScale)
      })
    },
    [size.width, size.height, setViewport]
  )

  const focus2DApparatus = useCallback(
    (id: string) => {
      const item = apparatus.find((a) => a.id === id)
      if (!item) return
      const resolved = physics.hanging.byId[item.id]
      const rx = resolved ? resolved.x : item.x
      const ry = resolved ? resolved.y : item.y
      const rz = resolved ? resolved.z : item.z ?? 0
      const def = apparatusRegistry.get(item.type)
      const dims = getApparatusDimensions(def, item, physics.apparatusOutputs[item.id])
      const targetY = isFrontView ? -(rz + dims.heightZ * 0.5) : ry
      focus2DPoint(rx, targetY, 1.1)
    },
    [apparatus, physics, isFrontView, focus2DPoint]
  )

  useEffect(() => {
    if (!cameraCommand) return
    if (cameraCommand.kind === 'reset') {
      resetToCenter()
    } else if (cameraCommand.kind === 'focus-apparatus' && cameraCommand.apparatusId) {
      focus2DApparatus(cameraCommand.apparatusId)
    }
  }, [cameraCommand, resetToCenter, focus2DApparatus])

  const switch2DPlane = (plane: 'top' | 'front') => {
    updateSettings({ view2DPlane: plane })
    resetToCenter(plane === 'front')
  }

  const gridLines = useMemo(() => {
    const step = settings.gridSize
    const invScale = 1 / viewport.scale
    const startX = Math.floor((-viewport.x * invScale) / step) * step - step
    const endX = Math.ceil(((size.width - viewport.x) * invScale) / step) * step + step
    const startY = Math.floor((-viewport.y * invScale) / step) * step - step
    const endY = Math.ceil(((size.height - viewport.y) * invScale) / step) * step + step

    const minor: number[][] = []
    const major: number[][] = []
    const majorStep = step * 5

    for (let x = startX; x <= endX; x += step) {
      const target = Math.abs(x % majorStep) < 0.01 ? major : minor
      target.push([x, startY, x, endY])
    }
    for (let y = startY; y <= endY; y += step) {
      const target = Math.abs(y % majorStep) < 0.01 ? major : minor
      target.push([startX, y, endX, y])
    }
    return { minor, major, startX, endX }
  }, [size.width, size.height, viewport.x, viewport.y, viewport.scale, settings.gridSize])

  const handleWheel = useCallback(
    (e: Konva.KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault()
      const stage = stageRef.current
      if (!stage) return
      const pointer = stage.getPointerPosition()
      if (!pointer) return

      const oldScale = viewport.scale
      const zoomFactor = e.evt.deltaY < 0 ? 1.1 : 1 / 1.1
      const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, oldScale * zoomFactor))

      const mouseWorldX = (pointer.x - viewport.x) / oldScale
      const mouseWorldY = (pointer.y - viewport.y) / oldScale

      setViewport({
        scale: Number(nextScale.toFixed(4)),
        x: pointer.x - mouseWorldX * nextScale,
        y: pointer.y - mouseWorldY * nextScale
      })
    },
    [viewport, setViewport]
  )

  const handleStageMouseDown = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      const clickedEmpty = e.target === e.target.getStage()
      const isPanButton = e.evt.button === 1 || e.evt.button === 2

      if (clickedEmpty && !isPanButton) {
        selectApparatus(null)
        selectConnection(null)
        setWiringFrom(null)
        setWireCursor2D(null)
      }

      if (clickedEmpty || isPanButton) {
        setIsPanning(true)
        panAnchorRef.current = {
          clientX: e.evt.clientX,
          clientY: e.evt.clientY,
          vx: viewport.x,
          vy: viewport.y
        }
      }
    },
    [selectApparatus, selectConnection, viewport.x, viewport.y]
  )

  const handleStageDblClick = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (e.target !== e.target.getStage()) return
      const stage = stageRef.current
      const ptr = stage?.getPointerPosition()
      if (!ptr) return
      const wx = (ptr.x - viewport.x) / viewport.scale
      const wy = (ptr.y - viewport.y) / viewport.scale
      focus2DPoint(wx, wy)
    },
    [viewport.x, viewport.y, viewport.scale, focus2DPoint]
  )

  const handleStageMouseMove = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (wiringFrom) {
        const stage = stageRef.current
        const ptr = stage?.getPointerPosition()
        if (ptr) {
          setWireCursor2D({
            x: (ptr.x - viewport.x) / viewport.scale,
            y: (ptr.y - viewport.y) / viewport.scale
          })
        }
      }
      if (!isPanning || !panAnchorRef.current) return
      const dx = e.evt.clientX - panAnchorRef.current.clientX
      const dy = e.evt.clientY - panAnchorRef.current.clientY
      setViewport({
        ...viewport,
        x: panAnchorRef.current.vx + dx,
        y: panAnchorRef.current.vy + dy
      })
    },
    [wiringFrom, isPanning, viewport, setViewport]
  )

  const handleStageMouseUp = useCallback(() => {
    if (isPanning) {
      setIsPanning(false)
      panAnchorRef.current = null
    }
  }, [isPanning])

  const handleDragOver = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault()
    const type = e.dataTransfer.getData(DRAG_MIME_TYPE) || e.dataTransfer.getData('text/plain')
    if (!type || !apparatusRegistry.has(type)) return

    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const worldX = (e.clientX - rect.left - viewport.x) / viewport.scale
    const worldStageY = (e.clientY - rect.top - viewport.y) / viewport.scale

    const placed = isFrontView
      ? addApparatus(type, worldX, 0, Math.max(0, -worldStageY))
      : addApparatus(type, worldX, worldStageY, 0)

    if (!placed) return
    const state = useLabStore.getState()
    const sol = getSharedScenePhysics(state.apparatus, state.connections)
    const snap = findNearestHangSnap(
      placed,
      { x: placed.x, y: placed.y, z: placed.z },
      state.apparatus,
      state.connections,
      sol.hanging,
      95
    )
    if (snap) {
      connectPorts(
        snap.parentApparatusId,
        snap.parentPortId,
        placed.id,
        snap.childPortId,
        'mechanical'
      )
      showToast('已自动磁吸挂接', 'success')
    }
  }

  const zoomBy = (factor: number) => {
    const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, viewport.scale * factor))
    const cx = size.width / 2
    const cy = size.height / 2
    const wx = (cx - viewport.x) / viewport.scale
    const wy = (cy - viewport.y) / viewport.scale
    setViewport({
      scale: Number(nextScale.toFixed(4)),
      x: cx - wx * nextScale,
      y: cy - wy * nextScale
    })
  }

  // 2D curved electrical wires
  const electricalWires2D = useMemo(() => {
    return connections
      .filter((c) => c.type === 'electrical')
      .map((conn) => {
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
        const r1 = physics.hanging.byId[a1.id]
        const r2 = physics.hanging.byId[a2.id]
        const w1 = portToWorldPx(r1?.x ?? a1.x, r1?.y ?? a1.y, r1?.z ?? a1.z, a1.rotation, p1)
        const w2 = portToWorldPx(r2?.x ?? a2.x, r2?.y ?? a2.y, r2?.z ?? a2.z, a2.rotation, p2)

        const x1 = w1.x
        const y1 = isFrontView ? -w1.z : w1.y
        const x2 = w2.x
        const y2 = isFrontView ? -w2.z : w2.y
        const midX = (x1 + x2) / 2
        const midY = (y1 + y2) / 2 + Math.min(48, Math.hypot(x2 - x1, y2 - y1) * 0.14)
        return {
          id: conn.id,
          color: conn.color || '#dc2626',
          points: [x1, y1, midX, midY, x2, y2]
        }
      })
      .filter((w): w is NonNullable<typeof w> => Boolean(w))
  }, [connections, apparatus, physics, isFrontView])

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
  const glassClass = getGlassPanelClass(settings.glassStyle, dark)
  const subcardClass = getSubcardClass(dark)
  const minorGridColor = dark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(48, 86, 211, 0.08)'
  const majorGridColor = dark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(48, 86, 211, 0.16)'

  return (
    <main
      ref={containerRef}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 w-full h-full overflow-hidden gw-touch-canvas transition-colors duration-300 ${
        dark ? 'gw-ambient-darkroom' : 'gw-ambient-bg'
      } ${isPanning ? 'cursor-grabbing' : 'cursor-default'}`}
    >
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        x={viewport.x}
        y={viewport.y}
        scaleX={viewport.scale}
        scaleY={viewport.scale}
        onWheel={handleWheel}
        onMouseDown={handleStageMouseDown}
        onDblClick={handleStageDblClick}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        onMouseLeave={handleStageMouseUp}
      >
        <Layer listening={false}>
          {gridLines.minor.map((pts, idx) => (
            <Line
              key={`m-${idx}`}
              points={pts}
              stroke={minorGridColor}
              strokeWidth={1 / viewport.scale}
            />
          ))}
          {gridLines.major.map((pts, idx) => (
            <Line
              key={`M-${idx}`}
              points={pts}
              stroke={majorGridColor}
              strokeWidth={1.15 / viewport.scale}
            />
          ))}

          {isFrontView && (
            <Group>
              <Line
                points={[gridLines.startX, 0, gridLines.endX, 0]}
                stroke={dark ? '#38bdf8' : '#3056d3'}
                strokeWidth={2.5 / viewport.scale}
              />
              <Text
                x={-360}
                y={8}
                text="实验台面 (Z = 0 cm)"
                fontSize={11 / viewport.scale}
                fontStyle="bold"
                fill={dark ? '#94a3b8' : '#475569'}
              />
            </Group>
          )}
        </Layer>

        {/* Wires & Traced Optical Rays Layer */}
        <Layer>
          {!isFrontView &&
            physics.optics.map((laser) =>
              laser.segments.map((seg, idx) => (
                <Line
                  key={`${laser.laserId}-2d-${idx}`}
                  points={[seg.from.x, seg.from.y, seg.to.x, seg.to.y]}
                  stroke={seg.color}
                  strokeWidth={3}
                  shadowColor={seg.color}
                  shadowBlur={8}
                  listening={false}
                />
              ))
            )}

          {electricalWires2D.map((wire) => {
            const isSel = wire.id === selectedConnectionId
            return (
              <Line
                key={wire.id}
                points={wire.points}
                stroke={isSel ? '#38bdf8' : wire.color}
                strokeWidth={isSel ? 5 : 3.2}
                tension={0.45}
                lineCap="round"
                hitStrokeWidth={16}
                onClick={(e) => {
                  e.cancelBubble = true
                  selectConnection(wire.id)
                  showToast('已选中导线（按 Delete 键删除）', 'info')
                }}
              />
            )
          })}

          {/* Rubber-band preview wire in 2D */}
          {wiringFrom && wireCursor2D && (() => {
            const a1 = apparatus.find((a) => a.id === wiringFrom.apparatusId)
            const p1 = a1
              ? getApparatusPorts(a1, physics.apparatusOutputs[a1.id]).find(
                  (p) => p.id === wiringFrom.portId
                )
              : null
            if (!a1 || !p1) return null
            const r1 = physics.hanging.byId[a1.id]
            const w1 = portToWorldPx(r1?.x ?? a1.x, r1?.y ?? a1.y, r1?.z ?? a1.z, a1.rotation, p1)
            const x1 = w1.x
            const y1 = isFrontView ? -w1.z : w1.y
            return (
              <Line
                points={[x1, y1, wireCursor2D.x, wireCursor2D.y]}
                stroke="#f59e0b"
                strokeWidth={2.5}
                dash={[8, 5]}
                listening={false}
              />
            )
          })()}
        </Layer>

        <Layer>
          {apparatus.map((item) => {
            const def = apparatusRegistry.get(item.type)
            const resolved = physics.hanging.byId[item.id]
            const simOutput = physics.apparatusOutputs[item.id]
            const rx = resolved ? resolved.x : item.x
            const ry = resolved ? resolved.y : item.y
            const rz = resolved ? resolved.z : item.z ?? 0
            const isSelected = item.id === selectedId
            const isHung = Boolean(resolved?.parentConnectionId)

            const ports = getApparatusPorts(item, simOutput)
            const stageX = rx
            const stageY = isFrontView ? -rz : ry
            const dims = getApparatusDimensions(def, item, simOutput)
            const w = dims.width
            const h = isFrontView ? dims.heightZ + (resolved?.stretchPx ?? 0) : dims.height

            return (
              <Group
                key={item.id}
                x={stageX}
                y={stageY}
                rotation={isFrontView ? 0 : item.rotation}
                draggable={!item.locked}
                onMouseDown={(e) => {
                  if (e.evt.button === 1 || e.evt.button === 2) return
                  e.cancelBubble = true
                  selectApparatus(item.id)
                }}
                onDblClick={(e) => {
                  e.cancelBubble = true
                  focus2DApparatus(item.id)
                }}
                onDragStart={() => {
                  selectApparatus(item.id)
                  commitHistorySnapshot()
                  if (isHung && !groupMoveMode) {
                    detachHangAtPosition(item.id, rx, ry, rz, false)
                  }
                }}
                onDragMove={(e) => {
                  if (isFrontView && e.target.y() > 0) {
                    e.target.y(0)
                  }
                }}
                onDragEnd={(e) => {
                  const nx = e.target.x()
                  const nyStage = e.target.y()
                  const nextY = isFrontView ? ry : nyStage
                  const nextZ = isFrontView ? Math.max(0, -nyStage) : rz

                  const preState = useLabStore.getState()
                  const preSol = getSharedScenePhysics(preState.apparatus, preState.connections)
                  const groupIds = collectCompositeGroupIds(
                    item.id,
                    preState.apparatus,
                    preState.connections,
                    preSol.mounting,
                    preSol.hanging,
                    preState.groupMoveMode ? 'full-assembly' : 'children-only'
                  )
                  if (groupIds.length > 1) {
                    const dx = nx - rx
                    const dy = nextY - ry
                    const dz = nextZ - rz
                    const patches = groupIds
                      .map((gid) => {
                        const a = preState.apparatus.find((it) => it.id === gid)
                        return a
                          ? { id: gid, x: a.x + dx, y: a.y + dy, ...(isFrontView ? { z: a.z + dz } : {}) }
                          : null
                      })
                      .filter((u): u is { id: string; x: number; y: number; z?: number } => Boolean(u))
                    moveApparatusGroup(patches, false)
                    showToast(`已组合移动 ${groupIds.length} 件联动器材`, 'success')
                    return
                  }

                  moveApparatus(item.id, nx, nextY, false, nextZ, true)

                  const state = useLabStore.getState()
                  const sol = getSharedScenePhysics(state.apparatus, state.connections)
                  const snap = findNearestHangSnap(
                    item,
                    { x: nx, y: nextY, z: nextZ },
                    state.apparatus,
                    state.connections,
                    sol.hanging,
                    95
                  )
                  if (snap) {
                    connectPorts(
                      snap.parentApparatusId,
                      snap.parentPortId,
                      item.id,
                      snap.childPortId,
                      'mechanical',
                      undefined,
                      false
                    )
                    showToast('已磁吸挂接', 'success')
                  }
                }}
              >
                {isSelected && (
                  <Rect
                    x={-w / 2 - 8}
                    y={isFrontView ? -h - 8 : -h / 2 - 8}
                    width={w + 16}
                    height={h + 16}
                    cornerRadius={12}
                    stroke="#3056d3"
                    strokeWidth={2 / viewport.scale}
                    dash={[6 / viewport.scale, 4 / viewport.scale]}
                    fill="rgba(48, 86, 211, 0.06)"
                    listening={false}
                  />
                )}

                {isFrontView ? (
                  <FrontElevation2D
                    item={item}
                    heightPx={h}
                    widthPx={w}
                    darkRoom={dark}
                    simOutput={simOutput}
                  />
                ) : def ? (
                  def.renderKonva({
                    instance: item,
                    definition: def,
                    selected: isSelected,
                    schematicMode: settings.schematicMode,
                    darkRoom: dark,
                    projectionMode: settings.projectionMode,
                    simOutput
                  })
                ) : (
                  <Rect x={-40} y={-24} width={80} height={48} fill="#fee2e2" stroke="#ef4444" />
                )}

                {ports.map((port) => {
                  const isOrigin =
                    wiringFrom?.apparatusId === item.id && wiringFrom?.portId === port.id
                  const portColor = isOrigin
                    ? '#f59e0b'
                    : port.polarity === '+'
                      ? '#ef4444'
                      : port.polarity === '-'
                        ? '#1e293b'
                        : PORT_TYPE_COLOR[port.type]
                  const px = port.offsetX
                  const py = isFrontView ? -(port.offsetZ ?? 0) : port.offsetY
                  return (
                    <Group
                      key={port.id}
                      x={px}
                      y={py}
                      onMouseEnter={(e) => {
                        const pos = e.target.getAbsolutePosition()
                        setHoveredPort({
                          label: `${item.label || def?.name} · ${port.label}${port.type === 'electrical' ? '（点击连线）' : ''}`,
                          x: pos.x,
                          y: pos.y
                        })
                      }}
                      onMouseLeave={() => setHoveredPort(null)}
                      onMouseDown={(e) => {
                        if (port.type !== 'electrical') return
                        e.cancelBubble = true
                        if (!wiringFrom) {
                          setWiringFrom({ apparatusId: item.id, portId: port.id })
                        } else if (
                          wiringFrom.apparatusId === item.id &&
                          wiringFrom.portId === port.id
                        ) {
                          setWiringFrom(null)
                        } else {
                          connectPorts(
                            wiringFrom.apparatusId,
                            wiringFrom.portId,
                            item.id,
                            port.id,
                            'electrical',
                            port.polarity === '-' ? '#1e293b' : '#dc2626'
                          )
                          setWiringFrom(null)
                          showToast('已连接电学导线', 'success')
                        }
                      }}
                    >
                      <Circle radius={isOrigin ? 7.5 : 5.5} fill="#ffffff" stroke={portColor} strokeWidth={2.2} />
                      <Circle radius={2.4} fill={portColor} />
                    </Group>
                  )
                })}

                <Text
                  x={-w / 2 - 24}
                  y={isFrontView ? 8 : h / 2 + 10}
                  width={w + 48}
                  align="center"
                  text={
                    !isFrontView && rz > 0
                      ? `${item.label || def?.name} (Z=${(rz / 10).toFixed(0)}cm)`
                      : item.label || def?.name || item.type
                  }
                  fontSize={settings.projectionMode ? 14 : 11}
                  fontStyle={isSelected ? 'bold' : 'normal'}
                  fill={dark ? '#e2e8f0' : '#1c2333'}
                  listening={false}
                />
              </Group>
            )
          })}
        </Layer>
      </Stage>

      {/* First-Screen Experiment Quick Entry Card (Empty Bench) */}
      {apparatus.length === 0 && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-10 px-6">
          <div
            className={`pointer-events-auto max-w-2xl w-full rounded-[22px] p-6 ${glassClass} ${
              dark ? 'text-slate-100' : 'text-[#1c2333]'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight">
                  2D {isFrontView ? '正视立面 (XZ)' : '俯视平面 / 原理图 (XY)'}
                </h2>
                <p className={`text-xs mt-1 ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                  一键加载实验预设，或点击顶部切回 3D 立体实验台
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenHall}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3056d3] hover:bg-[#2546b8] text-white text-xs font-semibold shadow-md shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>21 个必做实验大厅</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
              {PLAYABLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onLoadPreset(preset.document, preset.title)}
                  className={`text-left rounded-2xl p-3.5 transition-all hover:-translate-y-0.5 ${subcardClass} ${
                    dark ? 'hover:bg-white/14' : 'hover:bg-white/80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold text-[#3056d3]">
                      {preset.module} · {preset.discipline}
                    </span>
                    <Play className="w-3.5 h-3.5 text-[#3056d3]" />
                  </div>
                  <div className="text-[13px] font-semibold mt-1.5">{preset.title}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Port Hover Tooltip */}
      {hoveredPort && (
        <div
          className="pointer-events-none fixed z-30 px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-[11px] font-medium shadow-lg whitespace-nowrap"
          style={{ left: hoveredPort.x + 12, top: hoveredPort.y - 28 }}
        >
          {hoveredPort.label}
        </div>
      )}

      {/* Classroom Projection HUD */}
      {settings.projectionMode && hudEntries.length > 0 && (
        <div className="fixed top-20 right-[304px] z-20 flex flex-col gap-2.5 max-w-sm pointer-events-none">
          {hudEntries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-2xl bg-slate-950/85 text-white border border-white/25 shadow-2xl px-4 py-3 backdrop-blur-md"
            >
              <div className="text-xs font-semibold text-sky-300 tracking-wide mb-1.5">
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

      {/* Bottom Floating Glass Pill */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-2xl px-2.5 py-1.5 text-xs ${glassClass} ${
          dark ? 'text-slate-100' : 'text-slate-700'
        }`}
      >
        <div className={dark ? 'gw-seg gw-seg-dark' : 'gw-seg'}>
          <button
            type="button"
            onClick={() => switch2DPlane('top')}
            className={`px-2 py-0.5 rounded-lg text-[11px] font-medium transition-all ${
              !isFrontView
                ? 'bg-white text-[#3056d3] shadow-sm font-semibold'
                : dark
                  ? 'text-slate-300'
                  : 'text-slate-600'
            }`}
          >
            俯视 XY
          </button>
          <button
            type="button"
            onClick={() => switch2DPlane('front')}
            className={`px-2 py-0.5 rounded-lg text-[11px] font-medium transition-all ${
              isFrontView
                ? 'bg-white text-[#3056d3] shadow-sm font-semibold'
                : dark
                  ? 'text-slate-300'
                  : 'text-slate-600'
            }`}
          >
            正视 XZ
          </button>
        </div>

        <div className={`h-3.5 w-px mx-0.5 ${dark ? 'bg-white/20' : 'bg-slate-400/35'}`} />

        <button
          type="button"
          onClick={() => zoomBy(1 / 1.15)}
          className={`p-1 rounded-lg ${dark ? 'hover:bg-white/12' : 'hover:bg-white/60'}`}
          title="缩小"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="font-mono w-10 text-center font-medium">
          {Math.round(viewport.scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomBy(1.15)}
          className={`p-1 rounded-lg ${dark ? 'hover:bg-white/12' : 'hover:bg-white/60'}`}
          title="放大"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => resetToCenter()}
          className={`p-1 rounded-lg ${dark ? 'hover:bg-white/12' : 'hover:bg-white/60'}`}
          title="居中复位"
        >
          <LocateFixed className="w-3.5 h-3.5" />
        </button>

        <span
          className={`text-[10.5px] font-mono px-1.5 py-0.5 rounded-lg ${
            fps >= 45
              ? dark
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-emerald-500/12 text-emerald-700'
              : 'bg-amber-500/20 text-amber-600'
          }`}
        >
          {fps} FPS
        </span>

        {selectedId && (
          <button
            type="button"
            onClick={() => focus2DApparatus(selectedId)}
            className={`flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-medium ${
              dark ? 'hover:bg-white/12 text-sky-300' : 'hover:bg-white/60 text-[#3056d3]'
            }`}
            title="将选中器材设为画面中心 (C)"
          >
            <Crosshair className="w-3 h-3" />
            <span>聚焦</span>
          </button>
        )}

        {selectedId && !isFrontView && (
          <button
            type="button"
            onClick={() => rotateApparatus(selectedId, 90)}
            className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#3056d3] text-white hover:bg-[#2546b8] text-[11px] font-medium"
            title="旋转选中器材 90° (R)"
          >
            <RotateCw className="w-3 h-3" />
            <span>90°</span>
          </button>
        )}
      </div>
    </main>
  )
}

const FrontElevation2D: React.FC<{
  item: ApparatusInstance
  widthPx: number
  heightPx: number
  darkRoom: boolean
  simOutput?: Record<string, unknown>
}> = ({ item, widthPx, heightPx, darkRoom, simOutput }) => {
  const stroke = darkRoom ? '#e2e8f0' : '#1e293b'

  if (item.type === 'retort-stand') {
    const clampZ = Number(item.params.clampHeightCm ?? 44) * 10
    return (
      <Group>
        <Rect x={-100} y={-18} width={200} height={18} cornerRadius={3} fill="#334155" stroke={stroke} strokeWidth={1.5} />
        <Rect x={-73} y={-540} width={10} height={522} fill="#cbd5e1" stroke="#64748b" strokeWidth={1} />
        <Rect x={-80} y={-clampZ - 12} width={24} height={24} cornerRadius={3} fill="#1e293b" />
        <Line points={[-68, -clampZ, 68, -clampZ]} stroke="#94a3b8" strokeWidth={6} lineCap="round" />
        <Line points={[68, -clampZ, 68, -clampZ + 12]} stroke="#f59e0b" strokeWidth={3} />
      </Group>
    )
  }

  if (item.type === 'coil-spring') {
    const len = Number(item.params.lengthCm ?? 12) * 10 + Number(simOutput?.stretchPx ?? 0)
    const pts: number[] = [0, 0, 0, -14]
    const coils = 10
    const span = Math.max(24, len - 28)
    for (let i = 0; i <= coils * 2; i++) {
      const y = -14 - (i / (coils * 2)) * span
      const x = i % 2 === 0 ? -9 : 9
      pts.push(x, y)
    }
    pts.push(0, -len + 14, 0, -len)
    return <Line points={pts} stroke={darkRoom ? '#93c5fd' : '#334155'} strokeWidth={2.5} lineJoin="round" />
  }

  if (item.type === 'spring-scale') {
    const f = Number(simOutput?.tensionN ?? 0)
    const stretch = Number(simOutput?.stretchPx ?? 0)
    return (
      <Group>
        <Line points={[0, -4, 0, -24 - stretch]} stroke="#94a3b8" strokeWidth={2.5} />
        <Rect
          x={-16}
          y={-172 - stretch}
          width={32}
          height={148}
          cornerRadius={6}
          fill="#2563eb"
          stroke="#1e3a8a"
          strokeWidth={1.5}
        />
        <Rect x={-11} y={-162 - stretch} width={22} height={126} cornerRadius={3} fill="#f8fafc" />
        <Text
          x={-30}
          y={-105 - stretch}
          width={60}
          align="center"
          text={`${f.toFixed(2)}N`}
          fontSize={10}
          fontStyle="bold"
          fill="#dc2626"
        />
      </Group>
    )
  }

  if (item.type === 'hooked-weight') {
    const g = Number(item.params.massGrams ?? 50)
    const bw = g >= 500 ? 44 : g >= 200 ? 38 : g >= 100 ? 33 : 28
    const bh = g >= 500 ? 50 : g >= 200 ? 42 : g >= 100 ? 36 : 30
    return (
      <Group>
        <Line points={[0, -4, 0, -10]} stroke="#94a3b8" strokeWidth={2} />
        <Rect x={-bw / 2} y={-10 - bh} width={bw} height={bh} cornerRadius={4} fill="#cbd5e1" stroke="#475569" strokeWidth={1.5} />
        <Line points={[0, -10 - bh, 0, -22 - bh]} stroke="#94a3b8" strokeWidth={2} />
        <Text x={-22} y={-10 - bh / 2 - 5} width={44} align="center" text={`${g}g`} fontSize={9.5} fontStyle="bold" fill="#0f172a" />
      </Group>
    )
  }

  return (
    <Group>
      <Rect
        x={-widthPx / 2}
        y={-heightPx}
        width={widthPx}
        height={heightPx}
        cornerRadius={6}
        fill={darkRoom ? 'rgba(51,65,85,0.8)' : 'rgba(226,232,240,0.9)'}
        stroke={stroke}
        strokeWidth={1.5}
      />
    </Group>
  )
}
