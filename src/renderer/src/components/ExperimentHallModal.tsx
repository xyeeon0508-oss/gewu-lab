import React, { useMemo, useState } from 'react'
import { BookOpen, CheckCircle2, Clock, Play, Search, X } from 'lucide-react'
import type { SceneDocument } from '@renderer/core/types'
import {
  MANDATORY_EXPERIMENTS_21,
  type CurriculumModule
} from '@renderer/presets'
import { useLabStore } from '@renderer/store/useLabStore'
import { getGlassPanelClass, getSubcardClass } from './glassTheme'

const MODULES: (CurriculumModule | '全部')[] = [
  '全部',
  '必修1',
  '必修2',
  '必修3',
  '选必1',
  '选必2',
  '选必3'
]

interface ExperimentHallModalProps {
  open: boolean
  onClose: () => void
  onLoadPreset: (doc: SceneDocument, title: string) => void
}

export const ExperimentHallModal: React.FC<ExperimentHallModalProps> = ({
  open,
  onClose,
  onLoadPreset
}) => {
  const [activeModule, setActiveModule] = useState<CurriculumModule | '全部'>('全部')
  const [query, setQuery] = useState('')
  const settings = useLabStore((s) => s.settings)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return MANDATORY_EXPERIMENTS_21.filter((item) => {
      if (activeModule !== '全部' && item.module !== activeModule) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.discipline.toLowerCase().includes(q) ||
        item.principle.toLowerCase().includes(q)
      )
    })
  }, [activeModule, query])

  if (!open) return null

  const dark = settings.darkRoom
  const glassClass = getGlassPanelClass(settings.glassStyle, dark)
  const subcardClass = getSubcardClass(dark)
  const playableCount = MANDATORY_EXPERIMENTS_21.filter((e) => e.status === 'playable').length

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-950/35 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-5xl max-h-[84vh] rounded-[24px] flex flex-col overflow-hidden ${glassClass} ${
          dark ? 'text-slate-100' : 'text-[#1c2333]'
        }`}
      >
        {/* Header */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between gap-4 ${
            dark ? 'border-white/12' : 'border-white/50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-[#3056d3] text-white flex items-center justify-center shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">
                高中物理课标 · 21 个学生必做实验大厅
              </h2>
              <p className={`text-xs ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                {playableCount >= MANDATORY_EXPERIMENTS_21.length ? (
                  <>
                    全部 <span className="font-semibold text-emerald-600">{playableCount} / {MANDATORY_EXPERIMENTS_21.length}</span> 个高中物理课标必做实验已开放严谨 3D 交互预设，支持一键加载与现场探究
                  </>
                ) : (
                  <>
                    当前已开放 <span className="font-semibold text-[#3056d3]">{playableCount}</span> 个可交互 .gewu 预设（其余实验按 Phase 1–5 规划持续补全）
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors ${
              dark ? 'hover:bg-white/12 text-slate-300' : 'hover:bg-white/60 text-slate-600'
            }`}
            title="关闭实验大厅"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Bar */}
        <div
          className={`px-6 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${
            dark ? 'border-white/10' : 'border-white/40'
          }`}
        >
          <div className="flex flex-wrap gap-1.5">
            {MODULES.map((mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => setActiveModule(mod)}
                className={`px-3 py-1 rounded-xl text-xs font-medium transition-all ${
                  activeModule === mod
                    ? 'bg-[#3056d3] text-white shadow-sm'
                    : dark
                      ? 'bg-white/8 text-slate-300 hover:bg-white/15'
                      : 'bg-white/55 text-slate-700 hover:bg-white/85'
                }`}
              >
                {mod}
              </button>
            ))}
          </div>

          <div className="relative w-60">
            <Search
              className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${
                dark ? 'text-slate-400' : 'text-slate-500'
              }`}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索实验名称或物理原理..."
              className={`w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border focus:outline-none ${
                dark
                  ? 'bg-white/10 border-white/15 text-white placeholder:text-slate-400'
                  : 'bg-white/65 border-white/70 text-slate-800 placeholder:text-slate-400 focus:bg-white'
              }`}
            />
          </div>
        </div>

        {/* 21-Experiment Card Wall */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((exp) => {
            const isPlayable = exp.status === 'playable' && Boolean(exp.document)
            return (
              <div
                key={exp.id}
                className={`rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all ${subcardClass} ${
                  isPlayable
                    ? 'ring-1 ring-[#3056d3]/35 hover:-translate-y-0.5 hover:shadow-md'
                    : 'opacity-80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono font-bold text-[#3056d3]">
                        #{String(exp.index).padStart(2, '0')}
                      </span>
                      <span
                        className={`text-[10.5px] px-2 py-0.5 rounded-md font-medium ${
                          dark ? 'bg-white/10 text-slate-200' : 'bg-[#3056d3]/10 text-[#3056d3]'
                        }`}
                      >
                        {exp.module} · {exp.discipline}
                      </span>
                    </div>

                    {isPlayable ? (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600 bg-emerald-500/12 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>可运行</span>
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full ${
                          dark ? 'bg-white/8 text-slate-400' : 'bg-slate-400/15 text-slate-500'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{exp.phaseLabel}</span>
                      </span>
                    )}
                  </div>

                  <h3 className="text-[13.5px] font-semibold mt-2 leading-snug">{exp.title}</h3>
                  <p
                    className={`text-[11.5px] mt-1 leading-relaxed ${
                      dark ? 'text-slate-300/85' : 'text-slate-600'
                    }`}
                  >
                    {exp.summary}
                  </p>
                  <div
                    className={`text-[10.5px] mt-2 font-mono ${
                      dark ? 'text-sky-300/85' : 'text-slate-500'
                    }`}
                  >
                    原理：{exp.principle}
                  </div>
                </div>

                {isPlayable ? (
                  <button
                    type="button"
                    onClick={() => {
                      onLoadPreset(exp.document!, exp.title)
                      onClose()
                    }}
                    className="w-full py-2 rounded-xl bg-[#3056d3] hover:bg-[#2546b8] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>一键加载至实验台</span>
                  </button>
                ) : (
                  <div
                    className={`w-full py-1.5 rounded-xl text-center text-[11px] font-medium ${
                      dark ? 'bg-white/6 text-slate-400' : 'bg-slate-400/10 text-slate-500'
                    }`}
                  >
                    已纳入课标路线图 · {exp.phaseLabel} 上线
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
