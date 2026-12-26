import React, { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Box,
  FilePlus2,
  FolderOpen,
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  Play,
  Presentation,
  Redo2,
  RotateCcw,
  Save,
  Settings2,
  Square,
  StepForward,
  Trash2,
  Undo2
} from 'lucide-react'
import { useLabStore } from '@renderer/store/useLabStore'
import type { SimulationSpeed } from '@renderer/core/types'
import { getGlassPanelClass } from './glassTheme'

interface ToolbarProps {
  isFullscreen: boolean
  onNew: () => void
  onOpen: () => void
  onSave: () => void
  onSaveAs: () => void
  onOpenHall: () => void
  onToggleRun: () => void
  onResetRun: () => void
  onToggleFullscreen: () => void
}

const SPEEDS: SimulationSpeed[] = [0.5, 1, 2]

export const Toolbar: React.FC<ToolbarProps> = ({
  isFullscreen,
  onNew,
  onOpen,
  onSave,
  onSaveAs,
  onOpenHall,
  onToggleRun,
  onResetRun,
  onToggleFullscreen
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsRef = useRef<HTMLDivElement | null>(null)

  const meta = useLabStore((s) => s.meta)
  const isDirty = useLabStore((s) => s.isDirty)
  const settings = useLabStore((s) => s.settings)
  const simStatus = useLabStore((s) => s.simStatus)
  const simSpeed = useLabStore((s) => s.simSpeed)
  const simTime = useLabStore((s) => s.simTime)
  const canUndo = useLabStore((s) => s.past.length > 0)
  const canRedo = useLabStore((s) => s.future.length > 0)
  const hasApparatus = useLabStore((s) => s.apparatus.length > 0)

  const stepSimulation = useLabStore((s) => s.stepSimulation)
  const setSimSpeed = useLabStore((s) => s.setSimSpeed)
  const undo = useLabStore((s) => s.undo)
  const redo = useLabStore((s) => s.redo)
  const clearCanvas = useLabStore((s) => s.clearCanvas)
  const updateSettings = useLabStore((s) => s.updateSettings)
  const showToast = useLabStore((s) => s.showToast)

  useEffect(() => {
    if (!settingsOpen) return
    const onDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false)
      }
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [settingsOpen])

  const dark = settings.darkRoom
  const glassClass = getGlassPanelClass(settings.glassStyle, dark)
  const segClass = dark ? 'gw-seg gw-seg-dark' : 'gw-seg'
  const dividerClass = dark ? 'bg-white/15' : 'bg-slate-400/30'

  const handleClear = () => {
    if (!hasApparatus) return
    clearCanvas()
    showToast('已清空实验台（按 Ctrl+Z 可撤销）', 'info')
  }

  return (
    <header className="fixed top-3 left-3 right-3 z-40 pointer-events-none flex justify-center">
      <div
        className={`pointer-events-auto relative w-full h-[54px] rounded-[18px] px-4 flex items-center justify-between gap-3 transition-all ${glassClass} ${
          dark ? 'text-slate-100' : 'text-[#1c2333]'
        }`}
      >
        {/* Group 1: Brand, Hall, File & Undo */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-2 pr-1 shrink-0">
            <div
              className="w-7 h-7 rounded-[10px] flex items-center justify-center text-[13px] font-bold shadow-sm"
              style={{
                background: 'linear-gradient(145deg, #3056d3, #1e3a8a)',
                color: '#ffffff'
              }}
            >
              格
            </div>
            <div className="leading-tight hidden md:block">
              <div className="text-[13.5px] font-semibold tracking-wide flex items-center gap-1.5">
                <span>格物云实验</span>
                {isDirty && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title="存在未保存更改" />
                )}
              </div>
              <div
                className={`text-[11px] max-w-[140px] truncate ${
                  dark ? 'text-slate-300/80' : 'text-slate-500'
                }`}
                title={meta.title}
              >
                {meta.title}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenHall}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
              dark
                ? 'bg-sky-500/20 hover:bg-sky-500 text-sky-200 hover:text-white'
                : 'bg-[#3056d3]/12 hover:bg-[#3056d3] text-[#3056d3] hover:text-white'
            }`}
            title="打开 21 个高中物理必做实验大厅"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>实验大厅</span>
          </button>

          <div className={`h-5 w-px ${dividerClass}`} />

          <div className="flex items-center gap-0.5">
            <GlassIconBtn dark={dark} icon={<FilePlus2 className="w-4 h-4" />} title="新建实验 (Ctrl+N)" onClick={onNew} />
            <GlassIconBtn dark={dark} icon={<FolderOpen className="w-4 h-4" />} title="打开 .gewu (Ctrl+O)" onClick={onOpen} />
            <GlassIconBtn dark={dark} icon={<Save className="w-4 h-4" />} title="保存 .gewu (Ctrl+S)" active={isDirty} onClick={onSave} />
          </div>

          <div className={`h-5 w-px ${dividerClass}`} />

          <div className="flex items-center gap-0.5">
            <GlassIconBtn dark={dark} icon={<Undo2 className="w-4 h-4" />} title="撤销 (Ctrl+Z)" disabled={!canUndo} onClick={undo} />
            <GlassIconBtn dark={dark} icon={<Redo2 className="w-4 h-4" />} title="重做 (Ctrl+Y)" disabled={!canRedo} onClick={redo} />
            <GlassIconBtn dark={dark} icon={<Trash2 className="w-4 h-4" />} title="清空实验台" disabled={!hasApparatus} danger onClick={handleClear} />
          </div>
        </div>

        {/* Group 2: 3D/2D View & Run/Reset */}
        <div className="flex items-center gap-2.5">
          <div className={segClass}>
            <button
              type="button"
              onClick={() => updateSettings({ viewMode: '3d', verticalBoard: false })}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-xs font-medium transition-all ${
                settings.viewMode === '3d' && !settings.verticalBoard
                  ? 'bg-white text-[#3056d3] shadow-sm font-semibold'
                  : dark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
              title="3D 水平实验桌：真实桌面重力空间与立体视角"
            >
              <Box className="w-3.5 h-3.5" />
              <span>3D 桌面</span>
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ viewMode: '3d', verticalBoard: true })}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-xs font-medium transition-all ${
                settings.viewMode === '3d' && settings.verticalBoard
                  ? 'bg-white text-[#3056d3] shadow-sm font-semibold'
                  : dark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
              title="3D 竖直磁性演示台：正对屏幕且无重力，保留完整 3D 立体与光路 (快捷键 V)"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>3D 竖直台</span>
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ viewMode: '2d' })}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-xs font-medium transition-all ${
                settings.viewMode === '2d'
                  ? 'bg-white text-[#3056d3] shadow-sm font-semibold'
                  : dark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
              title="2D 平面矢量视图"
            >
              <Square className="w-3.5 h-3.5" />
              <span>2D 平面</span>
            </button>
          </div>

          <div className={`${segClass} px-1.5`}>
            <button
              type="button"
              onClick={onToggleRun}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-[9px] text-xs font-semibold transition-all ${
                simStatus === 'running'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'bg-[#3056d3] hover:bg-[#2546b8] text-white shadow-sm'
              }`}
              title="释放动力学并运行计时 (Space)"
            >
              {simStatus === 'running' ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>暂停</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>运行</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onResetRun}
              disabled={simStatus === 'idle' && simTime === 0}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium transition-colors disabled:opacity-35 disabled:pointer-events-none ${
                dark ? 'text-slate-200 hover:bg-white/12' : 'text-slate-700 hover:bg-white/65'
              }`}
              title="停止并归零计时"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>归零</span>
            </button>
            <span
              className={`text-xs font-mono px-1.5 min-w-[46px] text-right ${
                dark ? 'text-slate-100' : 'text-slate-700'
              }`}
            >
              {simTime.toFixed(1)}s
            </span>
          </div>
        </div>

        {/* Group 3: Classroom Projection, Fullscreen & Clean Settings Popover */}
        <div className="flex items-center gap-1.5" ref={settingsRef}>
          <button
            type="button"
            onClick={() => updateSettings({ projectionMode: !settings.projectionMode })}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
              settings.projectionMode
                ? 'bg-white text-[#3056d3] shadow-sm font-semibold'
                : dark
                  ? 'text-slate-200 hover:bg-white/12'
                  : 'text-slate-700 hover:bg-white/60'
            }`}
            title="开启课堂投影大字读数浮窗"
          >
            <Presentation className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">投影</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
                settingsOpen
                  ? 'bg-white text-[#3056d3] shadow-sm font-semibold'
                  : dark
                    ? 'text-slate-200 hover:bg-white/12'
                    : 'text-slate-700 hover:bg-white/60'
              }`}
              title="画质、暗室、原理图与仿真设置"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">设置</span>
            </button>

            {settingsOpen && (
              <div
                className={`absolute right-0 top-[46px] w-[268px] rounded-2xl p-3.5 space-y-3 z-[60] shadow-2xl border ${
                  dark
                    ? 'bg-slate-900/95 border-white/18 text-slate-100'
                    : 'bg-white/95 border-slate-200/90 text-[#1c2333]'
                } backdrop-blur-xl`}
              >
                <div className="text-xs font-semibold opacity-75">视图与环境</div>

                <PopoverSwitch
                  label="松手网格吸附"
                  checked={settings.gridSnap}
                  onChange={(v) => updateSettings({ gridSnap: v })}
                />
                <PopoverSwitch
                  label="光学暗室背景"
                  checked={settings.darkRoom}
                  onChange={(v) => updateSettings({ darkRoom: v })}
                />
                {settings.viewMode === '2d' && (
                  <PopoverSwitch
                    label="2D 原理图符号"
                    checked={settings.schematicMode}
                    onChange={(v) => updateSettings({ schematicMode: v })}
                  />
                )}
                <PopoverSwitch
                  label="流畅演示画质（关阴影）"
                  checked={settings.performanceMode}
                  onChange={(v) => updateSettings({ performanceMode: v })}
                />
                <PopoverSwitch
                  label="真实实验误差模拟"
                  checked={settings.measurementNoise}
                  onChange={(v) => updateSettings({ measurementNoise: v })}
                />

                <div className="flex items-center justify-between pt-1 border-t border-slate-400/20">
                  <span className="text-xs">界面玻璃材质</span>
                  <div className={segClass}>
                    <button
                      type="button"
                      onClick={() => updateSettings({ glassStyle: 'clear' })}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-medium ${
                        settings.glassStyle === 'clear'
                          ? 'bg-white text-[#3056d3] shadow-sm font-semibold'
                          : 'opacity-70'
                      }`}
                    >
                      通透
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ glassStyle: 'frosted' })}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-medium ${
                        settings.glassStyle === 'frosted'
                          ? 'bg-white text-[#3056d3] shadow-sm font-semibold'
                          : 'opacity-70'
                      }`}
                    >
                      磨砂
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-400/20">
                  <span className="text-xs">仿真倍速</span>
                  <div className="flex items-center gap-1">
                    {SPEEDS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setSimSpeed(spd)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-semibold ${
                          simSpeed === spd
                            ? 'bg-[#3056d3] text-white'
                            : 'bg-slate-400/15 hover:bg-slate-400/25'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-400/20">
                  <button
                    type="button"
                    disabled={simStatus === 'running'}
                    onClick={() => stepSimulation()}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl bg-slate-400/15 hover:bg-slate-400/25 text-xs font-medium disabled:opacity-40"
                  >
                    <StepForward className="w-3.5 h-3.5" />
                    <span>单步仿真</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false)
                      onSaveAs()
                    }}
                    className="flex-1 py-1.5 rounded-xl bg-slate-400/15 hover:bg-slate-400/25 text-xs font-medium"
                  >
                    另存为 .gewu
                  </button>
                </div>
              </div>
            )}
          </div>

          <GlassIconBtn
            dark={dark}
            icon={isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            title="全屏演示 (F11)"
            onClick={onToggleFullscreen}
          />
        </div>
      </div>
    </header>
  )
}

const PopoverSwitch: React.FC<{
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}> = ({ label, checked, onChange }) => (
  <div className="flex items-center justify-between gap-2">
    <span className="text-xs">{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-[#3056d3]' : 'bg-slate-400/35'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </button>
  </div>
)

interface GlassIconBtnProps {
  dark: boolean
  icon: React.ReactNode
  title: string
  onClick: () => void
  disabled?: boolean
  active?: boolean
  danger?: boolean
}

const GlassIconBtn: React.FC<GlassIconBtnProps> = ({
  dark,
  icon,
  title,
  onClick,
  disabled,
  active,
  danger
}) => (
  <button
    type="button"
    title={title}
    disabled={disabled}
    onClick={onClick}
    className={`p-1.5 rounded-xl transition-all disabled:opacity-30 disabled:pointer-events-none ${
      active
        ? 'bg-[#3056d3] text-white shadow-sm'
        : danger
          ? dark
            ? 'text-slate-300 hover:bg-red-500/20 hover:text-red-300'
            : 'text-slate-600 hover:bg-red-500/15 hover:text-red-600'
          : dark
            ? 'text-slate-200 hover:bg-white/12 hover:text-white'
            : 'text-slate-700 hover:bg-white/65 hover:text-slate-950'
    }`}
  >
    {icon}
  </button>
)
