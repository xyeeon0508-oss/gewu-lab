import type { GewuDesktopAPI } from './index'

declare global {
  interface Window {
    gewuAPI?: GewuDesktopAPI
  }
}

export {}
