import { afterEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { searchFolder } from '../src/searchFolder'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

const search = vi.mocked(invoke)
const hits = [
  { path: '/docs/一/介绍.md', line: 5, excerpt: '甲' },
  { path: '/docs/二/介绍.md', line: 9, excerpt: '乙' },
]
function show(path = '/docs') {
  const open = vi.fn()
  searchFolder(path, open)
  const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')!
  const input = dialog.querySelector('input')!
  const type = (text: string) => {
    input.value = text
    input.dispatchEvent(new Event('input'))
  }
  const key = (key: string, isComposing = false) =>
    input.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing, cancelable: true }))
  return { open, dialog, input, type, key }
}
afterEach(() => {
  search.mockReset()
  document.body.replaceChildren()
})

it('区分同名文件，方向键循环选择后按 Enter 打开指定行', async () => {
  const { open, dialog, input, type, key } = show()
  search.mockResolvedValueOnce({ hits, limited: false })
  type('介绍')
  key('Enter')
  await Promise.resolve()
  expect(Array.from(dialog.querySelectorAll('.matches span'), (el) => el.textContent)).toEqual([
    '一/介绍.md · 5',
    '二/介绍.md · 9',
  ])
  key('ArrowDown')
  expect(dialog.querySelector('[aria-selected=true]')?.id).toBe(input.getAttribute('aria-activedescendant'))
  key('ArrowUp')
  key('Enter', true)
  expect(open).not.toHaveBeenCalled()
  key('Enter')
  expect(open).toHaveBeenCalledWith(hits[1].path, 9)
  expect(dialog.open).toBe(false)
})

it('修改搜索词后丢弃迟到的旧结果，并清空之前选中的行', async () => {
  const { dialog, type, key, input } = show()
  let finish!: (value: unknown) => void
  search
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    .mockResolvedValueOnce({ hits: hits.slice(1), limited: true })
  type('甲')
  key('Enter')
  type('乙')
  key('Enter')
  await Promise.resolve()
  finish({ hits, limited: false })
  await Promise.resolve()
  expect(dialog.querySelectorAll('.matches button')).toHaveLength(1)
  expect(dialog.textContent).toContain('上限')
  key('ArrowDown')
  type('丙')
  expect(dialog.querySelector('.matches button')).toBeNull()
  expect(input.hasAttribute('aria-activedescendant')).toBe(false)
})

it('输入法确认与空白不提交，只向相同目录回填最近一次搜索词', async () => {
  const { input, type, key, dialog } = show('/资料')
  type('   ')
  key('Enter')
  type('中文')
  input.dispatchEvent(new Event('compositionstart'))
  key('Enter')
  input.form!.requestSubmit()
  input.dispatchEvent(new Event('compositionend'))
  expect(search).not.toHaveBeenCalled()
  search.mockResolvedValueOnce({ hits: [], limited: false })
  key('Enter')
  await Promise.resolve()
  expect(dialog.textContent).toContain('没有找到')
  dialog.close()
  const same = show('/资料')
  expect(same.input.value).toBe('中文')
  same.dialog.close()
  expect(show('/其他').input.value).toBe('')
  expect(search).toHaveBeenCalledOnce()
})
