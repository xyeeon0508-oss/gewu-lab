import React, { useEffect, useMemo, useState } from 'react'
import {
  Anchor,
  ArrowDownToLine,
  Cable,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Crosshair,
  Link2Off,
  Lock,
  Plug,
  RotateCw,
  Scissors,
  Trash2,
  Unlock,
  ZoomIn
} from 'lucide-react'
import {
  CATEGORY_LIST,
  PORT_TYPE_COLOR,
  type ParamSchemaItem,
  type ParamValue
} from '@renderer/core/types'
import { apparatusRegistry } from '@renderer/core/registry'
import { useLabStore } from '@renderer/store/useLabStore'
import { useScenePhysics } from '@renderer/engines/useScenePhysics'
import {
  findNearestHangParentAny,
  getApparatusPorts
} from '@renderer/engines/mechanics/hanging'
import { getSurfaceFloorZPx } from '@renderer/engines/mechanics/dynamics'
import { getGlassPanelClass, getSubcardClass } from './glassTheme'
import { supportsPrecisionView } from './PrecisionInstrumentModal'
import { togglePaperTapeDetach } from './Workbench3D'

const PORT_TYPE_LABEL: Record<string, string> = {
  electrical: '电学接线柱',
  mechanical: '力学挂接点',
  optical: '光学接口',
  thermal: '热学传感口',
  signal: '测量定位口'
}

