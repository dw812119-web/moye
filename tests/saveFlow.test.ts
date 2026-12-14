import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { choose, current, key, native, startSession } from './sessionHarness'

const path = '/tmp/笔记.md'
const draft = () => current().dispatch({ changes: { from: 0, insert: '修改' } })
const writes = () => native.call.mock.calls.filter(([cmd]) => cmd === 'save_doc')

beforeAll(async () => {
  localStorage.setItem('prefs', JSON.stringify({ autosave: true }))
  await startSession()
})
beforeEach(async () => {
  await key('n')
  native.call.mockClear()
})
afterEach(() => vi.useRealTimers())
afterAll(() => current().destroy())

it.each(['放弃更改', '取消'])('等待离开决定时暂停自动保存，选择%s后正确处理计时器', async (choice) => {
  native.call.mockResolvedValueOnce([path, '1'])
  await key('s')
  vi.useFakeTimers()
  draft()
  const opening = key('n')
  await vi.advanceTimersByTimeAsync(2000)
  await opening
  expect(writes()).toHaveLength(1)
  if (choice === '取消') native.call.mockResolvedValueOnce([path, '2'])
  choose(choice)
  await vi.advanceTimersByTimeAsync(2000)
  expect(writes()).toHaveLength(choice === '取消' ? 2 : 1)
  expect(current().state.doc.toString()).toBe(choice === '取消' ? '修改' : '')
})

it('普通保存期间请求另存为，原写入完成后用新版本另存一次', async () => {
  native.call.mockResolvedValueOnce([path, '1'])
  await key('s')
  draft()
  let finish!: (result: [string, string]) => void
  native.call
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    .mockResolvedValueOnce(['/tmp/副本.md', '3'])
  await key('s')
  await key('s', true)
  await key('s', true)
  expect(writes()).toHaveLength(2)
  finish([path, '2'])
  await vi.waitFor(() => expect(document.title).toContain('副本.md'))
  expect(writes()).toHaveLength(3)
  expect(writes().at(-1)?.[1]).toMatchObject({ saveAs: true, doc: { path, stamp: '2', content: '修改' } })
})

it('离开时若保存到正要打开的文件，保留新内容和保存后的版本号', async () => {
  draft()
  native.call
    .mockResolvedValueOnce(path)
    .mockResolvedValueOnce({ path, content: '旧内容', stamp: '旧', bom: false, crlf: false })
    .mockResolvedValueOnce([path, '新'])
  await key('o')
  choose('保存')
  await vi.waitFor(() => expect(document.title).toContain('笔记.md'))
  expect(current().state.doc.toString()).toBe('修改')
  draft()
  native.call.mockResolvedValueOnce([path, '再次保存'])
  await key('s')
  expect(writes().at(-1)?.[1].doc.stamp).toBe('新')
})
