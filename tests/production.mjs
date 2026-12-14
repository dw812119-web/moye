import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import assert from 'node:assert/strict'
const html = readFileSync('dist/index.html', 'utf8')
const env = new JSDOM(html, { url: 'http://tauri.localhost/' })
const win = env.window
for (const key of [
  'window',
  'document',
  'navigator',
  'location',
  'Node',
  'Element',
  'Text',
  'Window',
  'HTMLElement',
  'HTMLImageElement',
  'MutationObserver',
  'DOMParser',
  'getComputedStyle',
  'localStorage',
  'CustomEvent',
  'DOMRect',
  'Range',
  'Event',
  'KeyboardEvent',
  'NodeFilter',
  'DocumentFragment',
  'Document',
  'XMLSerializer',
  'HTMLTemplateElement',
])
  Object.defineProperty(globalThis, key, { value: win[key], configurable: true })
win.matchMedia = globalThis.matchMedia = () => ({
  matches: false,
  addListener() {},
  removeListener() {},
  addEventListener() {},
})
win.requestAnimationFrame = globalThis.requestAnimationFrame = () => 1
win.cancelAnimationFrame = globalThis.cancelAnimationFrame = () => {}
// Resolve Vite's module preloads from the local production bundle only.
globalThis.fetch = async (url) => {
  const local = new URL(url, win.location.href)
  assert.equal(local.origin, win.location.origin)
  assert.ok(local.pathname.startsWith('/assets/'))
  return new Response(readFileSync('dist' + local.pathname))
}
const path = document.querySelector('script[type=module]').getAttribute('src')
localStorage.setItem('prefs', JSON.stringify({ language: 'zh' }))
await import('../dist' + path)
const key = (key) =>
  document.body.dispatchEvent(
    new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ctrlKey: true }),
  )
assert.match(document.title, /欢迎使用墨页/)
assert.equal(document.querySelectorAll('.taskbox').length, 3)
assert.equal(document.querySelectorAll('#sidebar .heading-link').length, 7)
key('/')
assert.ok(document.querySelector('.source'))
key('/')
assert.ok(document.querySelector('.cm-editor:not(.source)'))
key('n')
await Promise.resolve()
await Promise.resolve()
assert.match(document.title, /未命名/)
assert.equal(document.getElementById('toast').textContent, '')
console.log('Production assets: startup, tasks, outline, mode switch and new document PASS')
env.window.close()
