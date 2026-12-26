import React, { useEffect, useMemo, useState } from 'react'
import {
  ClipboardPlus,
  Flag,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
  ZoomIn
} from 'lucide-react'
import type { ApparatusInstance } from '@renderer/core/types'
import { apparatusRegistry } from '@renderer/core/registry'
import { useLabStore } from '@renderer/store/useLabStore'
import { useScenePhysics } from '@renderer/engines/useScenePhysics'
import { analyzePaperTapeDots, parsePaperTapeDotsCsv } from '@renderer/engines/mechanics'
import { wavelengthToHex } from '@renderer/engines/optics/spectrum'
import { getGlassPanelClass, getSubcardClass } from './glassTheme'

export const PRECISION_INSTRUMENT_TYPES = new Set([
  'lab-ruler',
  'paper-tape',
  'vernier-caliper',
  'micrometer',
  'micrometer-eyepiece',
  'stopwatch',
  'spring-scale',
  'ammeter',
  'voltmeter',
  'galvanometer',
  'microammeter',
  'multimeter',
  'digital-scale',
  'pressure-sensor',
  'thermometer'
])

export function supportsPrecisionView(type?: string): boolean {
  return Boolean(type && PRECISION_INSTRUMENT_TYPES.has(type))
}

interface PrecisionInstrumentModalProps {
  apparatusId: string | null
  onClose: () => void
}

