import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { article, htmlFile } from '../src/render'

const editor = () => document.getElementById('editor')!
const property = (key: string) => editor().style.getPropertyValue(`--writing-${key}`)
const panel = () => document.querySelector<HTMLDialogElement>('.background-dialog')!
const click = (name: string) => panel().querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!.click()
const decode = vi.fn<() => Promise<void>>()
const revoke = vi.fn()
let record: unknown
let abortWrite: boolean

// jsdom has neither IndexedDB nor an image decoder. Only commit writes on transaction completion.
function openDatabase() {
  let next = record
  const store = {
    get: () => ({ result: record }),
    put: (value: unknown) => (next = structuredClone(value)),
    delete: () => (next = undefined),
  }
  const tx = { objectStore: () => store, oncomplete: () => {}, onabort: () => {} }
  const request = { result: { transaction: () => tx, close() {} }, onsuccess: () => {} }
  queueMicrotask(() => {
    request.onsuccess()
    if (abortWrite && next !== record) return tx.onabort()
    record = next
    tx.oncomplete()
  })
  return request
}

beforeEach(() => {
  vi.resetModules()
  record = undefined
  abortWrite = false
  let id = 0
  decode.mockReset().mockResolvedValue(undefined)
  revoke.mockReset()
  vi.stubGlobal('indexedDB', { open: vi.fn(openDatabase) })
  vi.stubGlobal(
    'Image',
    class {
      decode = decode
    },
  )
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => `blob:test-${++id}`
      static revokeObjectURL = revoke
    },
  )
  document.body.innerHTML = '<div id="editor" class="welcome"><div class="cm-content"># 墨页</div></div>'
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

async function upload(type = 'image/png') {
  const input = panel().querySelector<HTMLInputElement>('input[type=file]')!
  const file = new File(['image bytes'], 'picture.png', { type })
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await input.onchange!.call(input, new Event('change'))
}
function slide(label: string, value: number) {
  const input = panel().querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!
  input.value = String(value)
  input.dispatchEvent(new Event('input'))
}
async function apply() {
  click('应用')
  await vi.waitFor(() => expect(panel()).toBeNull())
}

it('初始化与打开可并发重复调用，预览只影响写作区，取消不写入', async () => {
  const { initBackground, openBackground } = await import('../src/background')
  await Promise.all([initBackground(), openBackground(), openBackground()])
  expect(indexedDB.open).toHaveBeenCalledTimes(1)
  expect(document.querySelectorAll('dialog')).toHaveLength(1)
  const original = editor().innerHTML
  await upload()
  slide('不透明度', 42)
  slide('渐变强度', 75)
  slide('模糊', 6)
  click('向右淡出')
  expect(property('opacity')).toBe('0.42')
  expect(property('mask')).toContain('90deg, black, rgba(0,0,0,0.25)')
  expect(property('blur')).toBe('6px')
  expect(editor().innerHTML).toBe(original)
  expect((await article('# 墨页', '')).outerHTML).not.toMatch(/writing-|blob:/)
  expect(await htmlFile('# 墨页', '', '墨页')).not.toMatch(/writing-|blob:/)
  click('取消')
  expect(editor().className).toBe('welcome')
  expect(editor().style.length).toBe(0)
  expect(record).toBeUndefined()
  expect(revoke).toHaveBeenCalledWith('blob:test-1')
})

it('保存图片副本与参数，重启后重建 URL，移除可撤销也可持久化', async () => {
  await (await import('../src/background')).openBackground()
  await upload()
  slide('不透明度', 37)
  click('向左淡出')
  await apply()
  expect(record).toMatchObject({ opacity: 37, direction: 270, type: 'image/png' })
  expect(record).not.toHaveProperty('url')
  expect(new TextDecoder().decode((record as { bytes: ArrayBuffer }).bytes)).toBe('image bytes')
  vi.resetModules()
  editor().removeAttribute('style')
  const { initBackground, openBackground } = await import('../src/background')
  await initBackground()
  expect(property('image')).toContain('blob:test-2')
  expect(property('opacity')).toBe('0.37')
  expect(property('mask')).toContain('270deg')
  await openBackground()
  slide('不透明度', 90)
  click('移除')
  expect(property('image')).toBe('')
  panel().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  expect(property('image')).toContain('blob:test-2')
  expect(property('opacity')).toBe('0.37')
  await openBackground()
  click('移除')
  await apply()
  expect(record).toBeUndefined()
  expect(property('image')).toBe('')
  expect(revoke).toHaveBeenCalledWith('blob:test-2')
})

it('无效文件、解码或保存失败均保留原图，可以取消更换', async () => {
  const { openBackground } = await import('../src/background')
  await openBackground()
  await upload()
  await apply()
  const previous = record
  await openBackground()
  await upload('text/plain')
  expect(decode).toHaveBeenCalledTimes(1)
  decode.mockRejectedValueOnce(Error('invalid image'))
  await upload()
  expect(property('image')).toContain('blob:test-1')
  expect(revoke).toHaveBeenCalledWith('blob:test-2')
  await upload()
  abortWrite = true
  click('应用')
  await vi.waitFor(() => expect(panel().textContent).toContain('保存失败'))
  click('关闭')
  expect(record).toBe(previous)
  expect(property('image')).toContain('blob:test-1')
  expect(revoke).toHaveBeenCalledWith('blob:test-3')
  expect(revoke).not.toHaveBeenCalledWith('blob:test-1')
})

it('取消后才完成的异步读取不会覆盖新预览', async () => {
  const { openBackground } = await import('../src/background')
  await openBackground()
  let finish!: () => void
  decode.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)))
  const pending = upload()
  await vi.waitFor(() => expect(decode).toHaveBeenCalled())
  click('取消')
  await openBackground()
  await upload()
  finish()
  await pending
  expect(property('image')).toContain('blob:test-2')
  expect(revoke).toHaveBeenCalledWith('blob:test-1')
  click('取消')
})
