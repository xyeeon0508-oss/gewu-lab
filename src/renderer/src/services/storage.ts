export interface OpenSceneResult {
  canceled: boolean
  filePath: string | null
  fileName: string | null
  content: string | null
}

export interface SaveSceneResult {
  canceled: boolean
  filePath: string | null
  fileName: string | null
}

export interface SaveSceneOptions {
  filePath?: string | null
  suggestedName?: string
  forceSaveAs?: boolean
}

function getDesktopAPI() {
  return typeof window !== 'undefined' ? window.gewuAPI : undefined
}

export const StorageService = {
  isDesktop(): boolean {
    return Boolean(getDesktopAPI())
  },

  async openScene(): Promise<OpenSceneResult> {
    const api = getDesktopAPI()
    if (api) {
      const res = await api.openFile()
      if (res.canceled || !res.content) {
        return { canceled: true, filePath: null, fileName: null, content: null }
      }
      return {
        canceled: false,
        filePath: res.filePath ?? null,
        fileName: res.fileName ?? null,
        content: res.content
      }
    }

    // Browser fallback: hidden file input
    return new Promise<OpenSceneResult>((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = '.gewu,.json,application/json'
      let settled = false

      const finish = (result: OpenSceneResult) => {
        if (settled) return
        settled = true
        resolve(result)
      }

      input.onchange = async () => {
        const file = input.files?.[0]
        if (!file) {
          finish({ canceled: true, filePath: null, fileName: null, content: null })
          return
        }
        const content = await file.text()
        finish({
          canceled: false,
          filePath: null,
          fileName: file.name,
          content
        })
      }

      input.oncancel = () => {
        finish({ canceled: true, filePath: null, fileName: null, content: null })
      }

      input.click()
    })
  },

  async saveScene(content: string, options: SaveSceneOptions = {}): Promise<SaveSceneResult> {
    const api = getDesktopAPI()
    const baseName = options.suggestedName?.trim() || '未命名实验'
    const fileName = baseName.endsWith('.gewu') ? baseName : `${baseName}.gewu`

    if (api) {
      const res = options.forceSaveAs
        ? await api.saveFileAs({ content, suggestedName: fileName })
        : await api.saveFile({ content, filePath: options.filePath, suggestedName: fileName })
      if (res.canceled) {
        return { canceled: true, filePath: null, fileName: null }
      }
      return {
        canceled: false,
        filePath: res.filePath ?? null,
        fileName: res.fileName ?? fileName
      }
    }

    // Browser fallback: Blob download
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = fileName
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(url)

    return {
      canceled: false,
      filePath: null,
      fileName
    }
  },

  async toggleFullscreen(): Promise<boolean> {
    const api = getDesktopAPI()
    if (api) {
      return api.toggleFullscreen()
    }
    if (document.fullscreenElement) {
      await document.exitFullscreen()
      return false
    }
    await document.documentElement.requestFullscreen()
    return true
  },

  async setWindowTitle(title: string): Promise<void> {
    const api = getDesktopAPI()
    if (api) {
      await api.setWindowTitle(title)
    }
    if (typeof document !== 'undefined') {
      document.title = title
    }
  },

  async setDirty(dirty: boolean): Promise<void> {
    const api = getDesktopAPI()
    if (api) {
      await api.setDirty(dirty)
    }
  },

  async confirmClose(): Promise<void> {
    const api = getDesktopAPI()
    if (api) {
      await api.confirmClose()
    }
  },

  saveDraft(json: string, meta: { title: string; count: number }): void {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(
        'gewu_autosave_draft_v1',
        JSON.stringify({
          savedAt: new Date().toISOString(),
          title: meta.title,
          count: meta.count,
          json
        })
      )
    } catch {
      // Ignore quota / private mode failures
    }
  },

  loadDraft(): { savedAt: string; title: string; count: number; json: string } | null {
    try {
      if (typeof localStorage === 'undefined') return null
      const raw = localStorage.getItem('gewu_autosave_draft_v1')
      if (!raw) return null
      const parsed = JSON.parse(raw)
      if (typeof parsed?.json !== 'string' || typeof parsed?.count !== 'number') return null
      return parsed
    } catch {
      return null
    }
  },

  clearDraft(): void {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.removeItem('gewu_autosave_draft_v1')
    } catch {
      // Ignore storage errors
    }
  }
}