export const PrecisionInstrumentModal: React.FC<PrecisionInstrumentModalProps> = ({
  apparatusId,
  onClose
}) => {
  const apparatus = useLabStore((s) => s.apparatus)
  const settings = useLabStore((s) => s.settings)
  const simStatus = useLabStore((s) => s.simStatus)
  const simTime = useLabStore((s) => s.simTime)
  const updateApparatusParam = useLabStore((s) => s.updateApparatusParam)
  const toggleSimRunning = useLabStore((s) => s.toggleSimRunning)
  const resetSimulation = useLabStore((s) => s.resetSimulation)
  const physics = useScenePhysics()

  const [records, setRecords] = useState<{ label: string; reading: string }[]>([])

  useEffect(() => {
    if (!apparatusId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [apparatusId, onClose])

  if (!apparatusId) return null
  const item = apparatus.find((a) => a.id === apparatusId)
  if (!item) return null

  const def = apparatusRegistry.get(item.type)
  const simOutput = physics.apparatusOutputs[item.id]
  const dark = settings.darkRoom
  const glassClass = getGlassPanelClass(settings.glassStyle, dark)
  const subcardClass = getSubcardClass(dark)

  const addRecord = (label: string, reading: string) => {
    setRecords((prev) => [...prev.slice(-11), { label, reading }])
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/45 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-4xl max-h-[88vh] rounded-[24px] flex flex-col overflow-hidden ${glassClass} ${
          dark ? 'text-slate-100' : 'text-[#1c2333]'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
            dark ? 'border-white/12' : 'border-white/50'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#3056d3] text-white flex items-center justify-center shrink-0 shadow-sm">
              <ZoomIn className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold truncate">
                {item.label || def?.name} · 高精度放大测量台
              </h2>
              <p className={`text-[11.5px] truncate ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                支持高倍矢量刻度读数、精细微调与实验数据随手记录（按 Esc 关闭）
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors ${
              dark ? 'hover:bg-white/12 text-slate-300' : 'hover:bg-white/65 text-slate-600'
            }`}
            title="关闭放大测量台"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Precision View */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {item.type === 'vernier-caliper' && (
            <VernierCaliperLoupe
              item={item}
              dark={dark}
              subcardClass={subcardClass}
              onParam={(k, v) => updateApparatusParam(item.id, k, v, true)}
              onRecord={(r) => addRecord('游标卡尺', r)}
            />
          )}

          {item.type === 'micrometer' && (
            <MicrometerLoupe
              item={item}
              dark={dark}
              subcardClass={subcardClass}
              onParam={(k, v) => updateApparatusParam(item.id, k, v, true)}
              onRecord={(r) => addRecord('螺旋测微器', r)}
            />
          )}

          {(item.type === 'lab-ruler' || item.type === 'paper-tape') && (
            <RulerAndTapeLoupe
              item={item}
              allApparatus={apparatus}
              dark={dark}
              subcardClass={subcardClass}
              onRecord={(lbl, r) => addRecord(lbl, r)}
            />
          )}

          {item.type === 'micrometer-eyepiece' && (
            <EyepieceInterferenceLoupe
              item={item}
              allApparatus={apparatus}
              outputs={physics.apparatusOutputs}
              dark={dark}
              subcardClass={subcardClass}
              onParam={(k, v) => updateApparatusParam(item.id, k, v, true)}
              onRecord={(r) => addRecord('干涉测量头', r)}
            />
          )}

          {item.type === 'stopwatch' && (
            <StopwatchLoupe
              item={item}
              simStatus={simStatus}
              simTime={simTime}
              dark={dark}
              subcardClass={subcardClass}
              onToggleRun={toggleSimRunning}
              onReset={resetSimulation}
              onRecord={(lbl, r) => addRecord(lbl, r)}
            />
          )}

          {(item.type === 'ammeter' ||
            item.type === 'voltmeter' ||
            item.type === 'galvanometer' ||
            item.type === 'microammeter' ||
            item.type === 'spring-scale') && (
            <AnalogMeterLoupe
              item={item}
              simOutput={simOutput}
              dark={dark}
              subcardClass={subcardClass}
              onParam={(k, v) => updateApparatusParam(item.id, k, v, true)}
              onRecord={(r) => addRecord(item.label || def?.name || '表头', r)}
            />
          )}

          {item.type === 'multimeter' && (
            <MultimeterLoupe
              item={item}
              simOutput={simOutput}
              dark={dark}
              subcardClass={subcardClass}
              onParam={(k, v) => updateApparatusParam(item.id, k, v, true)}
              onRecord={(r) => addRecord('多用电表', r)}
            />
          )}

          {(item.type === 'digital-scale' ||
            item.type === 'pressure-sensor' ||
            item.type === 'thermometer') && (
            <DigitalInstrumentLoupe
              item={item}
              simOutput={simOutput}
              dark={dark}
              subcardClass={subcardClass}
              onParam={(k, v) => updateApparatusParam(item.id, k, v, true)}
              onRecord={(r) => addRecord(item.label || def?.name || '数字仪表', r)}
            />
          )}

          {/* Shared Measurement Scratchpad Table */}
          {records.length > 0 && (
            <div className={`rounded-2xl p-3.5 ${subcardClass}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold">本次实验已记录数据 ({records.length})</span>
                <button
                  type="button"
                  onClick={() => setRecords([])}
                  className="text-[11px] text-red-500 hover:underline flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  清空记录
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {records.map((rec, idx) => (
                  <div
                    key={idx}
                    className={`px-2.5 py-1 rounded-xl text-xs font-mono border ${
                      dark ? 'bg-slate-900/60 border-white/15' : 'bg-white/85 border-slate-200'
                    }`}
                  >
                    <span className="opacity-65 mr-1.5">#{idx + 1} {rec.label}:</span>
                    <span className="font-bold text-[#3056d3]">{rec.reading}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
 * 1. 游标卡尺高倍放大读数台 (10 / 20 / 50 分度真实游标对齐视图)
 * ============================================================================ */
const VernierCaliperLoupe: React.FC<{
  item: ApparatusInstance
  dark: boolean
  subcardClass: string
  onParam: (k: string, v: number | string) => void
  onRecord: (reading: string) => void
}> = ({ item, dark, subcardClass, onParam, onRecord }) => {
  const div = Number(item.params.divisions ?? 20)
  const stepMm = 1 / div
  const rawMm = Number(item.params.openingMm ?? 24.6)
  const mm = Math.max(0, Math.min(150, Math.round(rawMm / stepMm) * stepMm))
  const mainIntMm = Math.floor(mm + 1e-6)
  const alignedTick = Math.round((mm - mainIntMm) / stepMm) % div
  const decimals = div === 10 ? 1 : 2

  // Magnification window: 28 mm wide centered cleanly around the vernier region
  const pxPerMm = 28
  const vernierLenMm = div === 10 ? 9 : div === 20 ? 19 : 49
  const viewStartMm = Math.max(-2, Math.floor(mm) - 4)
  const viewSpanMm = Math.max(26, vernierLenMm + 10)
  const svgW = Math.round(viewSpanMm * pxPerMm)

  const nudge = (delta: number) => {
    const next = Math.max(0, Math.min(150, Math.round((mm + delta) / stepMm) * stepMm))
    onParam('openingMm', Number(next.toFixed(decimals)))
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl overflow-x-auto bg-slate-900/95 border border-slate-700 p-4 shadow-inner">
        <svg viewBox={`0 0 ${svgW} 185`} className="w-full min-w-[660px] h-[185px] select-none">
          {/* Brushed stainless main beam */}
          <rect x={0} y={14} width={svgW} height={74} rx={4} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={1.5} />
          {/* Main scale 1mm ticks */}
          {Array.from({ length: Math.ceil(viewSpanMm) + 2 }).map((_, idx) => {
            const mVal = Math.floor(viewStartMm) + idx
            if (mVal < 0 || mVal > 155) return null
            const x = (mVal - viewStartMm) * pxPerMm
            const isCm = mVal % 10 === 0
            const is5 = mVal % 5 === 0 && !isCm
            const h = isCm ? 34 : is5 ? 24 : 16
            return (
              <g key={mVal}>
                <line x1={x} y1={88 - h} x2={x} y2={88} stroke="#0f172a" strokeWidth={isCm ? 2.2 : 1.3} />
                {isCm && (
                  <text x={x} y={40} textAnchor="middle" fontSize={14} fontWeight={700} fill="#0f172a" fontFamily="Consolas, monospace">
                    {mVal / 10}
                  </text>
                )}
              </g>
            )
          })}
          <text x={14} y={32} fontSize={11} fontWeight={700} fill="#475569">cm (主尺)</text>

          {/* Sliding vernier jaw plate */}
          <g transform={`translate(${(mm - viewStartMm) * pxPerMm}, 88)`}>
            <rect x={-16} y={0} width={vernierLenMm * pxPerMm + 42} height={78} rx={4} fill="#f8fafc" stroke="#475569" strokeWidth={1.5} />
            {Array.from({ length: div + 1 }).map((_, k) => {
              const x = k * (vernierLenMm / div) * pxPerMm
              const isAligned = k === alignedTick
              const isMajor = k % 5 === 0
              const h = isMajor ? 28 : 18
              return (
                <g key={k}>
                  {isAligned && (
                    <line x1={x} y1={-46} x2={x} y2={58} stroke="#10b981" strokeWidth={2.2} strokeDasharray="4 3" />
                  )}
                  <line
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={h}
                    stroke={isAligned ? '#059669' : k === 0 ? '#dc2626' : '#0f172a'}
                    strokeWidth={isAligned || k === 0 ? 2.4 : 1.2}
                  />
                  {(div <= 20 ? k % 5 === 0 : k % 10 === 0) && (
                    <text x={x} y={46} textAnchor="middle" fontSize={12} fontWeight={700} fill={isAligned ? '#059669' : '#1e293b'} fontFamily="Consolas, monospace">
                      {div === 10 ? k : k === div ? '0' : k / (div / 10)}
                    </text>
                  )}
                </g>
              )
            })}
            <text x={8} y={68} fontSize={11} fontWeight={600} fill="#059669">
              游标 ({div}分度 · 精度 {stepMm.toFixed(decimals)}mm) · 绿色虚线 = 对齐刻线第 {alignedTick} 格
            </text>
          </g>
        </svg>
      </div>

      {/* Breakdown & Micro-Step Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className={`rounded-2xl p-3.5 space-y-2 ${subcardClass}`}>
          <div className="flex items-baseline justify-between">
            <span className="text-xs opacity-75">游标卡尺精确读数</span>
            <span className="text-2xl font-mono font-bold text-[#3056d3]">
              {mm.toFixed(decimals)} <span className="text-sm font-normal">mm</span>
            </span>
          </div>
          <div className="text-xs font-mono opacity-85">
            主尺整数 {mainIntMm} mm + 对齐格数 {alignedTick} × {stepMm.toFixed(decimals)} mm = <strong>{mm.toFixed(decimals)} mm</strong>
          </div>
          <div className="flex gap-1.5 pt-1">
            {(['10', '20', '50'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onParam('divisions', d)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  String(div) === d ? 'bg-[#3056d3] text-white' : dark ? 'bg-white/10' : 'bg-white/75'
                }`}
              >
                {d} 分度
              </button>
            ))}
          </div>
        </div>

        <div className={`rounded-2xl p-3.5 space-y-2.5 ${subcardClass}`}>
          <div className="flex flex-wrap gap-1.5">
            {[-1, -0.1, -stepMm, stepMm, 0.1, 1].map((delta, i) => (
              <button
                key={i}
                type="button"
                onClick={() => nudge(delta)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-mono font-semibold transition-colors ${
                  dark ? 'bg-white/10 hover:bg-white/20' : 'bg-white/80 hover:bg-white'
                }`}
              >
                {delta > 0 ? `+${delta.toFixed(decimals)}` : delta.toFixed(decimals)}
              </button>
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={120}
            step={stepMm}
            value={mm}
            onChange={(e) => onParam('openingMm', Number(parseFloat(e.target.value).toFixed(decimals)))}
            className="w-full accent-[#3056d3]"
          />
          <button
            type="button"
            onClick={() => onRecord(`${mm.toFixed(decimals)} mm (${div}分度)`)}
            className="w-full py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <ClipboardPlus className="w-3.5 h-3.5" />
            <span>记入读数记录表</span>
          </button>
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
 * 2. 螺旋测微器（千分尺）高倍放大读数台 (0.5mm 半毫米刻度 + 0–50 微分筒)
 * ============================================================================ */
const MicrometerLoupe: React.FC<{
  item: ApparatusInstance
  dark: boolean
  subcardClass: string
  onParam: (k: string, v: number) => void
  onRecord: (reading: string) => void
}> = ({ item, dark, subcardClass, onParam, onRecord }) => {
  const mm = Math.max(0, Math.min(25, Number(item.params.openingMm ?? 0.452)))
  const halfSteps = Math.floor(mm / 0.5 + 1e-6)
  const sleeveMm = halfSteps * 0.5
  const thimbleDiv = (mm - sleeveMm) / 0.01 // 0..50

  const pxPerMm = 26
  const thimbleEdgeX = 72 + mm * pxPerMm

  const nudge = (delta: number) => {
    const next = Math.max(0, Math.min(25, Number((mm + delta).toFixed(3))))
    onParam('openingMm', next)
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl overflow-x-auto bg-slate-900/95 border border-slate-700 p-4 shadow-inner">
        <svg viewBox="0 0 820 200" className="w-full min-w-[640px] h-[200px] select-none">
          {/* Fixed barrel sleeve */}
          <rect x={42} y={56} width={Math.max(40, thimbleEdgeX - 42)} height={88} rx={4} fill="#dbe4ee" stroke="#64748b" strokeWidth={1.5} />
          {/* Central horizontal datum reference line */}
          <line x1={42} y1={100} x2={thimbleEdgeX} y2={100} stroke="#0f172a" strokeWidth={2} />

          {/* Upper 1mm marks and lower 0.5mm half-millimeter marks */}
          {Array.from({ length: 26 }).map((_, m) => {
            const x = 72 + m * pxPerMm
            if (x > thimbleEdgeX + 0.5) return null
            const is5 = m % 5 === 0
            return (
              <g key={`u-${m}`}>
                <line x1={x} y1={100} x2={x} y2={is5 ? 72 : 82} stroke="#0f172a" strokeWidth={is5 ? 2 : 1.3} />
                {is5 && (
                  <text x={x} y={67} textAnchor="middle" fontSize={12} fontWeight={700} fill="#0f172a" fontFamily="Consolas, monospace">
                    {m}
                  </text>
                )}
              </g>
            )
          })}
          {Array.from({ length: 25 }).map((_, m) => {
            const x = 72 + (m + 0.5) * pxPerMm
            if (x > thimbleEdgeX + 0.5) return null
            return (
              <line key={`h-${m}`} x1={x} y1={100} x2={x} y2={122} stroke="#dc2626" strokeWidth={1.6} />
            )
          })}

          {/* Rotating tapered thimble drum */}
          <g transform={`translate(${thimbleEdgeX}, 0)`}>
            <polygon points="0,56 38,34 150,34 150,166 38,166 0,144" fill="#cbd5e1" stroke="#475569" strokeWidth={1.8} />
            <rect x={150} y={34} width={70} height={132} rx={4} fill="#334155" />
            {/* 50-division rotating thimble scale scrolled vertically around central datum y=100 */}
            {Array.from({ length: 19 }, (_, i) => i - 9).map((offset) => {
              const tickVal = Math.round(thimbleDiv) + offset
              const displayIdx = ((tickVal % 50) + 50) % 50
              const dy = (thimbleDiv - tickVal) * 7.2
              const y = 100 + dy
              if (y < 42 || y > 158) return null
              const is5 = displayIdx % 5 === 0
              return (
                <g key={offset}>
                  <line x1={2} y1={y} x2={is5 ? 44 : 28} y2={y} stroke="#0f172a" strokeWidth={is5 ? 2 : 1.2} />
                  {is5 && (
                    <text x={52} y={y + 4} fontSize={13} fontWeight={700} fill="#0f172a" fontFamily="Consolas, monospace">
                      {displayIdx}
                    </text>
                  )}
                </g>
              )
            })}
            {/* Highlight emerald datum alignment pointer */}
            <line x1={-6} y1={100} x2={26} y2={100} stroke="#10b981" strokeWidth={2.5} />
          </g>
        </svg>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className={`rounded-2xl p-3.5 space-y-1.5 ${subcardClass}`}>
          <div className="flex items-baseline justify-between">
            <span className="text-xs opacity-75">螺旋测微器精确读数（含估读）</span>
            <span className="text-2xl font-mono font-bold text-[#3056d3]">
              {mm.toFixed(3)} <span className="text-sm font-normal">mm</span>
            </span>
          </div>
          <div className="text-xs font-mono opacity-85">
            固定刻度 {sleeveMm.toFixed(1)} mm + 可动刻度 {thimbleDiv.toFixed(1)} × 0.01 mm = <strong>{mm.toFixed(3)} mm</strong>
          </div>
        </div>

        <div className={`rounded-2xl p-3.5 space-y-2.5 ${subcardClass}`}>
          <div className="flex flex-wrap gap-1.5">
            {[-0.5, -0.05, -0.005, -0.001, 0.001, 0.005, 0.05, 0.5].map((delta, i) => (
              <button
                key={i}
                type="button"
                onClick={() => nudge(delta)}
                className={`px-2 py-1 rounded-xl text-xs font-mono font-semibold transition-colors ${
                  dark ? 'bg-white/10 hover:bg-white/20' : 'bg-white/80 hover:bg-white'
                }`}
              >
                {delta > 0 ? `+${delta}` : delta}
              </button>
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={25}
            step={0.001}
            value={mm}
            onChange={(e) => onParam('openingMm', Number(parseFloat(e.target.value).toFixed(3)))}
            className="w-full accent-[#3056d3]"
          />
          <button
            type="button"
            onClick={() => onRecord(`${mm.toFixed(3)} mm`)}
            className="w-full py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <ClipboardPlus className="w-3.5 h-3.5" />
            <span>记入读数记录表</span>
          </button>
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
 * 3. 精密刻度尺 + 打点纸带对照精测台 (可缩放 1×/2×/4× + 游标红线 + 零点平移)
 * ============================================================================ */
const RulerAndTapeLoupe: React.FC<{
  item: ApparatusInstance
  allApparatus: ApparatusInstance[]
  dark: boolean
  subcardClass: string
  onRecord: (label: string, reading: string) => void
}> = ({ item, allApparatus, dark, subcardClass, onRecord }) => {
  const ruler = item.type === 'lab-ruler' ? item : allApparatus.find((a) => a.type === 'lab-ruler')
  const tape = item.type === 'paper-tape' ? item : allApparatus.find((a) => a.type === 'paper-tape')
  const lengthCm = Math.max(20, Math.min(60, Number(ruler?.params.lengthCm ?? 30)))
  const dotsCm = useMemo(
    () => (tape ? parsePaperTapeDotsCsv(tape.params.recordedDotsCsv) : []),
    [tape]
  )
  const analysis = useMemo(() => analyzePaperTapeDots(dotsCm, 50), [dotsCm])

  const [zoom, setZoom] = useState<1 | 2 | 4>(2)
  const [tapeOffsetCm, setTapeOffsetCm] = useState(1.0) // Textbook: align O at 1.00 cm mark!
  const [cursorCm, setCursorCm] = useState(1.0)

  const pxPerCm = 36 * zoom
  const padX = 28
  const svgW = Math.round(lengthCm * pxPerCm + padX * 2)
  const totalMm = Math.round(lengthCm * 10)

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const scaleX = svgW / rect.width
    const localX = (e.clientX - rect.left) * scaleX
    const cm = Math.max(0, Math.min(lengthCm, (localX - padX) / pxPerCm))
    setCursorCm(Number(cm.toFixed(2)))
  }

  return (
    <div className="space-y-3.5">
      {/* Top Controls: Zoom + Tape Zero Alignment + Fine Hairline */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-xs opacity-75">放大倍率：</span>
          {([1, 2, 4] as const).map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZoom(z)}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold ${
                zoom === z ? 'bg-[#3056d3] text-white' : dark ? 'bg-white/10' : 'bg-white/75'
              }`}
            >
              {z}×
            </button>
          ))}
        </div>

        {dotsCm.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="opacity-75">纸带起始零点对齐：</span>
            <input
              type="range"
              min={0}
              max={6}
              step={0.5}
              value={tapeOffsetCm}
              onChange={(e) => setTapeOffsetCm(parseFloat(e.target.value))}
              className="w-24 accent-amber-500"
            />
            <span className="font-mono font-semibold text-amber-500">{tapeOffsetCm.toFixed(1)} cm</span>
          </div>
        )}
      </div>

      {/* Scrollable Millimeter Ruler + Aligned Punched Paper Tape */}
      <div className="rounded-2xl overflow-x-auto bg-slate-900/95 border border-slate-700 p-3 shadow-inner">
        <svg
          width={svgW}
          height={dotsCm.length > 0 ? 190 : 126}
          viewBox={`0 0 ${svgW} ${dotsCm.length > 0 ? 190 : 126}`}
          onClick={handleSvgClick}
          className="cursor-crosshair select-none"
        >
          {/* Punched Paper Tape Strip resting cleanly flush against the millimeter edge */}
          {dotsCm.length > 0 && (
            <g>
              <rect
                x={padX + tapeOffsetCm * pxPerCm - 12}
                y={14}
                width={Math.max(120, (dotsCm[dotsCm.length - 1] + 2.5) * pxPerCm)}
                height={48}
                rx={3}
                fill="#fef9ec"
                stroke="#d97706"
                strokeWidth={1.2}
              />
              <line
                x1={padX + tapeOffsetCm * pxPerCm - 8}
                y1={38}
                x2={padX + (tapeOffsetCm + dotsCm[dotsCm.length - 1] + 1.5) * pxPerCm}
                y2={38}
                stroke="#cbd5e1"
                strokeWidth={0.8}
                strokeDasharray="4 4"
              />
              {dotsCm.map((d, idx) => {
                const x = padX + (tapeOffsetCm + d) * pxPerCm
                const isCount = idx % 5 === 0
                return (
                  <g
                    key={idx}
                    onClick={(ev) => {
                      ev.stopPropagation()
                      setCursorCm(Number((tapeOffsetCm + d).toFixed(2)))
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <circle cx={x} cy={38} r={isCount ? 4.2 : 2.5} fill={isCount ? '#dc2626' : '#312e81'} />
                    {isCount && (
                      <>
                        <line x1={x} y1={16} x2={x} y2={60} stroke="#ef4444" strokeWidth={1.2} opacity={0.75} />
                        <text x={x} y={11} textAnchor="middle" fontSize={10} fontWeight={700} fill="#fbbf24" fontFamily="Consolas, monospace">
                          P{idx / 5}
                        </text>
                      </>
                    )}
                  </g>
                )
              })}
            </g>
          )}

          {/* Crisp Millimeter Lab Ruler */}
          <g transform={`translate(0, ${dotsCm.length > 0 ? 70 : 12})`}>
            <rect x={6} y={0} width={svgW - 12} height={96} rx={5} fill="#fefdf8" stroke="#94a3b8" strokeWidth={1.6} />
            {Array.from({ length: totalMm + 1 }).map((_, mm) => {
              const x = padX + (mm / 10) * pxPerCm
              const isCm = mm % 10 === 0
              const is5Cm = mm % 50 === 0
              const is5Mm = mm % 5 === 0 && !isCm
              const h = is5Cm ? 44 : isCm ? 38 : is5Mm ? 26 : 16
              return (
                <g key={mm}>
                  <line
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={h}
                    stroke={is5Cm ? '#b91c1c' : '#0f172a'}
                    strokeWidth={is5Cm ? 2.2 : isCm ? 1.6 : 1}
                  />
                  {isCm && (
                    <text
                      x={x}
                      y={66}
                      textAnchor="middle"
                      fontSize={14}
                      fontWeight={700}
                      fill={is5Cm ? '#b91c1c' : '#0f172a'}
                      fontFamily="Consolas, monospace"
                    >
                      {mm / 10}
                    </text>
                  )}
                </g>
              )
            })}
            <text x={padX + 12} y={86} fontSize={11} fontWeight={700} fill="#64748b">
              单位：cm（最小分度 1 mm，估读至 0.01 cm）
            </text>
          </g>

          {/* Parallax-Free Red Measurement Hairline Cursor */}
          <g>
            <line
              x1={padX + cursorCm * pxPerCm}
              y1={0}
              x2={padX + cursorCm * pxPerCm}
              y2={dotsCm.length > 0 ? 185 : 120}
              stroke="#ef4444"
              strokeWidth={1.8}
            />
            <rect
              x={padX + cursorCm * pxPerCm - 32}
              y={dotsCm.length > 0 ? 166 : 104}
              width={64}
              height={18}
              rx={4}
              fill="#dc2626"
            />
            <text
              x={padX + cursorCm * pxPerCm}
              y={dotsCm.length > 0 ? 179 : 117}
              textAnchor="middle"
              fontSize={11}
              fontWeight={700}
              fill="#ffffff"
              fontFamily="Consolas, monospace"
            >
              {cursorCm.toFixed(2)}cm
            </text>
          </g>
        </svg>
      </div>

      {/* Hairline Fine Adjust & Counting-Point Analysis */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className={`rounded-2xl p-3.5 space-y-2 ${subcardClass}`}>
          <div className="flex items-baseline justify-between">
            <span className="text-xs opacity-75">红线游标当前读数（点击标尺或纸带点即定位）</span>
            <span className="text-xl font-mono font-bold text-red-500">
              {cursorCm.toFixed(2)} cm
            </span>
          </div>
          {dotsCm.length > 0 && (
            <div className="text-xs font-mono opacity-85">
              相对纸带起点 P0 位移：<strong>{Math.max(0, cursorCm - tapeOffsetCm).toFixed(2)} cm</strong>
            </div>
          )}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {[-1, -0.1, -0.01, 0.01, 0.1, 1].map((d, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setCursorCm((c) => Number(Math.max(0, Math.min(lengthCm, c + d)).toFixed(2)))}
                className={`px-2 py-1 rounded-lg text-xs font-mono font-semibold ${
                  dark ? 'bg-white/10 hover:bg-white/20' : 'bg-white/80 hover:bg-white'
                }`}
              >
                {d > 0 ? `+${d}` : d}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                onRecord(
                  dotsCm.length > 0 ? '纸带坐标' : '刻度尺',
                  `${cursorCm.toFixed(2)} cm${dotsCm.length > 0 ? ` (Δ=${Math.max(0, cursorCm - tapeOffsetCm).toFixed(2)}cm)` : ''}`
                )
              }
              className="ml-auto px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1"
            >
              <ClipboardPlus className="w-3.5 h-3.5" />
              记录
            </button>
          </div>
        </div>

        <div className={`rounded-2xl p-3.5 space-y-2 ${subcardClass}`}>
          <div className="text-xs font-semibold">
            {dotsCm.length > 0
              ? `纸带计数点逐差分析（共 ${dotsCm.length} 点，相邻计数点 T = 0.10 s）`
              : '刻度尺精测提示'}
          </div>
          {dotsCm.length > 0 ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {analysis.countingPointsCm.map((pos, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCursorCm(Number((tapeOffsetCm + pos).toFixed(2)))}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-mono border transition-colors ${
                      dark ? 'bg-white/10 border-white/15 hover:bg-white/20' : 'bg-white border-slate-200 hover:bg-amber-50'
                    }`}
                  >
                    P{idx}: {(tapeOffsetCm + pos).toFixed(2)}cm
                  </button>
                ))}
              </div>
              {analysis.intervalsCm.length > 0 && (
                <div className="text-xs font-mono">
                  间距 Δx (cm)：{analysis.intervalsCm.map((v, i) => `x${i + 1}=${v.toFixed(2)}`).join(' · ')}
                </div>
              )}
              {analysis.accelMs2 > 0.01 && (
                <div className="text-xs font-mono text-[#3056d3] font-bold">
                  逐差法加速度 a = {analysis.accelMs2.toFixed(3)} m/s²
                  {analysis.velocitiesMs.length > 0 && ` · v₁ = ${analysis.velocitiesMs[0].toFixed(2)} m/s`}
                </div>
              )}
            </>
          ) : (
            <p className="text-xs opacity-75 leading-relaxed">
              可直接点击标尺任意位置或微调按钮定位红线读数（精确到 0.01 cm）。若实验台上有已打点的纸带，打开此面板将自动并排呈现纸带供逐点测量。
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
 * 4. 双缝干涉测量头目镜视场（暗室红/绿/紫干涉亮纹 + 可移分划板叉丝）
 * ============================================================================ */
const EyepieceInterferenceLoupe: React.FC<{
  item: ApparatusInstance
  allApparatus: ApparatusInstance[]
  outputs: Record<string, Record<string, unknown>>
  dark: boolean
  subcardClass: string
  onParam: (k: string, v: number) => void
  onRecord: (reading: string) => void
}> = ({ item, allApparatus, outputs, dark, subcardClass, onParam, onRecord }) => {
  const readingMm = Number(item.params.drumReadingMm ?? 12.45)
  const screen = allApparatus.find((a) => a.type === 'light-screen')
  const screenOut = screen ? outputs[screen.id] : undefined
  const fringeMm = Math.max(0.4, Number(screenOut?.interferenceFringeMm ?? 1.062))
  const wl = Number(screenOut?.interferenceWavelengthNm ?? 632)
  const color = wavelengthToHex(wl)
  const [markA, setMarkA] = useState<number | null>(null)

  const pxPerMm = 26
  const cx = 140
  const nudge = (d: number) => onParam('drumReadingMm', Number(Math.max(0, Math.min(25, readingMm + d)).toFixed(2)))

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
      <div className="flex justify-center">
        <svg viewBox="0 0 280 280" className="w-[260px] h-[260px] rounded-full bg-black border-4 border-slate-700 shadow-2xl">
          <defs>
            <clipPath id="eyepieceClip">
              <circle cx={140} cy={140} r={126} />
            </clipPath>
          </defs>
          <g clipPath="url(#eyepieceClip)">
            <rect x={0} y={0} width={280} height={280} fill="#05070c" />
            {/* Monochromatic interference fringes shifting smoothly as micrometer handwheel turns */}
            {Array.from({ length: 17 }, (_, i) => i - 8).map((k) => {
              const x = cx + (k * fringeMm - (readingMm - 12.45)) * pxPerMm
              const intensity = Math.exp(-(k * k) / 18)
              return (
                <rect
                  key={k}
                  x={x - (fringeMm * pxPerMm) * 0.24}
                  y={10}
                  width={Math.max(6, fringeMm * pxPerMm * 0.48)}
                  height={260}
                  fill={color}
                  opacity={0.22 + intensity * 0.72}
                />
              )
            })}
            {/* Fixed eyepiece crosshair reticle */}
            <line x1={140} y1={10} x2={140} y2={270} stroke="#ffffff" strokeWidth={1.2} opacity={0.9} />
            <line x1={10} y1={140} x2={270} y2={140} stroke="#ffffff" strokeWidth={1.2} opacity={0.9} />
            <circle cx={140} cy={140} r={22} fill="none" stroke="#ffffff" strokeWidth={1} opacity={0.55} />
          </g>
        </svg>
      </div>

      <div className={`rounded-2xl p-4 space-y-3 ${subcardClass}`}>
        <div className="flex items-baseline justify-between">
          <span className="text-xs opacity-75">手轮分划板读数</span>
          <span className="text-2xl font-mono font-bold text-[#3056d3]">{readingMm.toFixed(2)} mm</span>
        </div>
        <div className="text-xs font-mono opacity-85">
          入射光 λ = {wl} nm · 理论条纹间距 Δx = {fringeMm.toFixed(3)} mm
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[-1, -0.2, -0.05, -0.01, 0.01, 0.05, 0.2, 1].map((d, i) => (
            <button
              key={i}
              type="button"
              onClick={() => nudge(d)}
              className={`px-2 py-1 rounded-lg text-xs font-mono font-semibold ${
                dark ? 'bg-white/10 hover:bg-white/20' : 'bg-white/80 hover:bg-white'
              }`}
            >
              {d > 0 ? `+${d}` : d}
            </button>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={25}
          step={0.01}
          value={readingMm}
          onChange={(e) => onParam('drumReadingMm', Number(parseFloat(e.target.value).toFixed(2)))}
          className="w-full accent-[#3056d3]"
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMarkA(readingMm)}
            className="flex-1 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
          >
            标定起始亮纹 a₁{markA !== null ? ` (${markA.toFixed(2)})` : ''}
          </button>
          <button
            type="button"
            onClick={() =>
              onRecord(
                markA !== null
                  ? `a=${readingMm.toFixed(2)}mm (Δ=${Math.abs(readingMm - markA).toFixed(2)}mm)`
                  : `${readingMm.toFixed(2)} mm`
              )
            }
            className="flex-1 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            记入读数
          </button>
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
 * 5. 电子秒表精密计时与计次面板 (含单摆周期平均计算)
 * ============================================================================ */
const StopwatchLoupe: React.FC<{
  item: ApparatusInstance
  simStatus: string
  simTime: number
  dark: boolean
  subcardClass: string
  onToggleRun: () => void
  onReset: () => void
  onRecord: (label: string, reading: string) => void
}> = ({ item, simStatus, simTime, dark, subcardClass, onToggleRun, onReset, onRecord }) => {
  const t = Math.max(0, simTime - Number(item.params.offsetSec ?? 0))
  const [laps, setLaps] = useState<number[]>([])

  const avgDelta = useMemo(() => {
    if (laps.length < 2) return null
    return (laps[laps.length - 1] - laps[0]) / (laps.length - 1)
  }, [laps])

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
      <div className="rounded-2xl bg-slate-900 text-emerald-300 p-6 flex flex-col items-center justify-center border border-slate-700 shadow-inner">
        <div className="text-xs uppercase tracking-widest text-slate-400 mb-2">电子秒表 · 0.01s</div>
        <div className="text-5xl font-mono font-bold tracking-wider">{t.toFixed(2)} s</div>
        <div className="flex gap-2.5 mt-5">
          <button
            type="button"
            onClick={onToggleRun}
            className="px-4 py-2 rounded-xl bg-[#3056d3] hover:bg-[#2546b8] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            {simStatus === 'running' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{simStatus === 'running' ? '暂停' : '开始'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLaps((prev) => [...prev, t])
              onRecord('秒表计次', `${t.toFixed(2)} s`)
            }}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Flag className="w-4 h-4" />
            <span>计次 (Lap)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLaps([])
              onReset()
            }}
            className="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold flex items-center gap-1"
          >
            <RotateCcw className="w-4 h-4" />
            <span>归零</span>
          </button>
        </div>
      </div>

      <div className={`rounded-2xl p-4 space-y-2.5 ${subcardClass}`}>
        <div className="text-xs font-semibold">计次分段时间表 ({laps.length})</div>
        {laps.length === 0 ? (
          <p className="text-xs opacity-75">点击「开始」后在摆球每次经过平衡位置时按「计次」，将自动计算平均周期。</p>
        ) : (
          <div className="space-y-1 max-h-36 overflow-y-auto font-mono text-xs">
            {laps.map((lv, idx) => (
              <div key={idx} className={`flex justify-between px-2.5 py-1 rounded-lg ${dark ? 'bg-white/8' : 'bg-white/75'}`}>
                <span>第 {idx + 1} 次</span>
                <span>{lv.toFixed(2)} s</span>
                <span className="text-[#3056d3]">{idx > 0 ? `+${(lv - laps[idx - 1]).toFixed(2)} s` : '--'}</span>
              </div>
            ))}
          </div>
        )}
        {avgDelta !== null && (
          <div className="text-xs font-mono font-bold text-emerald-600 pt-1">
            平均间隔 Δt = {avgDelta.toFixed(3)} s
          </div>
        )}
      </div>
    </div>
  )
}

/* ============================================================================
 * 6. 指针电表 & 弹簧测力计高精度反视差放大镜
 * ============================================================================ */
const AnalogMeterLoupe: React.FC<{
  item: ApparatusInstance
  simOutput?: Record<string, unknown>
  dark: boolean
  subcardClass: string
  onParam: (k: string, v: string | number) => void
  onRecord: (reading: string) => void
}> = ({ item, simOutput, dark, subcardClass, onParam, onRecord }) => {
  const isCenterZero = item.type === 'galvanometer'
  let value = 0
  let maxVal = 3
  let unit = 'V'
  let symbol = 'V'
  let decimals = 2

  if (item.type === 'ammeter') {
    value = Number(simOutput?.current ?? 0)
    maxVal = Number(item.params.range ?? 0.6)
    unit = 'A'
    symbol = 'A'
    decimals = 3
  } else if (item.type === 'voltmeter') {
    value = Number(simOutput?.voltage ?? 0)
    maxVal = Number(item.params.range ?? 3)
    unit = 'V'
    symbol = 'V'
    decimals = 2
  } else if (item.type === 'galvanometer') {
    value = Number(simOutput?.currentMicroA ?? 0)
    maxVal = 300
    unit = 'μA'
    symbol = 'G'
    decimals = 1
  } else if (item.type === 'microammeter') {
    value = Number(simOutput?.currentMicroA ?? 0)
    maxVal = Number(item.params.rangeMicroA ?? 100)
    unit = 'μA'
    symbol = 'μA'
    decimals = 1
  } else if (item.type === 'spring-scale') {
    value = Number(simOutput?.tensionN ?? 0)
    maxVal = Number(item.params.maxForce ?? 5)
    unit = 'N'
    symbol = 'F'
    decimals = 2
  }

  const ratio = isCenterZero
    ? Math.max(-1.05, Math.min(1.05, value / maxVal))
    : Math.max(0, Math.min(1.05, value / maxVal))
  const angleDeg = isCenterZero ? ratio * 52 : -52 + ratio * 104

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
      <div className="rounded-2xl bg-[#f8fafc] border border-slate-300 p-4 flex justify-center shadow-inner">
        <svg viewBox="0 0 320 190" className="w-full max-w-[320px] h-[185px]">
          {/* Anti-parallax mirror arc */}
          <path d="M 46 150 A 128 128 0 0 1 274 150" fill="none" stroke="#cbd5e1" strokeWidth={10} />
          {/* 30 fine scale ticks */}
          {Array.from({ length: 31 }).map((_, i) => {
            const frac = i / 30
            const deg = -52 + frac * 104
            const rad = ((deg - 90) * Math.PI) / 180
            const isMaj = i % 5 === 0
            const rOut = 136
            const rIn = isMaj ? 116 : 125
            const x1 = 160 + Math.cos(rad) * rIn
            const y1 = 178 + Math.sin(rad) * rIn
            const x2 = 160 + Math.cos(rad) * rOut
            const y2 = 178 + Math.sin(rad) * rOut
            const lx = 160 + Math.cos(rad) * 98
            const ly = 178 + Math.sin(rad) * 98
            const labelVal = isCenterZero ? -maxVal + frac * maxVal * 2 : frac * maxVal
            return (
              <g key={i}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#0f172a" strokeWidth={isMaj ? 2.2 : 1.1} />
                {isMaj && (
                  <text x={lx} y={ly + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#1e293b" fontFamily="Consolas, monospace">
                    {Math.abs(labelVal) >= 10 ? labelVal.toFixed(0) : labelVal.toFixed(1)}
                  </text>
                )}
              </g>
            )
          })}
          <text x={160} y={128} textAnchor="middle" fontSize={22} fontWeight={800} fill="#3056d3">
            {symbol}
          </text>
          {/* Knife-edge crimson pointer needle */}
          <g transform={`rotate(${angleDeg}, 160, 178)`}>
            <line x1={160} y1={178} x2={160} y2={42} stroke="#dc2626" strokeWidth={2.6} strokeLinecap="round" />
            <circle cx={160} cy={178} r={9} fill="#1e293b" stroke="#94a3b8" strokeWidth={2} />
          </g>
        </svg>
      </div>

      <div className={`rounded-2xl p-4 space-y-3 ${subcardClass}`}>
        <div className="flex items-baseline justify-between">
          <span className="text-xs opacity-75">表盘精密示数</span>
          <span className="text-3xl font-mono font-bold text-[#3056d3]">
            {value.toFixed(decimals)} <span className="text-sm font-normal">{unit}</span>
          </span>
        </div>
        <div className="text-xs opacity-80">
          当前量程：{isCenterZero ? `-${maxVal} ~ +${maxVal} ${unit}` : `0 ~ ${maxVal} ${unit}`}（30 格分度）
        </div>
        {(item.type === 'ammeter' || item.type === 'voltmeter' || item.type === 'spring-scale') && (
          <div className="flex gap-1.5">
            {(item.type === 'ammeter'
              ? ['0.6', '3']
              : item.type === 'voltmeter'
                ? ['3', '15']
                : ['2.5', '5', '10']
            ).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => onParam(item.type === 'spring-scale' ? 'maxForce' : 'range', opt)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  String(maxVal) === opt ? 'bg-[#3056d3] text-white' : dark ? 'bg-white/10' : 'bg-white/80'
                }`}
              >
                量程 {opt} {unit}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => onRecord(`${value.toFixed(decimals)} ${unit}`)}
          className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <ClipboardPlus className="w-3.5 h-3.5" />
          <span>记入读数记录表</span>
        </button>
      </div>
    </div>
  )
}

/* ============================================================================
 * 7. 多用电表高清切档与欧姆调零台
 * ============================================================================ */
const MultimeterLoupe: React.FC<{
  item: ApparatusInstance
  simOutput?: Record<string, unknown>
  dark: boolean
  subcardClass: string
  onParam: (k: string, v: string | number) => void
  onRecord: (reading: string) => void
}> = ({ item, simOutput, dark, subcardClass, onParam, onRecord }) => {
  const mode = String(item.params.mode ?? 'ohm-x10')
  const zeroTrim = Number(item.params.zeroTrim ?? 0)
  const ohm = simOutput?.measuredOhm as number | undefined

  let mainText = 'OL'
  if (mode === 'dcv-10') mainText = `${Number(simOutput?.voltage ?? 0).toFixed(2)} V`
  else if (mode === 'dca-500') mainText = `${Number(simOutput?.currentMa ?? 0).toFixed(1)} mA`
  else if (typeof ohm === 'number' && Number.isFinite(ohm) && ohm <= 99999) {
    mainText = `${(ohm + zeroTrim * 0.2).toFixed(1)} Ω`
  } else {
    mainText = '∞ (开路/反偏)'
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
      <div className="rounded-2xl bg-[#9cb19c] border-4 border-amber-500 p-6 text-slate-900 flex flex-col items-center justify-center shadow-inner">
        <div className="text-xs font-bold tracking-widest opacity-70 mb-1">MULTIMETER · {mode.toUpperCase()}</div>
        <div className="text-4xl font-mono font-black tracking-tight">{mainText}</div>
      </div>

      <div className={`rounded-2xl p-4 space-y-3 ${subcardClass}`}>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['ohm-x1', 'Ω ×1'],
            ['ohm-x10', 'Ω ×10'],
            ['ohm-x100', 'Ω ×100'],
            ['dcv-10', 'DCV 10V'],
            ['dca-500', 'DCA 500mA']
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => onParam('mode', k)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold ${
                mode === k ? 'bg-amber-500 text-white' : dark ? 'bg-white/10' : 'bg-white/80'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span>欧姆调零：</span>
          <button type="button" onClick={() => onParam('zeroTrim', Number((zeroTrim - 0.5).toFixed(1)))} className="p-1 rounded bg-white/15"><Minus className="w-3.5 h-3.5" /></button>
          <span className="font-mono w-10 text-center">{zeroTrim.toFixed(1)}</span>
          <button type="button" onClick={() => onParam('zeroTrim', Number((zeroTrim + 0.5).toFixed(1)))} className="p-1 rounded bg-white/15"><Plus className="w-3.5 h-3.5" /></button>
        </div>
        <button
          type="button"
          onClick={() => onRecord(`${mainText} [${mode}]`)}
          className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <ClipboardPlus className="w-3.5 h-3.5" />
          <span>记入读数记录表</span>
        </button>
      </div>
    </div>
  )
}

/* ============================================================================
 * 8. 数字天平 / 压强传感器 / 液柱温度计高清读数台
 * ============================================================================ */
const DigitalInstrumentLoupe: React.FC<{
  item: ApparatusInstance
  simOutput?: Record<string, unknown>
  dark: boolean
  subcardClass: string
  onParam: (k: string, v: number) => void
  onRecord: (reading: string) => void
}> = ({ item, simOutput, subcardClass, onParam, onRecord }) => {
  let title = ''
  let reading = ''
  let accent = '#38bdf8'

  if (item.type === 'digital-scale') {
    const panMass = Number(simOutput?.measuredMassG ?? 0)
    const net = Math.max(0, panMass + Number(item.params.sampleMassG ?? 0) - Number(item.params.tareG ?? 0))
    title = '高精度电子天平 (0.01 g)'
    reading = `${net.toFixed(2)} g`
    accent = '#22c55e'
  } else if (item.type === 'pressure-sensor') {
    const kPa = Number(simOutput?.coupledPressureKPa ?? item.params.pressureKPa ?? 101.3)
    title = 'DIS 数字气体压强传感器'
    reading = `${kPa.toFixed(2)} kPa`
    accent = '#fb923c'
  } else {
    const t = Number(simOutput?.coupledTempC ?? item.params.temperatureC ?? 25)
    title = '实验室玻璃液柱温度计 (-10 ~ 110 °C)'
    reading = `${t.toFixed(1)} °C`
    accent = '#ef4444'
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
      <div className="rounded-2xl bg-slate-950 p-6 flex flex-col items-center justify-center border border-slate-700 shadow-inner">
        <div className="text-xs text-slate-400 mb-2">{title}</div>
        <div className="text-4xl font-mono font-bold" style={{ color: accent }}>
          {reading}
        </div>
      </div>

      <div className={`rounded-2xl p-4 space-y-3 ${subcardClass}`}>
        {item.type === 'digital-scale' && (
          <button
            type="button"
            onClick={() => {
              const panMass = Number(simOutput?.measuredMassG ?? 0) + Number(item.params.sampleMassG ?? 0)
              onParam('tareG', Number(panMass.toFixed(2)))
            }}
            className="w-full py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
          >
            一键去皮归零 (TARE)
          </button>
        )}
        <button
          type="button"
          onClick={() => onRecord(reading)}
          className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <ClipboardPlus className="w-3.5 h-3.5" />
          <span>记入读数记录表</span>
        </button>
      </div>
    </div>
  )
}
