import { t } from './i18n'
import type { Window as TauriWindow } from '@tauri-apps/api/window'
import { $, closeMenu, notify } from './ui'

export function setWindowTitle(name: string, path: string, dirty: boolean) {
  $('title-name').textContent = name
  const title = $('window-title')
  title.classList.toggle('dirty', dirty)
  title.title = (path || name) + (dirty ? ' · ' + t('未保存') : '')
}

export function attachTitlebar(win: TauriWindow, mac: boolean) {
  const bar = $('titlebar')
  bar.dataset.platform = mac ? 'mac' : 'desktop'
  // Tauri handles both native window dragging and OS-specific double-click behavior.
  bar.dataset.tauriDragRegion = 'deep'
  bar.addEventListener('mousedown', (e) => {
    if (!(e.target as Element).closest('[data-menu]')) closeMenu()
  })
  // macOS draws native controls over this same row.
  if (mac) return

  // Windows and Linux use a transparent, undecorated surface. macOS clips its own window.
  document.body.dataset.windowMode = 'normal'
  const controls = $('window-controls')
  controls.hidden = false
  controls.onmousedown = (e) => e.preventDefault()
  const maximize = $('window-maximize')
  let latest = 0
  async function sync() {
    const revision = ++latest
    const [full, maximized] = await Promise.all([win.isFullscreen(), win.isMaximized()])
    if (revision !== latest) return
    const label = full ? t('退出全屏') : maximized ? t('还原') : t('最大化')
    maximize.title = label
    maximize.setAttribute('aria-label', label)
    const mode = full ? 'fullscreen' : maximized ? 'maximized' : 'normal'
    document.body.dataset.windowMode = mode
    maximize.dataset.mode = mode
    bar.dataset.tauriDragRegion = full ? 'false' : 'deep'
  }
  $('window-minimize').onclick = () => win.minimize().catch(notify)
  maximize.onclick = () => {
    const change = maximize.dataset.mode === 'fullscreen' ? win.setFullscreen(false) : win.toggleMaximize()
    change.then(sync).catch(notify)
  }
  // close(), unlike destroy(), passes through the editor's unsaved-changes guard.
  $('window-close').onclick = () => win.close().catch(notify)
  let timer = 0
  window.addEventListener('resize', () => {
    clearTimeout(timer)
    timer = window.setTimeout(() => sync().catch(notify), 80)
  })
  sync().catch(notify)
}
