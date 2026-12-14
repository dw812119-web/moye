import { it, expect, vi } from 'vitest'
import { native, key, current, choose, startSession } from './sessionHarness'

it('真实应用界面逻辑与模拟原生文件接口配合完成取消、另存、冲突和关闭保护', async () => {
  await startSession()
  expect(document.title).toContain('欢迎使用墨页')
  expect(document.getElementById('title-name')!.textContent).toBe('欢迎使用墨页.md')
  expect(document.getElementById('window-controls')!.hidden).toBe(false)
  expect(document.getElementById('titlebar')!.dataset.tauriDragRegion).toBe('deep')
  expect(document.querySelectorAll('#titlebar #tabs button')).toHaveLength(2)
  expect(document.querySelector('#editor.welcome .intro-heading')).toBeTruthy()
  expect(document.getElementById('logo')).toBeNull()
  expect(document.querySelector('.outline-rank')).toBeNull()
  expect(document.querySelector('.heading-link')!.textContent).toBe('欢迎使用墨页')
  document.querySelector<HTMLButtonElement>('#top-actions [data-command="focus"]')!.click()
  expect(document.body.classList.contains('focus')).toBe(true)
  current().contentDOM.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
  )
  expect(document.body.classList.contains('focus')).toBe(false)
  const mainMenu = document.querySelector<HTMLButtonElement>('#menus button')!
  mainMenu.click()
  expect(mainMenu.getAttribute('aria-expanded')).toBe('true')
  const groups = document.querySelectorAll<HTMLButtonElement>('#popup .sections button')
  expect(Array.from(groups, (item) => item.textContent)).toEqual([
    '文件',
    '编辑',
    '段落',
    '格式',
    '视图',
    '主题',
    '帮助',
  ])
  groups[4].click()
  expect(document.querySelector('#popup .menu-list [title="源码模式"]')).toBeTruthy()
  groups[6].click()
  expect(document.querySelector('#popup .menu-list [title="Markdown 语法"]')).toBeTruthy()
  mainMenu.click()
  expect(document.getElementById('popup')!.hidden).toBe(true)
  document.getElementById('files')!.click()
  expect(document.getElementById('sidebar')!.textContent).not.toContain('使用指南')
  expect(document.querySelector('#sidebar .empty')).toBeTruthy()
  document.getElementById('outline')!.click()
  const side = document.querySelector<HTMLButtonElement>('#side-switch button')!
  expect(side.closest('footer #sidebottom')).toBeTruthy()
  expect(side.parentElement!.nextElementSibling?.getAttribute('data-menu')).toBe('settings')
  expect(side.getAttribute('aria-label')).toContain('收起侧边栏')
  side.click()
  expect(document.body.classList.contains('hide-side')).toBe(true)
  expect(side.getAttribute('aria-expanded')).toBe('false')
  expect(side.getAttribute('aria-label')).toContain('展开侧边栏')
  side.click()
  expect(document.body.classList.contains('hide-side')).toBe(false)
  expect(side.getAttribute('aria-expanded')).toBe('true')
  expect(side.getAttribute('aria-label')).toContain('收起侧边栏')
  document.getElementById('window-minimize')!.click()
  expect(native.minimize).toHaveBeenCalledOnce()
  const max = document.getElementById('window-maximize')!
  expect(document.body.dataset.windowMode).toBe('normal')
  native.isMaximized.mockResolvedValue(true)
  max.click()
  await vi.waitFor(() => expect(max.title).toBe('还原'))
  expect(native.toggleMaximize).toHaveBeenCalledOnce()
  expect(document.body.dataset.windowMode).toBe('maximized')
  native.isMaximized.mockResolvedValue(false)
  max.click()
  await vi.waitFor(() => expect(max.title).toBe('最大化'))
  expect(document.body.dataset.windowMode).toBe('normal')
  native.isFullscreen.mockResolvedValue(true)
  window.dispatchEvent(new Event('resize'))
  await vi.waitFor(() => expect(max.title).toBe('退出全屏'))
  expect(document.body.dataset.windowMode).toBe('fullscreen')
  native.setFullscreen.mockResolvedValue(undefined)
  native.isFullscreen.mockResolvedValue(false)
  max.click()
  await vi.waitFor(() => expect(max.title).toBe('最大化'))
  expect(native.setFullscreen).toHaveBeenCalledWith(false)
  expect(document.body.dataset.windowMode).toBe('normal')
  document.querySelector<HTMLButtonElement>('#side-heading [data-command="new"]')!.click()
  await vi.waitFor(() => expect(document.getElementById('title-name')!.textContent).toBe('未命名.md'))
  expect(document.querySelector('#editor.welcome')).toBeNull()
  expect(document.querySelector<HTMLButtonElement>('#toolbar [data-command="undo"]')!.disabled).toBe(true)
  expect(document.getElementById('toast')!.textContent).toBe('')
  expect(current().state.doc.length).toBe(0)
  const value = '# 草稿\n\n**原文**\n'
  current().dispatch({ changes: { from: 0, insert: value } })
  expect(document.getElementById('window-title')!.classList.contains('dirty')).toBe(true)
  expect(document.querySelector<HTMLButtonElement>('#toolbar [data-command="undo"]')!.disabled).toBe(false)
  await key('n')
  choose('取消')
  await Promise.resolve()
  expect(current().state.doc.toString()).toBe(value)
  native.call.mockResolvedValueOnce(null)
  await key('s')
  expect(document.title).toContain('●')
  native.call.mockResolvedValueOnce(['/tmp/测试.md', 'version1'])
  await key('s')
  expect(document.title).toBe('测试.md — 墨页')
  expect(document.getElementById('title-name')!.textContent).toBe('测试.md')
  expect(document.getElementById('window-title')!.classList.contains('dirty')).toBe(false)
  const writes = () => native.call.mock.calls.filter(([cmd]) => cmd === 'save_doc')
  const initialCount = writes().length
  await key('s')
  await key('s')
  expect(writes()).toHaveLength(initialCount)
  let commit!: (result: [string, string]) => void
  native.call.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        commit = resolve
      }),
  )
  current().dispatch({ changes: { from: 0, insert: 'B' } })
  await key('s')
  current().dispatch({ changes: { from: 0, to: 1, insert: '' } })
  await key('s')
  await key('s')
  expect(writes()).toHaveLength(initialCount + 1)
  native.call.mockResolvedValueOnce(['/tmp/测试.md', 'version3'])
  commit(['/tmp/测试.md', 'version2'])
  await vi.waitFor(() => expect(writes()).toHaveLength(initialCount + 2))
  expect(writes().at(-1)?.[1]).toMatchObject({
    saveAs: false,
    doc: { content: value, path: '/tmp/测试.md', stamp: 'version2' },
  })
  expect(document.title).toBe('测试.md — 墨页')
  await key('/')
  await key('/')
  expect(current().state.doc.toString()).toBe(value)
  current().dispatch({ changes: { from: 0, insert: 'A' } })
  native.call.mockRejectedValueOnce('CONFLICT')
  await key('s')
  expect(document.querySelector('dialog h3')!.textContent).toContain('外部更改')
  choose('取消')
  await Promise.resolve()
  await Promise.resolve()
  const close = native.closing.mock.calls[0][0]
  document.getElementById('window-close')!.click()
  expect(native.close).toHaveBeenCalledOnce()
  const pending = native.close.mock.results[0].value
  choose('取消')
  await pending
  expect(native.destroy).not.toHaveBeenCalled()
  expect(current().state.doc.toString()).toBe('A' + value)
  document.getElementById('files')!.click()
  const trashButtons = () => document.querySelectorAll<HTMLButtonElement>('#sidebar .trash-file')
  expect(trashButtons()).toHaveLength(1)
  trashButtons()[0].click()
  expect(document.getElementById('toast')!.textContent).toContain('未保存')
  expect(document.querySelector('dialog[open]')).toBeNull()
  native.call.mockResolvedValueOnce(['/tmp/备份.md', 'version2'])
  await key('s', true)
  expect(document.title).toBe('备份.md — 墨页')

  const path = '/tmp/备份.md'
  const subdir = { name: '子目录', path: '/tmp/子目录', folder: true }
  native.call
    .mockResolvedValueOnce('/tmp')
    .mockResolvedValueOnce([subdir, { name: '备份.md', path, folder: false }])
  await key('o', true)
  const trashCalls = () => native.call.mock.calls.filter(([cmd]) => cmd === 'trash_doc')
  expect(trashButtons()).toHaveLength(3)
  const fileMenu = (index: number) => {
    const target = document.querySelectorAll('#sidebar .file-row button:first-child span')[index]
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })
    target.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    return document.querySelectorAll<HTMLButtonElement>('.editor-context [role=menuitem]')
  }
  const items = fileMenu(2)
  expect(Array.from(items, (item) => item.textContent)).toEqual(['打开文件', '复制完整路径', '移到回收站'])
  expect(document.title).toBe('备份.md — 墨页')
  expect(document.querySelector('.editor-context .context-kind')!.textContent).toBe('测试.md')
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  items[1].click()
  expect(writeText).toHaveBeenCalledWith('/tmp/测试.md')
  fileMenu(1)
  await key('Escape')
  expect(document.querySelector<HTMLElement>('.editor-context')!.hidden).toBe(true)
  fileMenu(0)[2].click()
  expect(document.querySelector('dialog p')!.textContent).toBe(path)
  choose('取消')
  await Promise.resolve()
  expect(trashCalls()).toHaveLength(0)

  native.call.mockRejectedValueOnce('权限不足')
  trashButtons()[1].click()
  choose('移到回收站')
  await vi.waitFor(() => expect(document.getElementById('toast')!.textContent).toContain('权限不足'))
  expect(trashButtons()).toHaveLength(3)
  expect(current().state.doc.toString()).toBe('A' + value)

  let finish!: () => void
  const pendingTrash = () =>
    new Promise<void>((resolve) => {
      finish = resolve
    })
  native.call
    .mockImplementationOnce(pendingTrash)
    .mockResolvedValueOnce([path, 'version3'])
    .mockResolvedValueOnce([subdir, { name: '备份.md', path, folder: false }])
  fileMenu(2)[2].click()
  expect(document.querySelector('dialog p')!.textContent).toBe('/tmp/测试.md')
  choose('移到回收站')
  await vi.waitFor(() => expect(trashCalls()).toHaveLength(2))
  current().dispatch({ changes: { from: 0, insert: 'B' } })
  await key('s')
  expect(writes().at(-1)?.[1].doc.path).toBe(path)
  expect(document.title).toBe('备份.md — 墨页')
  finish()
  await vi.waitFor(() => expect(trashButtons()).toHaveLength(2))
  expect(current().state.doc.toString()).toBe('BA' + value)

  native.call.mockImplementationOnce(pendingTrash).mockResolvedValueOnce([subdir])
  trashButtons()[0].click()
  choose('移到回收站')
  await vi.waitFor(() => expect(trashCalls()).toHaveLength(3))
  trashButtons()[1].click()
  expect(document.querySelector('dialog[open]')).toBeNull()
  expect(trashCalls().at(-1)).toEqual(['trash_doc', { path }])
  finish()
  await vi.waitFor(() => expect(document.title).toBe('未命名.md — 墨页'))
  expect(trashButtons()).toHaveLength(0)
  expect(document.querySelectorAll('#sidebar [title="/tmp/备份.md"]')).toHaveLength(0)
  expect(current().state.doc.length).toBe(0)
  await close({ preventDefault: vi.fn() })
  expect(native.destroy).toHaveBeenCalledOnce()
  current().destroy()
})
