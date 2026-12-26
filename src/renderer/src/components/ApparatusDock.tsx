import React, { useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Plus, Search, Sparkles } from 'lucide-react'
import {
  APPARATUS_GROUP_META,
  CATEGORY_LIST,
  type ApparatusCategory,
  type ApparatusDefinition
} from '@renderer/core/types'
import { apparatusRegistry } from '@renderer/core/registry'
import { useLabStore } from '@renderer/store/useLabStore'
import { getGlassPanelClass, getSubcardClass } from './glassTheme'

export const DRAG_MIME_TYPE = 'application/x-gewu-apparatus'

interface ApparatusDockProps {
  onQuickPlace: (type: string) => void
}

export const ApparatusDock: React.FC<ApparatusDockProps> = ({ onQuickPlace }) => {
  const [collapsed, setCollapsed] = useState(false)
  const [activeCategory, setActiveCategory] = useState<ApparatusCategory | 'all'>('all')
  const [query, setQuery] = useState('')
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    measurement: true,
    hanging: true,
    circuit: false,
    optics: false,
    thermo: false,
    modern: false
  })

  const toggleGroup = (id: string) =>
    setExpandedGroups((prev) => ({ ...prev, [id]: !(prev[id] ?? false) }))

  const settings = useLabStore((s) => s.settings)
  const dark = settings.darkRoom
  const glassClass = getGlassPanelClass(settings.glassStyle, dark)
  const subcardClass = getSubcardClass(dark)

  const allDefs = apparatusRegistry.getAll()

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allDefs.length }
    for (const cat of CATEGORY_LIST) counts[cat.id] = 0
    for (const def of allDefs) counts[def.category] = (counts[def.category] ?? 0) + 1
    return counts
  }, [allDefs])

  const filtered = useMemo(
    () => apparatusRegistry.search(query, activeCategory),
    [query, activeCategory]
  )

  const featuredDefs = useMemo(
    () => allDefs.filter((d) => d.featured),
    [allDefs]
  )

  const groupedFiltered = useMemo(() => {
    return APPARATUS_GROUP_META.map((grp) => ({
      ...grp,
      items: filtered.filter((def) => (def.group ?? 'measurement') === grp.id)
    })).filter((g) => g.items.length > 0)
  }, [filtered])

  const handleDragStart = (event: React.DragEvent<HTMLElement>, def: ApparatusDefinition) => {
    event.dataTransfer.setData(DRAG_MIME_TYPE, def.type)
    event.dataTransfer.setData('text/plain', def.type)
    event.dataTransfer.effectAllowed = 'copy'
  }

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        title="展开实验器材库"
        className={`fixed left-3 top-[78px] z-20 px-2.5 py-3 rounded-[16px] flex flex-col items-center gap-1.5 text-xs font-medium transition-all ${glassClass} ${
          dark ? 'text-slate-100 hover:bg-white/15' : 'text-slate-800 hover:bg-white/60'
        }`}
      >
        <ChevronRight className="w-4 h-4" />
        <span className="[writing-mode:vertical-rl] tracking-widest text-[11px]">器材库</span>
      </button>
    )
  }

  const showFeaturedStrip = activeCategory === 'all' && !query.trim() && featuredDefs.length > 0

  return (
    <aside
      className={`fixed left-3 top-[78px] bottom-4 w-[262px] z-20 rounded-[18px] flex flex-col overflow-hidden transition-all ${glassClass} ${
        dark ? 'text-slate-100' : 'text-[#1c2333]'
      }`}
    >
      {/* Header & Search */}
      <div
        className={`p-3.5 pb-3 border-b space-y-2.5 ${
          dark ? 'border-white/12' : 'border-white/45'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-2">
            <span className="text-[13.5px] font-semibold tracking-wide">器材库</span>
            <span className={`text-[11px] font-mono ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
              {allDefs.length} 件
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="收起器材库"
            className={`p-1 rounded-lg transition-colors ${
              dark ? 'text-slate-300 hover:bg-white/12' : 'text-slate-500 hover:bg-white/60'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search
            className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${
              dark ? 'text-slate-400' : 'text-slate-500'
            }`}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜名称 / 拼音(gm,th) / 英文..."
            className={`w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border focus:outline-none transition-colors ${
              dark
                ? 'bg-white/10 border-white/15 text-white placeholder:text-slate-400 focus:border-sky-400/60'
                : 'bg-white/55 border-white/60 text-slate-800 placeholder:text-slate-400 focus:bg-white/85 focus:border-[#3056d3]/50'
            }`}
          />
        </div>

        {/* Category Chips (touch-friendly padding; 0-count chips disabled & muted) */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-all ${
              activeCategory === 'all'
                ? 'bg-[#3056d3] text-white shadow-sm'
                : dark
                  ? 'bg-white/8 text-slate-300 hover:bg-white/15'
                  : 'bg-white/45 text-slate-600 hover:bg-white/75'
            }`}
          >
            全部
          </button>
          {CATEGORY_LIST.map((cat) => {
            const count = categoryCounts[cat.id] ?? 0
            const isEmpty = count === 0
            const selected = activeCategory === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                disabled={isEmpty}
                title={isEmpty ? `${cat.label}模块器材将在后续阶段接入` : `${cat.label} (${count} 件)`}
                onClick={() => {
                  if (!isEmpty) setActiveCategory(cat.id)
                }}
                className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-all ${
                  isEmpty
                    ? dark
                      ? 'bg-white/4 text-slate-500 cursor-not-allowed opacity-45'
                      : 'bg-slate-400/10 text-slate-400 cursor-not-allowed opacity-55'
                    : selected
                      ? 'bg-[#3056d3] text-white shadow-sm'
                      : dark
                        ? 'bg-white/8 text-slate-300 hover:bg-white/15'
                        : 'bg-white/45 text-slate-600 hover:bg-white/75'
                }`}
              >
                {cat.shortLabel} {count}
              </button>
            )
          })}
        </div>
      </div>

      {/* Scrollable Featured + Grouped Apparatus List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3.5">
        {showFeaturedStrip && (
          <section className="space-y-1.5">
            <div
              className={`flex items-center gap-1 px-1 text-[10.5px] font-semibold tracking-wide ${
                dark ? 'text-amber-300' : 'text-amber-700'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>常用置顶</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {featuredDefs.map((def) => (
                <button
                  key={`fav-${def.type}`}
                  type="button"
                  draggable
                  onDragStart={(e) => handleDragStart(e, def)}
                  onClick={() => onQuickPlace(def.type)}
                  className={`px-2.5 py-1.5 rounded-xl text-left text-[11.5px] font-medium truncate transition-all hover:-translate-y-0.5 ${subcardClass} ${
                    dark ? 'hover:bg-white/14' : 'hover:bg-white/80'
                  }`}
                  title={`点击快速摆放或拖拽：${def.name}`}
                >
                  {def.name}
                </button>
              ))}
            </div>
          </section>
        )}

        {filtered.length === 0 ? (
          <div className="text-center py-10 px-3">
            <div className={`text-xs font-medium ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
              未找到匹配器材
            </div>
            <p className={`text-[11px] mt-1.5 leading-relaxed ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
              支持中文、拼音首字母（如 gm / th / dy）或英文（spring / resistor）检索。
            </p>
          </div>
        ) : (
          groupedFiltered.map((grp) => {
            const forceOpen = activeCategory !== 'all' || query.trim().length > 0
            const isOpen = forceOpen || (expandedGroups[grp.id] ?? false)
            return (
              <section key={grp.id} className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => !forceOpen && toggleGroup(grp.id)}
                  className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[11.5px] font-semibold tracking-wide transition-colors ${
                    dark
                      ? 'text-slate-300 hover:bg-white/8'
                      : 'text-slate-600 hover:bg-white/55'
                  }`}
                >
                  <span className="flex items-center gap-1">
                    {isOpen ? (
                      <ChevronDown className="w-3 h-3 opacity-75" />
                    ) : (
                      <ChevronRight className="w-3 h-3 opacity-75" />
                    )}
                    <span>{grp.label}</span>
                  </span>
                  <span className="font-mono opacity-80">{grp.items.length}</span>
                </button>

                {isOpen && (
                  <div className="space-y-1.5">
                    {grp.items.map((def) => {
                      const isDemo = def.engineStatus === 'demo'
                      return (
                        <div
                          key={def.type}
                          draggable
                          onDragStart={(e) => handleDragStart(e, def)}
                          onClick={() => onQuickPlace(def.type)}
                          className={`group rounded-2xl p-2.5 cursor-pointer active:scale-[0.99] transition-all hover:-translate-y-0.5 ${subcardClass} ${
                            dark ? 'hover:bg-white/12' : 'hover:bg-white/78'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`font-semibold truncate ${
                                    settings.projectionMode ? 'text-sm' : 'text-[12.5px]'
                                  }`}
                                >
                                  {def.name}
                                </span>
                                {isDemo ? (
                                  <span
                                    className={`text-[9.5px] px-1.5 py-0.5 rounded-md font-medium ${
                                      dark
                                        ? 'bg-amber-500/15 text-amber-300'
                                        : 'bg-amber-500/15 text-amber-700'
                                    }`}
                                  >
                                    演示模型 · {def.phaseTag ?? '规划中'}
                                  </span>
                                ) : (
                                  <span
                                    className={`text-[9.5px] px-1.5 py-0.5 rounded-md font-medium ${
                                      dark
                                        ? 'bg-emerald-500/18 text-emerald-300'
                                        : 'bg-emerald-500/12 text-emerald-700'
                                    }`}
                                  >
                                    物理联动
                                  </span>
                                )}
                              </div>
                              <p
                                className={`text-[10.5px] mt-1 line-clamp-1 ${
                                  dark ? 'text-slate-300/75' : 'text-slate-500'
                                }`}
                              >
                                {def.description}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                onQuickPlace(def.type)
                              }}
                              title="智能避让放置到实验台"
                              className={`p-1.5 rounded-xl transition-colors shrink-0 ${
                                dark
                                  ? 'bg-white/10 text-slate-200 hover:bg-[#3056d3] hover:text-white'
                                  : 'bg-white/75 text-slate-600 hover:bg-[#3056d3] hover:text-white'
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            )
          })
        )}
      </div>

      <div
        className={`px-3.5 py-2 border-t text-[10.5px] ${
          dark ? 'border-white/10 text-slate-400' : 'border-white/40 text-slate-500'
        }`}
      >
        点击卡片即可无重叠放置；支持触控单指旋转、双指缩放与直接点按器材按键
      </div>
    </aside>
  )
}
