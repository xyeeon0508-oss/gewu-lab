import { app, BrowserWindow, dialog, ipcMain, Menu, screen } from 'electron'
import { basename, join } from 'path'
import { readFile, writeFile } from 'fs/promises'

let mainWindow: BrowserWindow | null = null
let windowIsDirty = false
let allowForceClose = false

type MenuAction = 'new' | 'open' | 'save' | 'save-as' | 'save-and-quit' | 'undo' | 'redo'

function sendMenuAction(action: MenuAction): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('gewu:menu-action', action)
  }
}

function buildAppMenu(): void {
  const isMac = process.platform === 'darwin'
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: '格物云实验',
            submenu: [
              { role: 'about' as const, label: '关于格物云实验' },
              { type: 'separator' as const },
              { role: 'quit' as const, label: '退出' }
            ]
          }
        ]
      : []),
    {
      label: '文件',
      submenu: [
        {
          label: '新建实验',
          accelerator: 'CmdOrCtrl+N',
          click: () => sendMenuAction('new')
        },
        {
          label: '打开实验 (.gewu)...',
          accelerator: 'CmdOrCtrl+O',
          click: () => sendMenuAction('open')
        },
        { type: 'separator' },
        {
          label: '保存',
          accelerator: 'CmdOrCtrl+S',
          click: () => sendMenuAction('save')
        },
        {
          label: '另存为...',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => sendMenuAction('save-as')
        },
        { type: 'separator' },
        isMac
          ? { role: 'close', label: '关闭窗口' }
          : { role: 'quit', label: '退出' }
      ]
    },
    {
      label: '编辑',
      submenu: [
        {
          label: '撤销',
          click: () => sendMenuAction('undo')
        },
        {
          label: '重做',
          click: () => sendMenuAction('redo')
        }
      ]
    },
    {
      label: '视图',
      submenu: [
        {
          label: '切换全屏演示',
          accelerator: 'F11',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.setFullScreen(!mainWindow.isFullScreen())
            }
          }
        },
        ...(process.env['ELECTRON_RENDERER_URL']
          ? [
              { type: 'separator' as const },
              { role: 'reload' as const, label: '重新加载' },
              { role: 'toggleDevTools' as const, label: '开发者工具', accelerator: 'F12' }
            ]
          : [])
      ]
    }
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow(): void {
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize
  const width = Math.min(1440, screenW)
  const height = Math.min(900, screenH)

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 1080,
    minHeight: 680,
    center: true,
    show: true,
    backgroundColor: '#f4f6f9',
    title: '格物云实验 (GeWu Lab)',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (screenW <= 1440 || screenH <= 900) {
    mainWindow.maximize()
  }
  mainWindow.focus()

  // Ensure window becomes visible even when spawned from a hidden Windows parent shell (SW_HIDE)
  mainWindow.webContents.once('did-finish-load', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    mainWindow.restore()
    mainWindow.show()
    if (screenW <= 1440 || screenH <= 900) {
      mainWindow.maximize()
    }
    mainWindow.focus()
  })

  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents.send('gewu:fullscreen-changed', true)
  })
  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('gewu:fullscreen-changed', false)
  })

  mainWindow.on('close', (event) => {
    if (!mainWindow || allowForceClose || !windowIsDirty) return
    event.preventDefault()
    void dialog
      .showMessageBox(mainWindow, {
        type: 'warning',
        title: '未保存的实验更改',
        message: '当前实验台存在尚未保存的修改，关闭前是否先保存为 .gewu 档案？',
        buttons: ['保存并退出', '不保存直接退出', '取消'],
        defaultId: 0,
        cancelId: 2
      })
      .then(({ response }) => {
        if (response === 0) {
          sendMenuAction('save-and-quit')
        } else if (response === 1) {
          allowForceClose = true
          mainWindow?.close()
        }
      })
  })

  mainWindow.on('closed', () => {
    mainWindow = null
    windowIsDirty = false
    allowForceClose = false
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void mainWindow.loadURL(devUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('gewu:open-file', async () => {
    if (!mainWindow) return { canceled: true }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '打开格物云实验档案',
      properties: ['openFile'],
      filters: [
        { name: '格物云实验档案 (*.gewu)', extensions: ['gewu'] },
        { name: 'JSON 文件 (*.json)', extensions: ['json'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    })

    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true }
    }

    const filePath = result.filePaths[0]
    const content = await readFile(filePath, 'utf-8')
    return {
      canceled: false,
      filePath,
      fileName: basename(filePath),
      content
    }
  })

  ipcMain.handle(
    'gewu:save-file',
    async (
      _event,
      payload: { content: string; filePath?: string | null; suggestedName?: string }
    ) => {
      if (!mainWindow) return { canceled: true }

      let targetPath = payload.filePath ?? null
      if (!targetPath) {
        const defaultName = payload.suggestedName?.endsWith('.gewu')
          ? payload.suggestedName
          : `${payload.suggestedName || '未命名实验'}.gewu`
        const result = await dialog.showSaveDialog(mainWindow, {
          title: '保存格物云实验档案',
          defaultPath: defaultName,
          filters: [
            { name: '格物云实验档案 (*.gewu)', extensions: ['gewu'] },
            { name: 'JSON 文件 (*.json)', extensions: ['json'] }
          ]
        })
        if (result.canceled || !result.filePath) {
          return { canceled: true }
        }
        targetPath = result.filePath
      }

      await writeFile(targetPath, payload.content, 'utf-8')
      return {
        canceled: false,
        filePath: targetPath,
        fileName: basename(targetPath)
      }
    }
  )

  ipcMain.handle(
    'gewu:save-file-as',
    async (_event, payload: { content: string; suggestedName?: string }) => {
      if (!mainWindow) return { canceled: true }

      const defaultName = payload.suggestedName?.endsWith('.gewu')
        ? payload.suggestedName
        : `${payload.suggestedName || '未命名实验'}.gewu`

      const result = await dialog.showSaveDialog(mainWindow, {
        title: '另存为格物云实验档案',
        defaultPath: defaultName,
        filters: [
          { name: '格物云实验档案 (*.gewu)', extensions: ['gewu'] },
          { name: 'JSON 文件 (*.json)', extensions: ['json'] }
        ]
      })

      if (result.canceled || !result.filePath) {
        return { canceled: true }
      }

      await writeFile(result.filePath, payload.content, 'utf-8')
      return {
        canceled: false,
        filePath: result.filePath,
        fileName: basename(result.filePath)
      }
    }
  )

  ipcMain.handle('gewu:toggle-fullscreen', () => {
    if (!mainWindow) return false
    const next = !mainWindow.isFullScreen()
    mainWindow.setFullScreen(next)
    return next
  })

  ipcMain.handle('gewu:get-fullscreen', () => {
    return mainWindow?.isFullScreen() ?? false
  })

  ipcMain.handle('gewu:set-title', (_event, title: string) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(title)
    }
  })

  ipcMain.handle('gewu:set-dirty', (_event, dirty: boolean) => {
    windowIsDirty = Boolean(dirty)
  })

  ipcMain.handle('gewu:confirm-close', () => {
    allowForceClose = true
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close()
    }
  })
}

app.whenReady().then(() => {
  buildAppMenu()
  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
