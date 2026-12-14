import { t } from './i18n'
import { decorateColors } from './colors'
import { welcomeIntro } from './examples'
import { TableWidget } from './table'
import { EditorState, StateField, StateEffect, type Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import { syntaxTree } from '@codemirror/language'
import { math, render, diagrams } from './render'
import { resolveImage } from './platform'

class Check extends WidgetType {
  constructor(readonly done: boolean) {
    super()
  }
  eq(o: Check) {
    return o.done === this.done
  }
  toDOM(view: EditorView) {
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.className = 'taskbox'
    box.checked = this.done
    box.ariaLabel = t('标记任务完成')
    box.onmousedown = (e) => e.preventDefault()
    box.onchange = () => {
      const pos = view.posAtDOM(box)
      const line = view.state.doc.lineAt(pos)
      const i = line.text.search(/\[[ xX]\]/)
      if (i < 0) return
      view.dispatch({
        changes: { from: line.from + i + 1, to: line.from + i + 2, insert: this.done ? ' ' : 'x' },
        userEvent: 'input.task',
      })
    }
    return box
  }
}
function renderBlock(el: HTMLElement, source: string, path: string, view: EditorView) {
  el.innerHTML = render(source)
  for (const img of el.querySelectorAll('img')) {
    const src = img.getAttribute('src') || ''
    img.removeAttribute('src')
    img.referrerPolicy = 'no-referrer'
    img.draggable = false
    img.onload = () => view.requestMeasure()
    resolveImage(src, path)
      .then((s) => (img.src = s))
      .catch(() => {
        img.alt = t('图片不可用') + ' · ' + img.alt
      })
  }
}
class Preview extends WidgetType {
  constructor(
    readonly kind: string,
    readonly source: string,
    readonly path: string,
  ) {
    super()
  }
  eq(o: Preview) {
    return this.kind === o.kind && this.source === o.source && this.path === o.path
  }
  toDOM(view: EditorView) {
    const el = document.createElement('span')
    el.className = 'preview ' + this.kind
    el.title = t('点击编辑')
    if (this.kind === 'inline' || this.kind === 'formula')
      el.innerHTML = math(this.source, this.kind === 'formula')
    else if (this.kind === 'bullet') el.textContent = '•'
    else if (this.kind === 'rule') el.append(document.createElement('hr'))
    else renderBlock(el, this.source, this.path, view)
    if (this.kind === 'fencedcode' && el.querySelector('.language-mermaid')) {
      diagrams(el)
        .then(() => view.requestMeasure())
        .catch(() => {
          /* Preserve the fenced source on failure. */
        })
    }
    el.onmousedown = (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      const pos = view.posAtDOM(el)
      view.focus()
      view.dispatch({ selection: { anchor: pos + 1 }, scrollIntoView: true })
    }
    return el
  }
}
export const showMarkup = StateEffect.define<boolean>()
const editing = StateField.define<boolean>({
  create: () => false,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(showMarkup)) return e.value
    return v
  },
})
export const trackEditing = [
  editing,
  EditorView.domEventHandlers({
    focus(_, v) {
      v.dispatch({ effects: showMarkup.of(true) })
    },
    blur(_, v) {
      v.dispatch({ effects: showMarkup.of(false) })
    },
  }),
]
export const livePreview = (path: string) => [
  StateField.define({
    create: (state: EditorState) => decorate(state, path),
    update(value, tr) {
      return tr.docChanged ||
        tr.selection ||
        tr.state.field(editing) !== tr.startState.field(editing) ||
        syntaxTree(tr.startState) !== syntaxTree(tr.state)
        ? decorate(tr.state, path)
        : value
    },
    provide: (field) => EditorView.decorations.from(field),
  }),
]

