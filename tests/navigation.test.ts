import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { current, key, native, startSession } from './sessionHarness'

const folder = '/notes'
const sub = { name: '日记', path: '/notes/日记', folder: true }
const first = { name: '周一.md', path: sub.path + '/周一.md', folder: false }
const second = { name: '周二.md', path: sub.path + '/周二.md', folder: false }
const select = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!
const row = (path: string) => select(`#sidebar [title="${path}"]`)
const open = async (path: string) => {
  row(path).click()
  await vi.waitFor(() => expect(document.getElementById('window-title')!.title).toBe(path))
}
beforeAll(async () => {
  await startSession()
  native.call.mockImplementation(async (cmd, args) => {
    if (cmd === 'choose') return folder
    if (cmd === 'directory') return args.path === folder ? [sub] : [first, second]
    if (cmd === 'load_doc')
      return { path: args.path, content: '# 笔记\n\n正文', stamp: '1', bom: false, crlf: false }
    if (cmd === 'save_doc') return [args.doc.path, '2']
    throw Error(cmd)
  })
})
afterAll(() => current().destroy())

it('界面空白和工具按钮不弹右键菜单，保留正文操作和输入框系统菜单', () => {
  const rightClick = (target: Element) => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 20 })
    target.dispatchEvent(event)
    return event.defaultPrevented
  }
  for (const selector of [
    '#sidebottom svg',
    '#toolbar',
    '#sidebar .heading-link',
    'footer',
    '.cm-scroller',
    '.cm-content',
  ]) {
    expect(rightClick(select(selector))).toBe(true)
    expect(select('.editor-context').hidden).toBe(true)
  }
  const search = document.createElement('input')
  search.type = 'search'
  document.body.append(search)
  expect(rightClick(search)).toBe(false)
  search.remove()
  current().contentDOM.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  expect(select('.editor-context').hidden).toBe(false)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
})

it('目录失败后可以重试，切换文档和大纲保留文件树、选区与焦点，刷新仍展开原目录', async () => {
  await key('o', true)
  native.call.mockRejectedValueOnce('读取失败')
  row(sub.path).click()
  await vi.waitFor(() => expect(select('#sidebar [title="读取失败"]')).toBeTruthy())
  select('#sidebar [title="读取失败"]').click()
  await vi.waitFor(() => expect(row(first.path)).toBeTruthy())
  await open(first.path)
  current().dispatch({ selection: { anchor: 7, head: 3 } })
  await open(second.path)
  select('#outline').click()
  select('#files').click()
  expect(row(sub.path).getAttribute('aria-expanded')).toBe('true')
  await open(first.path)
  expect(current().state.selection.main).toMatchObject({ anchor: 7, head: 3 })
  expect(current().hasFocus).toBe(true)
  expect(native.call.mock.calls.filter(([cmd]) => cmd === 'directory')).toHaveLength(3)
  select('#sidebar [data-command=refresh]').click()
  await vi.waitFor(() => expect(row(second.path)).toBeTruthy())
  expect(row(sub.path).getAttribute('aria-expanded')).toBe('true')
  expect(native.call.mock.calls.filter(([cmd]) => cmd === 'directory')).toHaveLength(5)
})

it('回车和退出键由右键菜单处理，状态栏按钮保存当前内容', async () => {
  row(first.path).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  for (const key of ['Enter', 'Escape']) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    current().contentDOM.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  }
  expect(select('.editor-context').hidden).toBe(true)
  current().dispatch({ changes: { from: 0, insert: '更新' } })
  select('#status-left button').click()
  await vi.waitFor(() => expect(select('#status-left').textContent).toBe('已保存'))
  expect(native.call).toHaveBeenCalledWith(
    'save_doc',
    expect.objectContaining({
      doc: expect.objectContaining({ content: '更新# 笔记\n\n正文' }),
    }),
  )
})
