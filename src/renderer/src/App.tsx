import React, { useCallback, useEffect, useRef, useState } from 'react'
import { History, X } from 'lucide-react'
import { registerAllApparatus } from '@renderer/apparatus'
import { apparatusRegistry } from '@renderer/core/registry'
import { findFreeBenchSpot } from '@renderer/core/placement'
import { deserializeScene, serializeScene } from '@renderer/core/serializer'
import type { SceneDocument } from '@renderer/core/types'
import { checkSceneSimulatable } from '@renderer/engines'
import { StorageService } from '@renderer/services/storage'
import { useLabStore } from '@renderer/store/useLabStore'
import { Toolbar } from '@renderer/components/Toolbar'
import { ApparatusDock } from '@renderer/components/ApparatusDock'
import { Workbench } from '@renderer/components/Workbench'
import { Workbench3D } from '@renderer/components/Workbench3D'
import { InspectorPanel } from '@renderer/components/InspectorPanel'
import { ExperimentHallModal } from '@renderer/components/ExperimentHallModal'
import { PrecisionInstrumentModal } from '@renderer/components/PrecisionInstrumentModal'
import { getGlassPanelClass } from '@renderer/components/glassTheme'

registerAllApparatus()

function isTextInputFocused(): boolean {
  const el = document.activeElement
  if (!el) return false
  const tag = el.tagName.toLowerCase()
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    (el as HTMLElement).isContentEditable
  )
}

