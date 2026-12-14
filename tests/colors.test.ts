import { afterEach, expect, it } from 'vitest'
import { history, undo } from '@codemirror/commands'
import { markdown } from '@codemirror/lang-markdown'
import { EditorState, type Range } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import { GFM } from '@lezer/markdown'
import { decorateColors, showColors } from '../src/colors'
import { livePreview, showMarkup, trackEditing } from '../src/preview'
import { article, htmlFile, render } from '../src/render'

let view: EditorView
const language = markdown({ extensions: [GFM] })
const source = () => view.state.doc.toString()
const selected = () => view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)
function editor(doc: string, anchor = 0, head = doc.length) {
  view = new EditorView({
    parent: document.body,
    doc,
    selection: { anchor, head },
    extensions: [language, history()],
  })
}
function choose(label: string) {
  showColors(view, { x: 20, y: 30 })
  document.querySelector<HTMLButtonElement>(`.color-palette button[aria-label^="${label}"]`)!.click()
  expect(document.querySelector('.color-palette')).toBeNull()
}
afterEach(() => view?.destroy())

it('反向中文选区连续换色、叠加和单独去色，选区与撤销保留', () => {
  editor('甲中文🌿乙', 5, 1)
  choose('文字颜色 · 朱红')
  const red = source()
  expect(red).toBe('甲<span style="color:#c43645">中文🌿</span>乙')
  choose('文字颜色 · 湖蓝')
  choose('背景高亮 · 青叶')
  expect(source()).toBe('甲<span style="color:#2468bd;background-color:#d8efbd">中文🌿</span>乙')
  expect(selected()).toBe('中文🌿')
  expect(view.state.selection.main.anchor).toBeGreaterThan(view.state.selection.main.head)
  choose('去除文字颜色')
  expect(source()).toBe('甲<span style="background-color:#d8efbd">中文🌿</span>乙')
  choose('去除高亮')
  expect(source()).toBe('甲中文🌿乙')
  for (let n = 0; n < 4; n++) expect(undo(view)).toBe(true)
  expect(source()).toBe(red)
})

it('光标在正文和标记中都更新整段，清除后保留光标', () => {
  const doc = '左<span style="color:#009988">春风</span>右'
  editor(doc, doc.indexOf('风'), doc.indexOf('风'))
  choose('背景高亮 · 紫藤')
  expect(source()).toBe('左<span style="color:#009988;background-color:#e5d7ff">春风</span>右')
  expect(view.state.selection.main.head).toBe(source().indexOf('风'))
  view.dispatch({ selection: { anchor: 9 } })
  choose('文字颜色 · 湖蓝')
  expect(source()).toBe('左<span style="color:#2468bd;background-color:#e5d7ff">春风</span>右')
  choose('去除所有颜色')
  expect(source()).toBe('左春风右')
  expect(view.state.selection.main.head).toBe(1)
})

it('无选区时为随后输入准备颜色，重复改色不嵌套', () => {
  editor('甲乙', 1, 1)
  choose('背景高亮 · 朱红')
  choose('文字颜色 · 松绿')
  view.dispatch(view.state.replaceSelection('字'))
  expect(source()).toBe('甲<span style="color:#087966;background-color:#ffd3d4">字</span>乙')
})

it('在已有颜色中只更改所选部分，再选中全部源码去色', () => {
  const doc = '<span style="color:#abcdef">山水画</span>'
  const at = doc.indexOf('水')
  editor(doc, at, at + 1)
  choose('去除高亮')
  expect(source()).toBe(doc)
  choose('文字颜色 · 湖蓝')
  expect(source()).toBe(
    '<span style="color:#abcdef">山</span><span style="color:#2468bd">水</span><span style="color:#abcdef">画</span>',
  )
  expect(selected()).toBe('水')
  view.dispatch({ selection: { anchor: 0, head: source().length } })
  choose('去除所有颜色')
  expect(source()).toBe('山水画')
})

it('旧高亮可叠加文字色、替换背景，再分别撤掉', async () => {
  editor('==重要==', 2, 4)
  choose('文字颜色 · 湖蓝')
  expect(source()).toBe('<span style="color:#2468bd">==重要==</span>')
  expect(render(source())).toContain('<mark>重要</mark>')
  expect((await article(source(), '')).querySelector('mark')?.style.color).toBe('inherit')
  choose('背景高亮 · 紫藤')
  expect(source()).toBe('<span style="color:#2468bd;background-color:#e5d7ff">重要</span>')
  choose('去除高亮')
  expect(source()).toBe('<span style="color:#2468bd">重要</span>')
  expect(selected()).toBe('重要')
})

