import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { EditorView } from '@codemirror/view'
import { makeEditor } from '../src/editor'
import { contextItems } from '../src/context'
import { outline } from '../src/text'

let view: EditorView
const start = (text: string) => {
  view = makeEditor(text, '', false, vi.fn(), vi.fn(), vi.fn())
}
const menu = (pos: number) => contextItems(view, pos, { x: 50, y: 50 }, vi.fn(), vi.fn())
const choose = (pos: number, label: string) =>
  menu(pos)
    .groups.flat()
    .find((it) => it.label === label)!
    .run()
beforeEach(() => {
  document.body.innerHTML = '<div id="editor"></div>'
})
afterEach(() => view.destroy())
it.each([
  ['普通段落', 1, '正文'],
  ['- [ ] 周日去游泳', 3, '任务'],
  ['正文\n\n## 清单', 7, '标题'],
  ['> 笔记', 1, '引用'],
  ['1. 清单', 0, '列表'],
  ['![图片](a.png)', 0, '图片'],
  ['[链接](https://example.org)', 2, '链接'],
  ['`a`', 1, '行内代码'],
  ['```js\nlet a = 1;\n```', 0, '代码块'],
  ['$E=mc^2$', 1, '数学公式'],
  ['---', 0, '分隔线'],
] as const)('按右键目标区分 %s', (text, pos, kind) => {
  start(text)
  expect(menu(pos).title).toBe(kind)
})
it('操作右击的段落而非其他地方的光标', () => {
  start('第一段\n\n## 标题\n\n- [ ] 待处理')
  choose(9, '提升一级')
  expect(view.state.doc.toString()).toContain('# 标题')
  choose(view.state.doc.length - 2, '标为已完成')
  expect(view.state.doc.toString()).toBe('第一段\n\n# 标题\n\n- [x] 待处理')
})
it('上下文格式菜单保留多行选区', () => {
  start('测试\n第二行\n\n第三行')
  view.dispatch({ selection: { anchor: 1, head: 5 } })
  expect(
    menu(2)
      .groups.flat()
      .map((it) => it.label),
  ).toContain('文字与背景颜色')
  expect(
    menu(2)
      .groups.flat()
      .map((it) => it.label),
  ).toContain('剪切')
  expect(view.dom.querySelectorAll('.focus-range')).toHaveLength(2)
})
it('标题移除标色语法，光标所在段落跨行显示', () => {
  const raw = '## <span style="color:#00aa22">绿色</span>与==高亮==\n\n一句话\n换了行\n\n另一段'
  start(raw)
  expect(outline(raw)[0].text).toBe('绿色与高亮')
  view.dispatch({ selection: { anchor: raw.indexOf('一句话') + 1 } })
  expect(view.dom.querySelectorAll('.focus-range')).toHaveLength(2)
})
