import { expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { EditorView } from '@codemirror/view'

export const native = {
  call: vi.fn(),
  title: vi.fn(),
  destroy: vi.fn(),
  closing: vi.fn(),
  close: vi.fn(),
  minimize: vi.fn(),
  toggleMaximize: vi.fn(),
  isMaximized: vi.fn(),
  isFullscreen: vi.fn(),
  setFullscreen: vi.fn(),
  listen: vi.fn(),
}
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, invoke: native.call }))
vi.mock('@tauri-apps/api/event', () => ({ listen: native.listen }))
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    setTitle: native.title,
    destroy: native.destroy,
    onCloseRequested: native.closing,
    close: native.close,
    minimize: native.minimize,
    toggleMaximize: native.toggleMaximize,
    isMaximized: native.isMaximized,
    isFullscreen: native.isFullscreen,
    setFullscreen: native.setFullscreen,
  }),
}))

export const key = async (key: string, shiftKey = false) => {
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true, shiftKey }),
  )
  await new Promise((resolve) => setTimeout(resolve, 0))
}
export const current = () => EditorView.findFromDOM(document.querySelector('.cm-content')!)!
export const choose = (label: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('#choices button'))
    .find((b) => b.textContent === label)!
    .click()

export async function startSession() {
  localStorage.setItem(
    'prefs',
    JSON.stringify({ ...JSON.parse(localStorage.getItem('prefs') || '{}'), language: 'zh' }),
  )
  document.body.innerHTML = readFileSync('index.html', 'utf8').split('<body>')[1].split('</body>')[0]
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
  })
  window.requestAnimationFrame = vi.fn().mockReturnValue(1)
  native.title.mockResolvedValue(undefined)
  native.destroy.mockResolvedValue(undefined)
  native.minimize.mockResolvedValue(undefined)
  native.toggleMaximize.mockResolvedValue(undefined)
  native.isFullscreen.mockResolvedValue(false)
  native.isMaximized.mockResolvedValue(false)
  native.close.mockImplementation(() => native.closing.mock.calls[0][0]({ preventDefault: vi.fn() }))
  native.call.mockResolvedValueOnce({ recent: [], pending: null })
  await import('../src/main')
  await vi.waitFor(() => expect(document.querySelector('.cm-editor')).toBeTruthy())
}