it('预览只装饰成对标签，进入标记显示源码，并避开代码、公式和转义', () => {
  const span = '<span style="color:#123456">正文</span>'
  const doc = `${span}\n\n\`${span}\` $${span}$ \\${span}\n\n\`\`\`md\n${span}\n\`\`\`\n\n<span style="color:red">x</span>\n\n<span style="color:#123456">`
  const state = EditorState.create({ doc, extensions: [language] })
  for (const active of [true, false]) {
    const ranges: Range<Decoration>[] = []
    decorateColors(state, ranges, () => active)
    expect(ranges).toHaveLength(3)
    const body = ranges.find((r) => r.value.spec.attributes?.style === 'color:#123456')!
    expect(state.sliceDoc(body.from, body.to)).toBe('正文')
    expect(ranges.filter((r) => r.value.spec.class === 'markup')).toHaveLength(active ? 2 : 0)
  }
})

it('打印与 HTML 共用受限样式，内部 Markdown、表格和旧高亮可用', async () => {
  const span = `<span style='background-color: #aAbBcC; color: #113355;'>**说明**</span>`
  const doc = `${span} ==标记==\n\n| 列 |\n|---|\n| ${span} |`
  const print = await article(doc, '')
  const exported = new DOMParser().parseFromString(await htmlFile(doc, '', '测试'), 'text/html')
  for (const root of [print, exported.querySelector('article')!]) {
    expect(root.getAttribute('style')).toContain('print-color-adjust:exact')
    expect(root.querySelector('span')?.getAttribute('style')).toBe('color:#113355;background-color:#aabbcc')
    expect(root.querySelector('td span strong')?.textContent).toBe('说明')
    expect(root.querySelector('mark')?.textContent).toBe('标记')
  }
})

it('拒绝任意 HTML、属性、非法样式、未配对和伪造标记，代码原样显示', () => {
  const color = '<span style="color:#abcdef">'
  const span = `${color}甲</span>`
  for (const input of [
    '<span style="color:#abcdef" onclick="alert(1)">甲</span>',
    '<span style="color:#fff;color:#abcdef">甲</span>',
    '<span style="color:#abcdef;position:fixed">甲</span>',
    '<span style="color:#abcdef;color:#fedcba">甲</span>',
    '<span style="background-color:url(https://example.org/)">甲</span>',
    '<img src=x onerror=alert(1)><script>alert(1)</script>',
    `\\${span}`,
    `\`${span}\``,
    `\`\`\`\n${span}\n\`\`\``,
    `${color}甲\n乙</span>`,
    `${color}甲`,
    '甲</span>',
  ]) {
    const el = document.createElement('div')
    el.innerHTML = render(input)
    expect(el.querySelector('span, img, script, [style]'), input).toBeNull()
    expect(el.textContent).toContain('<')
  }
  expect(render(`${color}<b>甲</b></span>`)).toContain('&lt;b&gt;甲&lt;/b&gt;')
})

it('即时编辑切换时只隐藏受限标签，保留旧高亮和 Markdown 内容', () => {
  const doc = '甲<span style="color:#123456;background-color:#abcdef">**中文**</span> ==旧==乙'
  view = new EditorView({ parent: document.body, doc, extensions: [language, trackEditing, livePreview('')] })
  expect(view.contentDOM.textContent).toBe('甲中文 旧乙')
  expect(view.contentDOM.querySelector('.md-color')?.textContent).toBe('中文')
  expect(view.contentDOM.querySelector('.highlight')?.textContent).toBe('旧')
  view.dispatch({ selection: { anchor: doc.indexOf('文') }, effects: showMarkup.of(true) })
  expect(view.contentDOM.textContent).toContain('style="color:#123456;background-color:#abcdef"')
  choose('文字颜色 · 松绿')
  expect(source()).toContain('**<span style="color:#087966;background-color:#abcdef">中文</span>**')
  expect(view.state.selection.main.head).toBe(source().indexOf('文'))
})

it('跨行上色不破坏标题、列表、链接、代码和公式，去色还原原文', () => {
  const doc =
    '# 标题\n\n- [ ] 待办\n- **加粗** [链接](https://example.org)\n\n`代码` $a+b$\n\n```md\n原样\n```'
  editor(doc)
  choose('背景高亮 · 青叶')
  const block = document.createElement('section')
  block.innerHTML = render(source())
  for (const selector of ['h1 span', 'li.task-list-item span', 'strong span', 'a span'])
    expect(block.querySelector(selector), source()).toBeTruthy()
  expect(block.querySelector('a')?.getAttribute('href')).toBe('https://example.org')
  expect(source()).toContain('`代码` $a+b$\n\n```md\n原样\n```')
  choose('去除所有颜色')
  expect(source()).toBe(doc)
})

it('工具条锚点、自定义色与失效选区保护', () => {
  editor('甲乙')
  const anchor = document.createElement('button')
  showColors(view, anchor)
  const picker = document.querySelector<HTMLInputElement>('input[aria-label="自定义文字颜色"]')!
  picker.value = '#2b536a'
  picker.dispatchEvent(new Event('change'))
  expect(source()).toBe('<span style="color:#2b536a">甲乙</span>')
  showColors(view, anchor)
  const clear = document.querySelector<HTMLButtonElement>('button[aria-label="去除所有颜色"]')!
  view.dispatch({ selection: { anchor: 0 } })
  clear.click()
  expect(source()).toBe('<span style="color:#2b536a">甲乙</span>')
})