function decorate(state: EditorState, path: string) {
  const doc = state.doc,
    sel = state.selection.main,
    focus = state.field(editing)
  const ranges: Range<Decoration>[] = []
  const inside = (from: number, to: number) => focus && sel.from <= to && sel.to >= from
  const mark = (a: number, b: number, cls: string, attrs?: Record<string, string>) => {
    if (a < b) ranges.push(Decoration.mark({ class: cls, attributes: attrs }).range(a, b))
  }
  const line = (pos: number, cls: string) =>
    ranges.push(Decoration.line({ class: cls }).range(doc.lineAt(pos).from))
  const replace = (a: number, b: number, widget?: WidgetType) => {
    if (a < b) ranges.push(Decoration.replace({ widget }).range(a, b))
  }
  const preview = (a: number, b: number, kind: string, raw = doc.sliceString(a, b)) =>
    replace(a, b, new Preview(kind, raw, path))
  const delimiter = (a: number, b: number, on: boolean) => (on ? mark(a, b, 'markup') : replace(a, b))
  line(sel.head, 'current-line')
  if (
    !path &&
    doc.length >= welcomeIntro.length &&
    doc.sliceString(0, welcomeIntro.length) === welcomeIntro &&
    doc.line(3).to === welcomeIntro.length
  ) {
    line(0, 'intro-heading')
    line(doc.line(3).from, 'intro-caption')
  }
  syntaxTree(state).iterate({
    enter(ref) {
      const { name, from, to, node } = ref
      const active = inside(from, to),
        first = doc.lineAt(from)
      if (name.startsWith('ATXHeading') || name.startsWith('SetextHeading')) {
        line(from, 'heading h' + name.slice(-1))
        const atx = name.startsWith('ATX')
        for (const m of node.getChildren('HeaderMark'))
          delimiter(m.from, Math.min(m.to + (atx && m.from === from ? 1 : 0), to), active)
      } else if (name === 'HorizontalRule') {
        if (!active) preview(from, to, 'rule')
        return false
      } else if (name === 'QuoteMark') {
        line(from, 'quoted')
        delimiter(
          from,
          Math.min(to + (doc.sliceString(to, to + 1) === ' ' ? 1 : 0), first.to),
          inside(first.from, first.to),
        )
      } else if (name === 'ListMark') {
        if (!inside(first.from, first.to) && !/^\d/.test(doc.sliceString(from, to))) {
          if (node.parent?.getChild('Task')) replace(from, Math.min(to + 1, first.to))
          else preview(from, to, 'bullet')
        }
      } else if (name === 'TaskMarker') {
        const done = doc.sliceString(from, to).toLowerCase() === '[x]'
        if (!inside(first.from, first.to)) replace(from, to, new Check(done))
        if (done) mark(Math.min(to + 1, first.to), first.to, 'completed')
      } else if (['InlineCode', 'Emphasis', 'StrongEmphasis', 'Strikethrough'].includes(name)) {
        mark(from, to, name)
        for (let n = node.firstChild; n; n = n.nextSibling)
          if (n.name.endsWith('Mark')) delimiter(n.from, n.to, active)
        if (name === 'InlineCode') return false
      } else if (name === 'Link') {
        const url = node.getChild('URL'),
          end = node.getChildren('LinkMark')[1]
        if (url && end) {
          mark(from + 1, end.from, 'doc-link', { 'data-href': doc.sliceString(url.from, url.to) })
          delimiter(from, from + 1, active)
          delimiter(end.from, to, active)
        }
      } else if (name === 'Table' && !(focus && sel.from < to && sel.to > from)) {
        // A caret on the boundary can coexist with the inline editor. Alt-click moves inside.
        replace(from, to, new TableWidget(doc.sliceString(from, to), path, renderBlock))
        return false
      } else if (name === 'Image' || name === 'Table' || name === 'FencedCode' || name === 'CodeBlock') {
        if (!active) preview(from, to, name.toLowerCase())
        else
          for (let i = first.number; i <= doc.lineAt(to).number; i++) line(doc.line(i).from, 'editing-code')
        return false
      } else if (name === 'Paragraph') {
        const raw = doc.sliceString(from, to)
        const expr = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|==([^=\n]+)==/g
        for (const m of raw.matchAll(expr)) {
          const a = from + m.index!,
            b = a + m[0].length
          if (
            (a > from && doc.sliceString(a - 1, a) === '\\') ||
            node.getChildren('InlineCode').some((c) => a >= c.from && a < c.to) ||
            node.getChildren('Image').some((c) => a < c.to && b > c.from)
          )
            continue
          if (m[3]) {
            mark(a, b, 'highlight')
            delimiter(a, a + 2, inside(a, b))
            delimiter(b - 2, b, inside(a, b))
          } else if (!inside(a, b)) preview(a, b, m[1] ? 'formula' : 'inline', m[1] || m[2])
        }
      }
    },
  })
  decorateColors(state, ranges, inside)
  return Decoration.set(ranges, true)
}
