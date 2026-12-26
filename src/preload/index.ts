import { contextBridge, ipcRenderer } from 'electron'

export type MenuAction = 'new' | 'open' | 'save' | 'save-as' | 'save-and-quit' | 'undo' | 'redo'

export interface OpenFileResult {
  canceled: boolean
  filePath?: string
  fileName?: string
  content?: string
}

export interface SaveFilePayload {
  content: string
  filePath?: string | null
  suggestedName?: string
}

export interface SaveFileResult {
  canceled: boolean
  filePath?: string
  fileName?: string
}

export interface GewuDesktopAPI {
  platform: NodeJS.Platform
  openFile: () => Promise<OpenFileResult>
  saveFile: (payload: SaveFilePayload) => Promise<SaveFileResult>
  saveFileAs: (payload: Omit<SaveFilePayload, 'filePath'>) => Promise<SaveFileResult>
  toggleFullscreen: () => Promise<boolean>
  isFullscreen: () => Promise<boolean>
  setWindowTitle: (title: string) => Promise<void>
  setDirty: (dirty: boolean) => Promise<void>
  confirmClose: () => Promise<void>
  onMenuAction: (callback: (action: MenuAction) => void) => () => void
  onFullscreenChanged: (callback: (isFullScreen: boolean) => void) => () => void
}

const gewuAPI: GewuDesktopAPI = {
  platform: process.platform,
  openFile: () => ipcRenderer.invoke('gewu:open-file'),
  saveFile: (payload) => ipcRenderer.invoke('gewu:save-file', payload),
  saveFileAs: (payload) => ipcRenderer.invoke('gewu:save-file-as', payload),
  toggleFullscreen: () => ipcRenderer.invoke('gewu:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('gewu:get-fullscreen'),
  setWindowTitle: (title) => ipcRenderer.invoke('gewu:set-title', title),
  setDirty: (dirty) => ipcRenderer.invoke('gewu:set-dirty', dirty),
  confirmClose: () => ipcRenderer.invoke('gewu:confirm-close'),
  onMenuAction: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, action: MenuAction) => callback(action)
    ipcRenderer.on('gewu:menu-action', listener)
    return () => ipcRenderer.removeListener('gewu:menu-action', listener)
  },
  onFullscreenChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, full: boolean) => callback(full)
    ipcRenderer.on('gewu:fullscreen-changed', listener)
    return () => ipcRenderer.removeListener('gewu:fullscreen-changed', listener)
  }
}

contextBridge.exposeInMainWorld('gewuAPI', gewuAPI)
