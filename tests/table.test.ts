import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { undo, redo } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { makeEditor, switchMode } from '../src/editor'
import { cellClipboard, insertTable, joinRows, splitRow, tableMenu } from '../src/table'

const source = '| 项目 | 状态 |\n|:---|---:|\n| 茶 | 待定 |'
let view: EditorView
const text = () => view.state.doc.toString()
const grid = () => view.dom.querySelector<HTMLTableElement>('.preview.table table')!
const active = () => view.dom.querySelector<HTMLInputElement>('.table-cell-input')!
const mouse = (target: Element, init: MouseEventInit = {}) =>
  target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, ...init }))
function editor(doc = source, raw = false) {
  view = makeEditor(doc, '', raw, vi.fn(), vi.fn(), vi.fn())
}
function type(value: string, input = active()) {
  input.value = value
  input.dispatchEvent(new InputEvent('input', { bubbles: true }))
}
function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  active().dispatchEvent(event)
  return event.defaultPrevented
}
function checkCell(row: number, col: number) {
  const input = active()
  expect(input).toBeTruthy()
  expect(input.closest('td,th') === grid().rows[row]?.cells[col]).toBe(true)
  expect(document.activeElement === input).toBe(true)
}
function item(label: string, target: Element = active()) {
  const result = tableMenu(view, target).find((i) => i.label === label)
  expect(result).toBeDefined()
  return result!
}
beforeEach(() => {
  document.body.innerHTML = '<div id="editor"></div>'
})
afterEach(() => view?.destroy())

describe('插入和直接输入', () => {
  it('从空文档直接进入首格，输入可单独撤销，表格整体也可撤销', () => {
    editor('')
    view.focus()
    insertTable(view)
    expect(document.querySelector('dialog')).toBeNull()
    checkCell(0, 0)
    const initial = text()
    expect(active().selectionStart).toBe(0)
    expect(active().selectionEnd).toBe(active().value.length)
    type('新标题')
    type('新标题甲')
    expect(text()).toContain('| 新标题甲 |')
    expect(press('z', { ctrlKey: true })).toBe(true)
    expect(text()).toBe(initial)
    checkCell(0, 0)
    press('z', { metaKey: true, shiftKey: true })
    expect(text()).toContain('新标题甲')
    press('z', { ctrlKey: true })
    press('z', { ctrlKey: true })
    expect(text()).toBe('')
    expect(redo(view)).toBe(true)
    expect(grid()).toBeTruthy()
  })
  it('替换正文选区并隔开相邻段落，撤销后保留原文', () => {
    editor('开头选区结尾')
    view.dispatch({ selection: { anchor: 2, head: 4 } })
    insertTable(view)
    checkCell(0, 0)
    expect(text()).toMatch(/^开头\n\n\|[^]*\|\n\n结尾$/)
    undo(view)
    expect(text()).toBe('开头选区结尾')
  })
  it('源码模式仍可插入，选中首个表头文字', () => {
    editor('', true)
    insertTable(view)
    expect(active()).toBeNull()
    const { from, to } = view.state.selection.main
    expect(view.state.sliceDoc(from, to)).toBe('列一')
    expect(view.hasFocus).toBe(true)
  })
  it('保留中文合成期间的输入节点，确认候选不触发导航，保存直接读到当前内容', () => {
    editor()
    view.focus()
    mouse(grid().rows[1].cells[1])
    const input = active()
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    type('zhong')
    expect(press('Enter', { isComposing: true })).toBe(false)
    expect(press('Tab')).toBe(false)
    expect(active() === input).toBe(true)
    input.value = '中文'
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))
    expect(press('Enter', { keyCode: 229 })).toBe(false)
    checkCell(1, 1)
    const save = vi.fn(() => text())
    window.addEventListener('keydown', save, { capture: true, once: true })
    expect(press('s', { ctrlKey: true })).toBe(false)
    expect(save.mock.results[0].value).toBe(source.replace('待定', '中文'))
    press('z', { ctrlKey: true })
    expect(text()).toBe(source)
  })
})

