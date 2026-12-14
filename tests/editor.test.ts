import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { makeEditor, format, switchMode, insert } from '../src/editor'
import { EditorView } from '@codemirror/view'
import { undo } from '@codemirror/commands'
import { outline, imageLink, count } from '../src/text'
import { render, htmlFile } from '../src/render'

let view: EditorView
const md =
  '# 测试\n\n正文 **加粗** 和 $E=mc^2$。\n\n- [ ] 任务\n\n| 项目 | 进度 |\n|---|---|\n| Windows | 测试中 |\n\n```rust\nfn main() {}\n```\n'
function editor(source = false, content = md) {
  view = makeEditor(content, '', source, vi.fn(), vi.fn(), vi.fn())
}
beforeEach(() => {
  document.body.innerHTML = '<div id="editor"></div>'
})
afterEach(() => view?.destroy())
describe('即时编辑', () => {
  it('源码新建后多次切换，另存为也不丢光标、历史或内容', () => {
    editor(true, '')
    insert(view, md)
    for (const mode of [false, true, false]) {
      switchMode(view, mode, '路径/中文.md')
      expect(view.dom.classList.contains('source')).toBe(mode)
      expect(view.state.doc.toString()).toBe(md)
      expect(view.state.selection.main.head).toBe(md.length)
    }
    expect(view.dom.querySelector('table')?.textContent).toContain('Windows')
    expect(view.dom.querySelector('.katex')).toBeTruthy()
    expect(view.dom.querySelector('.hljs-keyword')?.textContent).toBe('fn')
    expect(undo(view)).toBe(true)
    expect(view.state.doc.length).toBe(0)
  })
  it('即时模式另存为，勾选任务和撤销', () => {
    editor()
    switchMode(view, false, 'path.md')
    view.dom.querySelector<HTMLInputElement>('input.taskbox')!.click()
    expect(view.state.doc.toString()).toBe(md.replace('[ ]', '[x]'))
    switchMode(view, true, 'path.md')
    undo(view)
    expect(view.state.doc.toString()).toBe(md)
  })
  it('格式命令能选中正文并取消加粗', () => {
    editor(false, '中文')
    view.dispatch({ selection: { anchor: 0, head: 2 } })
    format(view, 'bold')
    expect(view.state.doc.toString()).toBe('**中文**')
    format(view, 'bold')
    expect(view.state.doc.toString()).toBe('中文')
    format(view, 'h2')
    expect(view.state.doc.toString()).toBe('## 中文')
  })
  it('从选中块回到源码不会丢失原始空格', () => {
    editor(false, '# 标题\n\n```js\nconst x = 0;  \n```\n')
    view.dom.querySelector('.preview')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(view.dom.querySelector('.editing-code')).toBeTruthy()
    expect(view.state.doc.toString()).toContain('0;  \n')
  })
})
it('文档大纲忽略代码块内的标题', () => {
  expect(outline('标题\n===\n\n```md\n# example\n```\n\n## **二级**').map((h) => h.text)).toEqual([
    '标题',
    '二级',
  ])
})
it('中英文混排计数及各系统的图片相对路径', () => {
  expect(count('中文Rust编辑器 hello 2026')).toBe(8)
  expect(imageLink('\\\\?\\C:\\笔记\\a b.png', '\\\\?\\C:\\笔记\\文档.md')).toBe('![a b.png](a%20b.png)')
  expect(imageLink('/home/me/a.png', '/home/me/notes.md')).toBe('![a.png](a.png)')
})
it('HTML 导出保留公式和表格，对原始标签进行转义', async () => {
  const out = await htmlFile(md, '', '<测试>')
  expect(out).toContain('<math')
  expect(out).toContain('<table>')
  expect(out).toContain('&lt;测试&gt;')
  expect(render('<script>alert(0)</script>')).not.toContain('<script>')
})

it('原地编辑表格会转义竖线，单步撤销恢复原格式', () => {
  editor()
  const cell = view.dom.querySelector('td')!
  cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  expect(document.querySelector('dialog')).toBeNull()
  const input = view.dom.querySelector<HTMLInputElement>('td.table-cell-active input.table-cell-input')!
  expect(document.activeElement).toBe(input)
  expect(input.value).toBe('Windows')
  input.value = '甲|乙'
  input.dispatchEvent(new Event('input'))
  expect(view.state.doc.toString()).toContain('| 甲\\|乙 | 测试中 |')
  expect(document.activeElement).toBe(input)
  document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  expect(view.dom.querySelector('.table-cell-input')).toBeNull()
  expect(view.dom.querySelector('td')?.textContent).toBe('甲|乙')
  expect(undo(view)).toBe(true)
  expect(view.state.doc.toString()).toBe(md)
})

it('Mermaid 在本地转成静态图像，HTML 保留脚注并移除远程字体', async () => {
  const html = await htmlFile('看图[^1]\n\n```mermaid\ngraph LR\n A-->B\n```\n\n[^1]: 脚注内容。', '', '图')
  expect(html).toContain('data:image/svg+xml')
  expect(html).not.toContain('googleapis')
  expect(html).toContain('footnote-ref')
})