export const App: React.FC = () => {
  const stageContainerRef = useRef<HTMLElement>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [hallOpen, setHallOpen] = useState(false)
  const [precisionId, setPrecisionId] = useState<string | null>(null)
  const [draftOffer, setDraftOffer] = useState<{
    savedAt: string
    title: string
    count: number
    json: string
  } | null>(null)

  const meta = useLabStore((s) => s.meta)
  const isDirty = useLabStore((s) => s.isDirty)
  const settings = useLabStore((s) => s.settings)
  const apparatus = useLabStore((s) => s.apparatus)
  const connections = useLabStore((s) => s.connections)
  const simStatus = useLabStore((s) => s.simStatus)
  const toast = useLabStore((s) => s.toast)

  const addApparatus = useLabStore((s) => s.addApparatus)
  const newScene = useLabStore((s) => s.newScene)
  const loadSceneDocument = useLabStore((s) => s.loadSceneDocument)
  const toSceneDocument = useLabStore((s) => s.toSceneDocument)
  const markSaved = useLabStore((s) => s.markSaved)
  const showToast = useLabStore((s) => s.showToast)
  const clearToast = useLabStore((s) => s.clearToast)
  const stepSimulation = useLabStore((s) => s.stepSimulation)
  const toggleSimRunning = useLabStore((s) => s.toggleSimRunning)
  const resetSimulation = useLabStore((s) => s.resetSimulation)

  // Detect recoverable autosave draft on initial mount
  useEffect(() => {
    const draft = StorageService.loadDraft()
    if (draft && draft.count > 0) {
      setDraftOffer(draft)
    }
  }, [])

  // Debounced localStorage autosave whenever scene has apparatus
  useEffect(() => {
    if (apparatus.length === 0) return
    const timer = window.setTimeout(() => {
      const state = useLabStore.getState()
      const json = serializeScene(state.toSceneDocument())
      StorageService.saveDraft(json, {
        title: state.meta.title,
        count: state.apparatus.length
      })
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [apparatus, connections, meta.title, settings])

  // Sync window title + dirty state to Electron main process (and browser beforeunload guard)
  useEffect(() => {
    const title = `${meta.title}${isDirty ? ' *' : ''} - 格物云实验 (GeWu Lab)`
    void StorageService.setWindowTitle(title)
    void StorageService.setDirty(isDirty)

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [meta.title, isDirty])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => clearToast(), 3400)
    return () => window.clearTimeout(timer)
  }, [toast, clearToast])

  useEffect(() => {
    if (simStatus !== 'running') return
    let rafId = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
      last = now
      stepSimulation(dt)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [simStatus, stepSimulation])

  const handleNew = useCallback(() => {
    newScene()
    StorageService.clearDraft()
    setDraftOffer(null)
    showToast('已新建空白实验台', 'info')
  }, [newScene, showToast])

  const handleOpen = useCallback(async () => {
    try {
      const res = await StorageService.openScene()
      if (res.canceled || !res.content) return
      const { document, warnings } = deserializeScene(res.content)
      loadSceneDocument(document, { filePath: res.filePath, fileName: res.fileName })
      setDraftOffer(null)
      if (warnings.length > 0) {
        showToast(`已打开 ${res.fileName ?? '实验档案'}（含 ${warnings.length} 条兼容提示）`, 'info')
      } else {
        showToast(`已成功打开 ${res.fileName ?? document.meta.title}`, 'success')
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '打开实验文件失败', 'error')
    }
  }, [loadSceneDocument, showToast])

  const handleSave = useCallback(
    async (forceSaveAs = false): Promise<boolean> => {
      try {
        const state = useLabStore.getState()
        const json = serializeScene(toSceneDocument())
        const res = await StorageService.saveScene(json, {
          filePath: forceSaveAs ? null : state.filePath,
          suggestedName: state.meta.title || '未命名实验',
          forceSaveAs
        })
        if (res.canceled) return false
        markSaved({ filePath: res.filePath, fileName: res.fileName })
        StorageService.clearDraft()
        setDraftOffer(null)
        showToast(`已保存至 ${res.fileName ?? '本地 .gewu 档案'}`, 'success')
        return true
      } catch (err) {
        showToast(err instanceof Error ? err.message : '保存实验文件失败', 'error')
        return false
      }
    },
    [toSceneDocument, markSaved, showToast]
  )

  const handleLoadPreset = useCallback(
    (doc: SceneDocument, title: string) => {
      const currentGlass = useLabStore.getState().settings.glassStyle
      const currentPerf = useLabStore.getState().settings.performanceMode
      loadSceneDocument({
        ...doc,
        settings: {
          ...doc.settings,
          glassStyle: currentGlass,
          performanceMode: currentPerf
        }
      })
      setDraftOffer(null)
      showToast(`已加载实验预设：${title}`, 'success')
    },
    [loadSceneDocument, showToast]
  )

  const handleRestoreDraft = useCallback(() => {
    if (!draftOffer) return
    try {
      const { document } = deserializeScene(draftOffer.json)
      loadSceneDocument(document)
      setDraftOffer(null)
      showToast(`已恢复上次草稿：${document.meta.title}`, 'success')
    } catch {
      StorageService.clearDraft()
      setDraftOffer(null)
      showToast('草稿数据已损坏，已清理', 'error')
    }
  }, [draftOffer, loadSceneDocument, showToast])

  const handleToggleRun = useCallback(() => {
    const state = useLabStore.getState()
    if (state.simStatus === 'running') {
      toggleSimRunning()
      return
    }
    const check = checkSceneSimulatable(state.apparatus, state.connections)
    if (!check.ok) {
      showToast(check.reason, 'info')
      return
    }
    toggleSimRunning()
  }, [toggleSimRunning, showToast])

  const handleResetRun = useCallback(() => {
    resetSimulation()
    showToast('已停止仿真并归零计时', 'info')
  }, [resetSimulation, showToast])

  const handleToggleFullscreen = useCallback(async () => {
    try {
      const next = await StorageService.toggleFullscreen()
      setIsFullscreen(next)
    } catch {
      // Ignore fullscreen denial in restricted contexts
    }
  }, [])

  // AABB non-overlapping smart bench placement (never piles up even past 13+ items!)
  const handleQuickPlace = useCallback(
    (type: string) => {
      const def = apparatusRegistry.get(type)
      if (!def) return
      const state = useLabStore.getState()
      const spot = findFreeBenchSpot(def, state.apparatus, {
        gridStep: state.settings.gridSnap ? Math.max(20, state.settings.gridSize) : 40
      })
      addApparatus(type, spot.x, spot.y, 0)
    },
    [addApparatus]
  )

  // Electron native menu & close-guard IPC listener
  useEffect(() => {
    const api = window.gewuAPI
    if (!api) {
      const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement))
      document.addEventListener('fullscreenchange', onFs)
      return () => document.removeEventListener('fullscreenchange', onFs)
    }

    void api.isFullscreen().then(setIsFullscreen)
    const offFs = api.onFullscreenChanged(setIsFullscreen)
    const offMenu = api.onMenuAction((action) => {
      const store = useLabStore.getState()
      switch (action) {
        case 'new':
          handleNew()
          break
        case 'open':
          void handleOpen()
          break
        case 'save':
          void handleSave(false)
          break
        case 'save-as':
          void handleSave(true)
          break
        case 'save-and-quit':
          void handleSave(false).then((saved) => {
            if (saved) void StorageService.confirmClose()
          })
          break
        case 'undo':
          store.undo()
          break
        case 'redo':
          store.redo()
          break
      }
    })

    return () => {
      offFs()
      offMenu()
    }
  }, [handleNew, handleOpen, handleSave])

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()

      if (mod && key === 's') {
        e.preventDefault()
        void handleSave(e.shiftKey)
        return
      }
      if (mod && key === 'o') {
        e.preventDefault()
        void handleOpen()
        return
      }
      if (mod && key === 'n') {
        e.preventDefault()
        handleNew()
        return
      }

      if (isTextInputFocused()) return

      const store = useLabStore.getState()
      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) store.redo()
        else store.undo()
        return
      }
      if (mod && key === 'y') {
        e.preventDefault()
        store.redo()
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selectedId) {
          e.preventDefault()
          store.removeApparatus(store.selectedId)
        } else if (store.selectedConnectionId) {
          e.preventDefault()
          store.removeConnection(store.selectedConnectionId)
          store.showToast('已删除选中导线（按 Ctrl+Z 可撤销）', 'info')
        }
        return
      }
      if (key === 'r' && !mod && store.selectedId) {
        e.preventDefault()
        store.rotateApparatus(store.selectedId, 90)
        return
      }
      if (key === 'f' && !mod && store.selectedId) {
        e.preventDefault()
        const next = store.toggleApparatusFloating(store.selectedId)
        store.showToast(
          next ? '已开启空中悬停（不受重力坠落，仍可拖动）' : '已关闭悬停（受重力回落台面）',
          'info'
        )
        return
      }
      if (key === 'c' && !mod && store.selectedId) {
        e.preventDefault()
        store.requestFocusApparatus(store.selectedId)
        return
      }
      if (key === 'g' && !mod) {
        e.preventDefault()
        const next = store.toggleGroupMoveMode()
        store.showToast(
          next ? '已开启整体组合移动（拖动任一联动/接线器材可整体平移）' : '已切换为智能组合移动（拖底座整体移动，拖子件单独微调）',
          'info'
        )
        return
      }
      if (key === 'v' && !mod) {
        e.preventDefault()
        const nextVert = store.settings.viewMode === '3d' ? !store.settings.verticalBoard : true
        store.updateSettings({ viewMode: '3d', verticalBoard: nextVert })
        store.showToast(
          nextVert ? '已切换为 3D 竖直磁性演示台（无重力、正视操作）' : '已切换为 3D 水平实验桌（真实重力空间）',
          'info'
        )
        return
      }
      if ((e.key === 'Home' || (key === '0' && !mod)) && !e.shiftKey) {
        e.preventDefault()
        store.requestResetCamera()
        return
      }
      if (e.code === 'Space') {
        e.preventDefault()
        handleToggleRun()
        return
      }
      if (e.key === 'Escape' && hallOpen) {
        setHallOpen(false)
        return
      }
      if (e.key === 'F11' && !window.gewuAPI) {
        e.preventDefault()
        void handleToggleFullscreen()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleNew, handleOpen, handleSave, handleToggleRun, handleToggleFullscreen, hallOpen])

  const glassClass = getGlassPanelClass(settings.glassStyle, settings.darkRoom)

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden ${
        settings.darkRoom ? 'gw-ambient-darkroom' : 'gw-ambient-bg'
      }`}
    >
      {/* Full-bleed Spatial Lab Stage */}
      {settings.viewMode === '3d' ? (
        <Workbench3D
          onOpenHall={() => setHallOpen(true)}
          onLoadPreset={handleLoadPreset}
          onOpenPrecision={setPrecisionId}
        />
      ) : (
        <Workbench
          stageContainerRef={stageContainerRef}
          onOpenHall={() => setHallOpen(true)}
          onLoadPreset={handleLoadPreset}
        />
      )}

      {/* Floating Liquid Glass Chrome */}
      <Toolbar
        isFullscreen={isFullscreen}
        onNew={handleNew}
        onOpen={() => void handleOpen()}
        onSave={() => void handleSave(false)}
        onSaveAs={() => void handleSave(true)}
        onOpenHall={() => setHallOpen(true)}
        onToggleRun={handleToggleRun}
        onResetRun={handleResetRun}
        onToggleFullscreen={() => void handleToggleFullscreen()}
      />
      <ApparatusDock onQuickPlace={handleQuickPlace} />
      <InspectorPanel onOpenPrecision={setPrecisionId} />

      {/* Autosave Draft Recovery Banner */}
      {draftOffer && apparatus.length === 0 && (
        <div className="fixed top-[76px] left-1/2 -translate-x-1/2 z-30">
          <div
            className={`flex items-center gap-3 px-4 py-2 rounded-2xl text-xs ${glassClass} ${
              settings.darkRoom ? 'text-slate-100' : 'text-[#1c2333]'
            }`}
          >
            <History className="w-4 h-4 text-[#3056d3] shrink-0" />
            <span>
              检测到上次草稿「<strong>{draftOffer.title}</strong>」（{draftOffer.count} 件器材）
            </span>
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="px-2.5 py-1 rounded-xl bg-[#3056d3] hover:bg-[#2546b8] text-white font-semibold text-[11px]"
            >
              恢复草稿
            </button>
            <button
              type="button"
              onClick={() => {
                StorageService.clearDraft()
                setDraftOffer(null)
              }}
              className="p-1 rounded-lg hover:bg-slate-400/20"
              title="忽略并清除草稿"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 21-Experiment Hall Modal */}
      <ExperimentHallModal
        open={hallOpen}
        onClose={() => setHallOpen(false)}
        onLoadPreset={handleLoadPreset}
      />

      {/* High-Precision Vector Instrument Magnification & Measurement Bench */}
      <PrecisionInstrumentModal
        apparatusId={precisionId}
        onClose={() => setPrecisionId(null)}
      />

      {/* Glass Toast Feedback (positioned cleanly beneath top toolbar so it never overlaps bottom touch bar) */}
      {toast && (
        <div className="pointer-events-none fixed top-[74px] left-1/2 -translate-x-1/2 z-50">
          <div
            className={`px-4 py-2 rounded-2xl text-xs font-medium shadow-xl border backdrop-blur-md ${
              toast.tone === 'success'
                ? 'bg-emerald-600/90 text-white border-emerald-400/50'
                : toast.tone === 'error'
                  ? 'bg-red-600/90 text-white border-red-400/50'
                  : 'bg-slate-900/85 text-white border-white/20'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  )
}

export default App