describe('导航和结构操作', () => {
  it('Tab 跨行，Shift+Tab 返回，Enter 同列向下，末尾自动增行', () => {
    editor()
    mouse(grid().rows[0].cells[1])
    expect(press('Tab')).toBe(true)
    checkCell(1, 0)
    type('咖啡')
    press('Tab', { shiftKey: true })
    checkCell(0, 1)
    press('Enter')
    checkCell(1, 1)
    press('Enter')
    checkCell(2, 1)
    type('完成')
    press('Tab')
    checkCell(3, 0)
    expect(text()).toContain('| 咖啡 | 待定 |\n|  | 完成 |\n|  |  |')
    press('Escape')
    expect(active()).toBeNull()
    expect(grid().rows[2].cells[1].textContent).toBe('完成')
  })
  it('保留表头和最后一列，工具条支持增删和对齐', () => {
    editor('| 名称 |\n| --- |')
    mouse(grid().rows[0].cells[0])
    expect(item('删除行').disabled).toBe(true)
    expect(item('删除列').disabled).toBe(true)
    const button = (name: string) =>
      Array.from(view.dom.querySelectorAll<HTMLButtonElement>('.table-inline-tools button')).find(
        (b) => b.textContent === name,
      )!
    button('插入行').click()
    checkCell(1, 0)
    type('数据')
    button('插入列').click()
    checkCell(1, 1)
    const select = view.dom.querySelector('select')!
    select.value = ':---:'
    select.dispatchEvent(new Event('change'))
    checkCell(1, 1)
    expect(grid().rows[0].cells[1].style.textAlign).toBe('center')
    expect(text()).toContain('| --- | :---: |\n| 数据 |  |')
    button('删除列').click()
    checkCell(1, 0)
    button('删除行').click()
    checkCell(0, 0)
    button('完成').click()
    expect(active()).toBeNull()
    expect(text()).toBe('| 名称 |\n| --- |')
  })
  it('在输入框上右键，移焦到菜单后操作仍使用刚输入的值', async () => {
    editor()
    expect(tableMenu(view, view.contentDOM)).toEqual([])
    mouse(grid().rows[1].cells[0])
    type('甲|乙')
    const target = active()
    mouse(target, { button: 2 })
    expect(active() === target).toBe(true)
    const action = item('在右侧插入列', target)
    target.blur()
    await Promise.resolve()
    expect(active()).toBeNull()
    action.run()
    expect(text()).toContain('| 甲\\|乙 |  | 待定 |')
    checkCell(1, 1)
    item('右对齐').run()
    expect(text()).toContain('| :--- | ---: | ---: |')
    undo(view)
    expect(text()).toContain('| :--- | --- | ---: |')
    undo(view)
    expect(text()).toBe(source.replace('茶', '甲\\|乙'))
  })
  it('从正文切入表格后，右键菜单在记录文档快照前同步输入法的末次修改', () => {
    editor('正文\n\n' + source)
    view.focus()
    mouse(grid().rows[1].cells[0])
    checkCell(1, 0)
    const input = active()
    input.value = '未失焦'
    const action = item('在上方插入行', input)
    expect(text()).toContain('未失焦')
    const snapshot = view.state.doc
    mouse(document.body)
    expect(view.state.doc === snapshot).toBe(true)
    action.run()
    checkCell(1, 0)
    expect(text()).toContain('|  |  |\n| 未失焦 | 待定 |')
  })
  it('右键选中其他单元格时保留已输入的内容，操作落在右键所在列', () => {
    editor()
    mouse(grid().rows[1].cells[0])
    type('替换')
    const next = grid().rows[0].cells[1]
    mouse(next, { button: 2 })
    const menu = item('在左侧插入列', next)
    mouse(document.body)
    menu.run()
    expect(text()).toBe('| 项目 |  | 状态 |\n| :--- | --- | ---: |\n| 替换 |  | 待定 |')
  })
})