export const InspectorPanel: React.FC<{ onOpenPrecision?: (id: string) => void }> = ({
  onOpenPrecision
}) => {
  // Default collapsed so the 3D/2D bench starts uncluttered; auto-expands when selecting an apparatus or wire!
  const [expanded, setExpanded] = useState(false)

  const meta = useLabStore((s) => s.meta)
  const fileName = useLabStore((s) => s.fileName)
  const apparatus = useLabStore((s) => s.apparatus)
  const connections = useLabStore((s) => s.connections)
  const selectedId = useLabStore((s) => s.selectedId)
  const selectedConnectionId = useLabStore((s) => s.selectedConnectionId)
  const settings = useLabStore((s) => s.settings)

  const setTitle = useLabStore((s) => s.setTitle)
  const updateApparatusParam = useLabStore((s) => s.updateApparatusParam)
  const updateApparatusProps = useLabStore((s) => s.updateApparatusProps)
  const setApparatusZ = useLabStore((s) => s.setApparatusZ)
  const toggleApparatusFloating = useLabStore((s) => s.toggleApparatusFloating)
  const commitHistorySnapshot = useLabStore((s) => s.commitHistorySnapshot)
  const rotateApparatus = useLabStore((s) => s.rotateApparatus)
  const duplicateApparatus = useLabStore((s) => s.duplicateApparatus)
  const removeApparatus = useLabStore((s) => s.removeApparatus)
  const connectPorts = useLabStore((s) => s.connectPorts)
  const disconnectHangParent = useLabStore((s) => s.disconnectHangParent)
  const removeConnection = useLabStore((s) => s.removeConnection)
  const requestFocusApparatus = useLabStore((s) => s.requestFocusApparatus)
  const showToast = useLabStore((s) => s.showToast)

  const physics = useScenePhysics()

  // Auto-open Inspector on desktop/wide whiteboard; on compact tablets (<1100px) keep canvas unobstructed (bottom touch bar handles quick actions)
  useEffect(() => {
    if ((selectedId || selectedConnectionId) && (typeof window === 'undefined' || window.innerWidth >= 1100)) {
      setExpanded(true)
    }
  }, [selectedId, selectedConnectionId])

  const dark = settings.darkRoom
  const glassClass = getGlassPanelClass(settings.glassStyle, dark)
  const subcardClass = getSubcardClass(dark)
  const borderClass = dark ? 'border-white/12' : 'border-white/45'
  const mutedClass = dark ? 'text-slate-300' : 'text-slate-700'
  const inputClass = dark
    ? 'bg-white/10 border-white/15 text-white focus:border-sky-400/60'
    : 'bg-white/60 border-white/65 text-slate-800 focus:bg-white/90 focus:border-[#3056d3]/50'

  const selected = apparatus.find((item) => item.id === selectedId) ?? null
  const selectedConnection = connections.find((c) => c.id === selectedConnectionId) ?? null
  const definition = selected ? apparatusRegistry.get(selected.type) : undefined
  const resolved = selected ? physics.hanging.byId[selected.id] : undefined

  const nearestHook = useMemo(() => {
    if (!selected || resolved?.parentConnectionId) return null
    return findNearestHangParentAny(selected, apparatus, connections, physics.hanging)
  }, [selected, resolved?.parentConnectionId, apparatus, connections, physics.hanging])

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        title="展开右侧属性面板"
        className={`fixed right-3 top-[78px] z-20 px-2.5 py-3 rounded-[16px] flex flex-col items-center gap-1.5 text-xs font-medium transition-all ${glassClass} ${
          dark ? 'text-slate-100 hover:bg-white/15' : 'text-slate-800 hover:bg-white/65'
        }`}
      >
        <ChevronLeft className="w-4 h-4" />
        <span className="[writing-mode:vertical-rl] tracking-widest text-xs">属性</span>
      </button>
    )
  }

  /* Selected Electrical Wire Inspector */
  if (selectedConnection) {
    const fromApp = apparatus.find((a) => a.id === selectedConnection.fromApparatusId)
    const toApp = apparatus.find((a) => a.id === selectedConnection.toApparatusId)
    return (
      <aside
        className={`fixed right-3 top-[78px] w-[280px] z-20 rounded-[18px] flex flex-col overflow-hidden transition-all ${glassClass} ${
          dark ? 'text-slate-100' : 'text-[#1c2333]'
        }`}
      >
        <div className={`px-4 py-3 border-b flex items-center justify-between ${borderClass}`}>
          <div className="flex items-center gap-2">
            <Cable className="w-4 h-4 text-[#3056d3]" />
            <span className="text-sm font-semibold">导线属性</span>
          </div>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className={`p-1 rounded-lg ${dark ? 'hover:bg-white/12' : 'hover:bg-white/60'}`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className={`rounded-2xl p-3 space-y-2 text-xs ${subcardClass}`}>
            <div className="flex justify-between">
              <span className={mutedClass}>起点</span>
              <span className="font-semibold">
                {fromApp?.label ?? selectedConnection.fromApparatusId} · {selectedConnection.fromPortId}
              </span>
            </div>
            <div className="flex justify-between">
              <span className={mutedClass}>终点</span>
              <span className="font-semibold">
                {toApp?.label ?? selectedConnection.toApparatusId} · {selectedConnection.toPortId}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              removeConnection(selectedConnection.id)
              showToast('已删除导线（按 Ctrl+Z 可撤销）', 'info')
            }}
            className="w-full py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>删除导线 (Delete)</span>
          </button>
        </div>
      </aside>
    )
  }

  /* Scene Overview when Expanded with No Selection */
  if (!selected) {
    return (
      <aside
        className={`fixed right-3 top-[78px] bottom-4 w-[280px] z-20 rounded-[18px] flex flex-col overflow-hidden transition-all ${glassClass} ${
          dark ? 'text-slate-100' : 'text-[#1c2333]'
        }`}
      >
        <div className={`px-4 py-3 border-b flex items-center justify-between ${borderClass}`}>
          <span className="text-sm font-semibold tracking-wide">实验台概览</span>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            title="收起属性面板"
            className={`p-1 rounded-lg transition-colors ${
              dark ? 'text-slate-300 hover:bg-white/12' : 'text-slate-500 hover:bg-white/60'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          <section className="space-y-1.5">
            <label className={`block text-xs font-medium ${mutedClass}`}>实验名称</label>
            <input
              type="text"
              value={meta.title}
              onChange={(e) => setTitle(e.target.value)}
              className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none transition-colors ${inputClass}`}
            />
            {fileName && (
              <div className={`text-[11px] truncate ${mutedClass}`} title={fileName}>
                存档：{fileName}
              </div>
            )}
          </section>

          <section className={`rounded-2xl p-3 space-y-2 text-xs ${subcardClass}`}>
            <div className="flex justify-between">
              <span className={mutedClass}>实验桌尺寸</span>
              <span className="font-mono font-semibold">160 × 95 × 78 cm</span>
            </div>
            <div className="flex justify-between">
              <span className={mutedClass}>台面器材</span>
              <span className="font-mono font-semibold">{apparatus.length}</span>
            </div>
            <div className="flex justify-between">
              <span className={mutedClass}>挂接 / 导线</span>
              <span className="font-mono font-semibold">{connections.length}</span>
            </div>
          </section>

          <section className={`space-y-1.5 text-xs ${mutedClass}`}>
            <div className="font-semibold mb-1">交互速查</div>
            <ShortcutRow dark={dark} keys="右键/中键拖动" desc="自由平移画面中心" />
            <ShortcutRow dark={dark} keys="双击仪器/桌面" desc="以该处为旋转中心" />
            <ShortcutRow dark={dark} keys="按 C / Home" desc="聚焦器材 / 复位视角" />
            <ShortcutRow dark={dark} keys="按 F 键" desc="开启/关闭空中悬停" />
            <ShortcutRow dark={dark} keys="Shift + 拖动" desc="垂直调节 Z 高度" />
            <ShortcutRow dark={dark} keys="点两接线柱" desc="拉出导线连接" />
            <ShortcutRow dark={dark} keys="Delete" desc="删除器材或导线" />
          </section>
        </div>
      </aside>
    )
  }

  const catMeta = definition ? CATEGORY_LIST.find((c) => c.id === definition.category) : undefined
  const simOutput = physics.apparatusOutputs[selected.id]
  const readouts = definition?.getReadout ? definition.getReadout(selected, simOutput) : []
  const ports = getApparatusPorts(selected, simOutput)
  const parentItem = resolved?.parentApparatusId
    ? apparatus.find((a) => a.id === resolved.parentApparatusId)
    : null

  const curXCm = Number(((resolved?.x ?? selected.x) / 10).toFixed(1))
  const curYCm = Number(((resolved?.y ?? selected.y) / 10).toFixed(1))
  const curZCm = Number(((resolved?.z ?? selected.z ?? 0) / 10).toFixed(1))
  const curFloorZPx = getSurfaceFloorZPx(resolved?.x ?? selected.x, resolved?.y ?? selected.y)
  const curFloorCm = curFloorZPx / 10

  return (
    <aside
      className={`fixed right-3 top-[78px] bottom-4 w-[286px] z-20 rounded-[18px] flex flex-col overflow-hidden transition-all ${glassClass} ${
        dark ? 'text-slate-100' : 'text-[#1c2333]'
      }`}
    >
      {/* Selected Apparatus Header */}
      <div className={`p-3.5 border-b space-y-2.5 ${borderClass}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold truncate">
                {definition?.name ?? selected.type}
              </h2>
              {catMeta && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${
                    dark ? 'bg-white/10 text-slate-200' : 'bg-[#3056d3]/10 text-[#3056d3]'
                  }`}
                >
                  {catMeta.shortLabel}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => requestFocusApparatus(selected.id)}
              className={`p-1.5 rounded-xl transition-colors ${
                dark ? 'hover:bg-white/12 text-sky-300' : 'hover:bg-white/60 text-[#3056d3]'
              }`}
              title="将此器材设为画面中心 (C)"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateApparatusProps(selected.id, { locked: !selected.locked })}
              className={`p-1.5 rounded-xl transition-colors ${
                selected.locked
                  ? 'bg-amber-500/20 text-amber-600'
                  : dark
                    ? 'hover:bg-white/12 text-slate-300'
                    : 'hover:bg-white/60 text-slate-600'
              }`}
              title={selected.locked ? '解锁位置（锁定可保持悬空）' : '锁定位置（可固定悬空高度）'}
            >
              {selected.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className={`p-1.5 rounded-xl transition-colors ${
                dark ? 'hover:bg-white/12 text-slate-300' : 'hover:bg-white/60 text-slate-600'
              }`}
              title="收起属性面板"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={selected.locked}
            onClick={() => rotateApparatus(selected.id, 90)}
            className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl text-xs font-medium transition-colors disabled:opacity-35 ${
              dark
                ? 'bg-white/10 hover:bg-white/18 text-slate-100'
                : 'bg-white/60 hover:bg-white/85 text-slate-700'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>旋转</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const next = toggleApparatusFloating(selected.id)
              showToast(
                next ? '已开启空中悬停：松手将保持当前高度且仍可自由拖动 (F)' : '已关闭悬停：离台物体将受重力自然回落',
                'info'
              )
            }}
            className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              selected.floating
                ? 'bg-cyan-500 text-white shadow-sm hover:bg-cyan-600'
                : dark
                  ? 'bg-white/10 hover:bg-white/18 text-slate-100'
                  : 'bg-white/60 hover:bg-white/85 text-slate-700'
            }`}
            title="开启后不受重力坠落，可自由在空中悬停摆放 (快捷键 F)"
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>{selected.floating ? '悬停中' : '悬停'}</span>
          </button>
          <button
            type="button"
            onClick={() => duplicateApparatus(selected.id)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
              dark
                ? 'bg-white/10 hover:bg-white/18 text-slate-100'
                : 'bg-white/60 hover:bg-white/85 text-slate-700'
            }`}
            title="复制器材"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => removeApparatus(selected.id)}
            className="px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-500 text-xs font-medium transition-colors"
            title="删除器材 (Delete)"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* Live Readouts Card */}
        {readouts.length > 0 && (
          <section className={`rounded-2xl p-3 ${subcardClass}`}>
            <div className={`text-[11px] font-medium mb-2 ${mutedClass}`}>实时物理示数</div>
            <div className="grid grid-cols-2 gap-2.5">
              {readouts.map((r) => (
                <div key={r.label}>
                  <div className={`text-[11px] ${mutedClass}`}>{r.label}</div>
                  <div className="flex items-baseline gap-1">
                    <span
                      className={`text-base font-mono font-bold ${
                        r.tone === 'danger'
                          ? 'text-red-500'
                          : r.tone === 'accent'
                            ? 'text-[#3056d3]'
                            : ''
                      }`}
                    >
                      {r.value}
                    </span>
                    {r.unit && <span className={`text-xs font-mono ${mutedClass}`}>{r.unit}</span>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* One-Click High-Precision Magnified Measurement Bench */}
        {onOpenPrecision && supportsPrecisionView(selected.type) && (
          <button
            type="button"
            onClick={() => onOpenPrecision(selected.id)}
            className="w-full py-2 px-3 rounded-2xl bg-[#3056d3] hover:bg-[#2546b8] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span>打开高清放大测量 / 读数台</span>
          </button>
        )}

        {/* One-Click Paper-Tape Detach / Re-thread Workflow */}
        {selected.type === 'paper-tape' && (
          <button
            type="button"
            onClick={() => togglePaperTapeDetach(selected.id)}
            className={`w-full py-2 px-3 rounded-2xl text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-colors ${
              selected.params.detached
                ? 'bg-emerald-500 hover:bg-emerald-600'
                : 'bg-amber-500 hover:bg-amber-600'
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>
              {selected.params.detached
                ? '重新穿入打点计时器'
                : '取出纸带（保留全部点迹去测量）'}
            </span>
          </button>
        )}

        {/* Hanging Status OR One-Click "挂到最近挂钩" */}
        {parentItem ? (
          <section className="rounded-2xl p-2.5 bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-2">
            <div className="text-xs min-w-0">
              <div className="text-[11px] text-amber-700 font-medium">已悬挂于</div>
              <div className="font-semibold truncate">{parentItem.label}</div>
            </div>
            <button
              type="button"
              onClick={() => disconnectHangParent(selected.id)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500 text-white hover:bg-amber-600 text-xs font-medium shrink-0"
            >
              <Link2Off className="w-3.5 h-3.5" />
              <span>脱钩</span>
            </button>
          </section>
        ) : nearestHook ? (
          <button
            type="button"
            onClick={() => {
              connectPorts(
                nearestHook.parentApparatusId,
                nearestHook.parentPortId,
                selected.id,
                nearestHook.childPortId,
                'mechanical'
              )
              showToast(`已挂接至 ${nearestHook.parentName} · ${nearestHook.portLabel}`, 'success')
            }}
            className="w-full py-2 px-3 rounded-2xl bg-[#3056d3] hover:bg-[#2546b8] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
          >
            <Anchor className="w-3.5 h-3.5" />
            <span className="truncate">挂到最近挂钩（{nearestHook.parentName}）</span>
          </button>
        ) : null}

        {/* Dynamic Physics Parameters */}
        {definition && definition.paramSchema.length > 0 && (
          <section className="space-y-2">
            <div className={`text-xs font-medium ${mutedClass}`}>物理参数</div>
            <div className={`space-y-3.5 rounded-2xl p-3 ${subcardClass}`}>
              {definition.paramSchema.map((schema) => (
                <ParamField
                  key={schema.key}
                  dark={dark}
                  schema={schema}
                  value={selected.params[schema.key] ?? definition.defaultParams[schema.key]}
                  onStartSlide={commitHistorySnapshot}
                  onChange={(val, recordHistory) =>
                    updateApparatusParam(selected.id, schema.key, val, recordHistory)
                  }
                />
              ))}
            </div>
          </section>
        )}

        {/* True 3D Coordinates */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${mutedClass}`}>三维坐标 (cm)</span>
            {curZCm > curFloorCm + 0.1 && !parentItem && !selected.locked && (
              <button
                type="button"
                onClick={() => setApparatusZ(selected.id, curFloorZPx, true)}
                className="flex items-center gap-1 text-xs text-[#3056d3] hover:underline font-medium"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                <span>{curFloorZPx < 0 ? '落至地面' : '落回桌面'}</span>
              </button>
            )}
          </div>

          <div className={`rounded-2xl p-3 space-y-2.5 ${subcardClass}`}>
            <div className="grid grid-cols-3 gap-2">
              <NumberBox
                dark={dark}
                label="X 左右"
                value={curXCm}
                disabled={selected.locked || Boolean(parentItem)}
                onChange={(cm) => updateApparatusProps(selected.id, { x: cm * 10 })}
              />
              <NumberBox
                dark={dark}
                label="Y 前后"
                value={curYCm}
                disabled={selected.locked || Boolean(parentItem)}
                onChange={(cm) => updateApparatusProps(selected.id, { y: cm * 10 })}
              />
              <NumberBox
                dark={dark}
                label="Z 高度"
                value={curZCm}
                disabled={selected.locked || Boolean(parentItem)}
                onChange={(cm) => setApparatusZ(selected.id, cm * 10, true, false)}
              />
            </div>

            {!parentItem && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className={mutedClass}>
                    Z 轴高度{selected.floating ? '（悬停固定）' : '（拖动自动开启悬停）'}
                  </span>
                  <span className="font-mono font-semibold text-[#3056d3]">{curZCm.toFixed(1)} cm</span>
                </div>
                <input
                  type="range"
                  min={curFloorCm}
                  max={55}
                  step={0.5}
                  disabled={selected.locked}
                  value={curZCm}
                  onPointerDown={() => commitHistorySnapshot()}
                  onChange={(e) => {
                    const nextZPx = parseFloat(e.target.value) * 10
                    if (nextZPx > curFloorZPx && !selected.floating) {
                      updateApparatusProps(selected.id, { floating: true, z: nextZPx })
                    } else {
                      setApparatusZ(selected.id, nextZPx, false, false)
                    }
                  }}
                  className="w-full accent-[#3056d3] h-1.5 bg-slate-400/30 rounded-lg cursor-pointer"
                />
              </div>
            )}

            <NumberBox
              dark={dark}
              label="水平旋转角 (°)"
              value={Math.round(selected.rotation)}
              disabled={selected.locked}
              onChange={(rotation) =>
                updateApparatusProps(selected.id, { rotation: ((rotation % 360) + 360) % 360 })
              }
            />
          </div>
        </section>

        {/* Custom Label & Ports */}
        <section className="space-y-1.5">
          <label className={`block text-xs font-medium ${mutedClass}`}>器材标签</label>
          <input
            type="text"
            value={selected.label ?? ''}
            onChange={(e) => updateApparatusProps(selected.id, { label: e.target.value })}
            className={`w-full px-3 py-1.5 text-xs rounded-xl border focus:outline-none ${inputClass}`}
          />
        </section>

        {ports.length > 0 && (
          <section className="space-y-2">
            <div className={`text-xs font-medium flex items-center gap-1.5 ${mutedClass}`}>
              <Plug className="w-3.5 h-3.5" />
              <span>物理接口 ({ports.length})</span>
            </div>
            <div className="space-y-1.5">
              {ports.map((port) => (
                <div
                  key={port.id}
                  className={`flex items-center justify-between px-3 py-1.5 rounded-xl text-xs ${subcardClass}`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          port.polarity === '+'
                            ? '#ef4444'
                            : port.polarity === '-'
                              ? '#1e293b'
                              : PORT_TYPE_COLOR[port.type]
                      }}
                    />
                    <span className="font-medium">{port.label}</span>
                  </div>
                  <span className={`text-[11px] ${mutedClass}`}>
                    {PORT_TYPE_LABEL[port.type] ?? port.type}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  )
}

interface ParamFieldProps {
  dark: boolean
  schema: ParamSchemaItem
  value: ParamValue
  onStartSlide: () => void
  onChange: (value: ParamValue, recordHistory?: boolean) => void
}

const ParamField: React.FC<ParamFieldProps> = ({
  dark,
  schema,
  value,
  onStartSlide,
  onChange
}) => {
  const fieldInput = dark
    ? 'bg-white/10 border-white/15 text-white focus:border-sky-400/60'
    : 'bg-white/75 border-white/70 text-slate-800 focus:bg-white focus:border-[#3056d3]/50'
  const unitCls = dark ? 'text-slate-400' : 'text-slate-500'

  switch (schema.kind) {
    case 'slider': {
      const numVal = typeof value === 'number' ? value : Number(value) || schema.min
      return (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium">{schema.label}</label>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={schema.min}
                max={schema.max}
                step={schema.step}
                value={numVal}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value)
                  if (!Number.isNaN(parsed)) {
                    onChange(Math.min(schema.max, Math.max(schema.min, parsed)), true)
                  }
                }}
                className={`w-16 px-1.5 py-0.5 text-right font-mono text-xs border rounded-lg focus:outline-none ${fieldInput}`}
              />
              {schema.unit && <span className={`text-[11px] font-mono ${unitCls}`}>{schema.unit}</span>}
            </div>
          </div>
          <input
            type="range"
            min={schema.min}
            max={schema.max}
            step={schema.step}
            value={numVal}
            onPointerDown={onStartSlide}
            onChange={(e) => onChange(parseFloat(e.target.value), false)}
            className="w-full accent-[#3056d3] h-1.5 bg-slate-400/30 rounded-lg cursor-pointer"
          />
        </div>
      )
    }

    case 'number': {
      const numVal = typeof value === 'number' ? value : Number(value) || 0
      return (
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium">{schema.label}</label>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={schema.min}
              max={schema.max}
              step={schema.step ?? 0.1}
              value={numVal}
              onChange={(e) => {
                const parsed = parseFloat(e.target.value)
                if (!Number.isNaN(parsed)) onChange(parsed, true)
              }}
              className={`w-20 px-2 py-1 text-right font-mono text-xs border rounded-lg focus:outline-none ${fieldInput}`}
            />
            {schema.unit && <span className={`text-[11px] font-mono ${unitCls}`}>{schema.unit}</span>}
          </div>
        </div>
      )
    }

    case 'select': {
      const strVal = String(value ?? schema.options[0]?.value ?? '')
      return (
        <div className="space-y-1">
          <label className="block text-xs font-medium">{schema.label}</label>
          <select
            value={strVal}
            onChange={(e) => onChange(e.target.value, true)}
            className={`w-full px-2.5 py-1.5 text-xs border rounded-xl focus:outline-none ${fieldInput}`}
          >
            {schema.options.map((opt) => (
              <option key={opt.value} value={opt.value} className="text-slate-900 bg-white">
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      )
    }

    case 'boolean': {
      const boolVal = Boolean(value)
      return (
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium">{schema.label}</label>
          <button
            type="button"
            onClick={() => onChange(!boolVal, true)}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
              boolVal
                ? 'bg-emerald-500 text-white shadow-sm'
                : dark
                  ? 'bg-white/12 text-slate-300 hover:bg-white/20'
                  : 'bg-slate-400/20 text-slate-600 hover:bg-slate-400/30'
            }`}
          >
            {boolVal ? schema.trueLabel ?? '开启' : schema.falseLabel ?? '关闭'}
          </button>
        </div>
      )
    }

    case 'color': {
      const strVal = String(value ?? '#3056d3')
      return (
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium">{schema.label}</label>
          <input
            type="color"
            value={strVal}
            onChange={(e) => onChange(e.target.value, true)}
            className="w-8 h-6 rounded border border-white/50 cursor-pointer"
          />
        </div>
      )
    }

    case 'text': {
      return (
        <div className="space-y-1">
          <label className="block text-xs font-medium">{schema.label}</label>
          <input
            type="text"
            value={String(value ?? '')}
            placeholder={schema.placeholder}
            onChange={(e) => onChange(e.target.value, true)}
            className={`w-full px-2.5 py-1.5 text-xs border rounded-xl focus:outline-none ${fieldInput}`}
          />
        </div>
      )
    }
  }
}

interface NumberBoxProps {
  dark: boolean
  label: string
  value: number
  disabled?: boolean
  onChange: (v: number) => void
}

const NumberBox: React.FC<NumberBoxProps> = ({ dark, label, value, disabled, onChange }) => (
  <div className="space-y-1">
    <div className={`text-[11px] font-medium ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
      {label}
    </div>
    <input
      type="number"
      step={0.5}
      value={value}
      disabled={disabled}
      onChange={(e) => {
        const parsed = parseFloat(e.target.value)
        if (!Number.isNaN(parsed)) onChange(parsed)
      }}
      className={`w-full px-2 py-1 text-xs font-mono rounded-xl border focus:outline-none disabled:opacity-45 ${
        dark
          ? 'bg-white/10 border-white/15 text-white focus:border-sky-400/60'
          : 'bg-white/60 border-white/65 text-slate-800 focus:bg-white focus:border-[#3056d3]/50'
      }`}
    />
  </div>
)

const ShortcutRow: React.FC<{ dark: boolean; keys: string; desc: string }> = ({
  dark,
  keys,
  desc
}) => (
  <div className="flex items-center justify-between py-0.5">
    <span>{desc}</span>
    <kbd
      className={`px-1.5 py-0.5 rounded-md font-mono text-[11px] ${
        dark
          ? 'bg-white/10 text-slate-200 border border-white/12'
          : 'bg-white/65 text-slate-700 border border-white/70'
      }`}
    >
      {keys}
    </kbd>
  </div>
)