describe('CodeMirror 生命周期', () => {
  it('从格内 Alt 点击进入源码，切走再回到预览', () => {
    editor()
    mouse(grid().rows[1].cells[0])
    type('改后')
    mouse(active(), { altKey: true })
    expect(view.dom.querySelector('.editing-code')).toBeTruthy()
    expect(grid()).toBeNull()
    expect(view.hasFocus).toBe(true)
    view.contentDOM.blur()
    expect(grid().rows[1].cells[0].textContent).toBe('改后')
  })
  it('重复表格按真实位置更新，前文改动后也不误写', () => {
    editor(`${source}\n\n${source}`)
    const tables = view.dom.querySelectorAll('table')
    mouse(tables[1].rows[1].cells[0])
    type('第二张')
    view.dispatch({ changes: { from: 0, insert: '前文\n\n' } })
    type('最后')
    expect(text()).toBe(`前文\n\n${source}\n\n${source.replace('茶', '最后')}`)
  })
  it('另存为后保留编辑，切换源码或销毁后旧菜单和输入不会回写', () => {
    editor()
    mouse(grid().rows[1].cells[0])
    type('编辑中')
    switchMode(view, false, '笔记/新路径.md')
    checkCell(1, 0)
    type('已保存')
    const old = active(),
      oldMenu = item('删除行')
    switchMode(view, true, '笔记/新路径.md')
    expect(active()).toBeNull()
    oldMenu.run()
    type('过期', old)
    expect(text()).toBe(source.replace('茶', '已保存'))
    switchMode(view, false, '')
    mouse(grid().rows[1].cells[0])
    const stale = item('删除行')
    view.destroy()
    mouse(document.body)
    stale.run()
    expect(text()).toBe(source.replace('茶', '已保存'))
  })
  it('外部替换表格使旧输入框与菜单失效', () => {
    editor()
    mouse(grid().rows[1].cells[0])
    type('旧')
    const input = active(),
      stale = item('删除行')
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: source.replace('茶', '外部更新') },
    })
    type('过期', input)
    stale.run()
    expect(text()).toBe(source.replace('茶', '外部更新'))
  })
})

it('空格、转义竖线和缺省首尾分隔符可往返', () => {
  expect(splitRow('  `甲\\|乙` | 乙 | 尾 ')).toEqual(['`甲\\|乙`', '乙', '尾'])
  expect(joinRows([['', 'a|b', 'c\\|d']])).toBe('|  | a\\|b | c\\|d |')
  expect(splitRow('|  |  |')).toEqual(['', ''])
})

it('长文档末尾插入后，编辑焦点跟随实际表格', () => {
  const content = '# 章节\n\n正文\n\n'.repeat(700)
  editor(content)
  view.dispatch({ selection: { anchor: content.length } })
  insertTable(view)
  checkCell(0, 0)
  type('尾部表格')
  expect(text()).toContain(content + '| 尾部表格 |')
})

it('引用中的紧凑表格只修改目标行，保留引用前缀与缺失的格子', () => {
  const doc = '> 名称 | 数量\n> --- | ---\n> 奶茶'
  editor(doc)
  mouse(grid().rows[1].cells[1])
  type('2')
  expect(text()).toBe('> 名称 | 数量\n> --- | ---\n> | 奶茶 | 2 |')
  press('Enter')
  checkCell(2, 1)
  expect(text()).toContain('\n> |  |  |')
})

it('多次插入不会重用相邻表格的旧输入', () => {
  editor('')
  insertTable(view)
  const first = active()
  type('一')
  insertTable(view)
  expect(view.dom.querySelectorAll('table')).toHaveLength(2)
  expect(view.dom.querySelectorAll('input.table-cell-input')).toHaveLength(1)
  expect(active() === first).toBe(false)
  checkCell(0, 0)
  type('二')
  expect(text()).toMatch(/\| 二 [^]*\n\n\| 一 /)
})

it('复制和粘贴仅作用于右键单元格，并转义竖线和换行', () => {
  editor()
  const cell = cellClipboard(view, grid().rows[1].cells[1])!
  expect(cell.value).toBe('待定')
  cell.put('通过|复核\n完成')
  expect(text()).toContain('| 茶 | 通过\\|复核 完成 |')
  expect(active().value).toBe('通过|复核 完成')
  undo(view)
  expect(text()).toBe(source)
})
