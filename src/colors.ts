import { t } from './i18n'
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState, Range } from '@codemirror/state'
import { Decoration, type EditorView } from '@codemirror/view'
import { GFM, parser } from '@lezer/markdown'
import { Check, Eraser, createElement } from 'lucide'
import './colors.css'

type Colors = { color?: string; background?: string }
type Interval = { from: number; to: number }
type Span = Interval & { start: number; end: number; colors: Colors }
const legacy = '=='
const hex = /^#[0-9a-f]{6}$/i
const fallback = parser.configure(GFM)
const previewCache = new WeakMap<ReturnType<typeof syntaxTree>, Span[]>()

// The editor and markdown-it share the same grammar. Never copy a style or
// attribute from Markdown to the DOM, even when the rest of the tag is valid.
export function readColorTag(raw: string): Colors | undefined {
  if (raw.length > 102) return
  const match = /^<span[ \t]+style[ \t]*=[ \t]*(["'])([^<>"'\r\n]+)\1[ \t]*>$/.exec(raw)
  if (!match) return
  const colors: Colors = {}
  for (const part of match[2].trim().replace(/;$/, '').split(';')) {
    const prop = /^(color|background-color)[ \t]*:[ \t]*(#[0-9a-f]{6})$/i.exec(part.trim())
    if (!prop) return
    const key = prop[1].toLowerCase() === 'color' ? 'color' : 'background'
    if (colors[key]) return
    colors[key] = prop[2].toLowerCase()
  }
  return colors
}

export function colorStyle({ color, background }: Colors) {
  return [color && `color:${color}`, background && background !== legacy && `background-color:${background}`]
    .filter(Boolean)
    .join(';')
}

// A color pair belongs to one inline context and one line. Markdown's own
// parser excludes escaped tags, code, image descriptions and link targets.
function scan(state: EditorState, edit: boolean) {
  const { doc, selection } = state
  const first = edit ? doc.lineAt(selection.main.from).from : 0
  const last = edit ? doc.lineAt(selection.main.to).to : doc.length
  const spans: Span[] = []
  const locked: Interval[] = []
  const stack: (Interval & { colors: Colors; parent: number })[] = []
  let tree = edit ? ensureSyntaxTree(state, last, 50) : syntaxTree(state)
  if (!tree || (!tree.length && doc.length)) tree = fallback.parse(doc.toString())
  const cached = !edit && previewCache.get(tree)
  if (cached) return { spans: cached, locked }
  let formulas: Interval[] = []
  tree.iterate({
    from: first,
    to: last,
    enter(ref) {
      const { name, from, to } = ref
      if (name === 'Table' && !edit) return false // The table widget uses render().
      if (
        /^(InlineCode|FencedCode|CodeBlock|Image|URL|Autolink|HTMLBlock|LinkReference|LinkTitle|LinkLabel|HorizontalRule|CommentBlock)$/.test(
          name,
        )
      ) {
        if (edit) locked.push({ from, to })
        return false
      }
      if (
        name === 'Paragraph' ||
        name === 'Task' ||
        name.startsWith('ATXHeading') ||
        name.startsWith('SetextHeading')
      ) {
        formulas = []
        const text = doc.sliceString(from, to)
        if (text.includes('$')) {
          for (const m of text.matchAll(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g)) {
            if (text[m.index! - 1] === '\\') continue
            const a = from + m.index!
            formulas.push({ from: a, to: a + m[0].length })
          }
          if (edit) locked.push(...formulas)
        }
      }
      if (name !== 'HTMLTag') {
        if (
          edit &&
          (name.endsWith('Mark') || name === 'TaskMarker' || name === 'TableDelimiter' || name === 'Escape')
        )
          locked.push({ from, to })
        return
      }
      if (formulas.some((f) => f.from <= from && from < f.to)) return false
      const raw = doc.sliceString(from, to)
      const colors = readColorTag(raw)
      const parent = ref.node.parent!.from
      if (colors) stack.push({ from, to, colors, parent })
      else if (raw === '</span>') {
        const open = stack.pop()
        if (open && open.parent === parent && open.from >= doc.lineAt(from).from) {
          spans.push({ from: open.from, start: open.to, end: from, to, colors: open.colors })
        }
      }
      if (edit) locked.push({ from, to })
      return false
    },
  })
  if (edit) {
    const text = doc.sliceString(first, last)
    for (const m of text.matchAll(/==[^=\n]+==/g)) {
      const from = first + m.index!,
        to = from + m[0].length
      if (text[m.index! - 1] === '\\' || locked.some((r) => r.from <= from && from < r.to)) continue
      spans.push({ from, start: from + 2, end: to - 2, to, colors: { background: legacy } })
    }
    for (const m of text.matchAll(/\n/g)) {
      const from = first + m.index!
      locked.push({ from, to: from + m[0].length })
    }
  }
  spans.sort((a, b) => a.from - b.from)
  if (!edit) previewCache.set(tree, spans)
  return { spans, locked }
}

export function decorateColors(
  state: EditorState,
  ranges: Range<Decoration>[],
  inside: (from: number, to: number) => boolean,
) {
  for (const { from, start, end, to, colors } of scan(state, false).spans) {
    const delimiter = inside(from, to) ? Decoration.mark({ class: 'markup' }) : Decoration.replace({})
    ranges.push(delimiter.range(from, start), delimiter.range(end, to))
    if (start < end) {
      const cls = 'md-color' + (colors.color ? ' md-ink' : '') + (colors.background ? ' md-tint' : '')
      ranges.push(
        Decoration.mark({ class: cls, attributes: { style: colorStyle(colors) } }).range(start, end),
      )
    }
  }
}

function delimiters(colors: Colors) {
  const style = colorStyle(colors)
  const mark = colors.background === legacy ? legacy : ''
  return [style ? `<span style="${style}">${mark}` : mark, style ? `${mark}</span>` : mark]
}

// Split only the affected spans, keeping the unselected prefix and suffix in
// their original colors. Source offsets and CM selections both use UTF-16.
function paint(view: EditorView, patch: Colors, { spans, locked }: ReturnType<typeof scan>) {
  const { doc, selection, readOnly } = view.state
  if (readOnly) return
  const sel = selection.main
  const touched = spans.filter((span) => sel.from < span.to && sel.to > span.from)
  const active = touched[touched.length - 1]
  if (sel.empty && !active) {
    if (locked.some((r) => r.from < sel.from && r.to > sel.to)) return
    const [left, right] = delimiters(patch)
    if (left)
      view.dispatch({
        changes: { from: sel.from, insert: left + right },
        selection: { anchor: sel.from + left.length },
        userEvent: 'input.color',
      })
    return
  }
  const start = sel.empty ? active.start : sel.from
  const end = sel.empty ? active.end : sel.to
  let from = sel.from,
    to = sel.to
  const tags = new Map<number, Colors | null>()
  for (const span of spans) {
    if (span.to <= start || span.from >= end) continue
    from = Math.min(from, span.from)
    to = Math.max(to, span.to)
    tags.set(span.from, span.colors)
    tags.set(span.end, null)
    if (span.colors.background === legacy) {
      locked.push({ from: span.from, to: span.start }, { from: span.end, to: span.to })
    }
  }
  let changed = false
  let insert = ''
  let anchor: number | undefined,
    head = 0
  const styles: Colors[] = [{}]
  function write(a: number, b: number, colors: Colors, selected: boolean) {
    const [left, right] = delimiters(colors)
    const offset = from + insert.length + left.length
    if (selected) {
      const old = styles[styles.length - 1]
      if (old.color !== colors.color || old.background !== colors.background) changed = true
      anchor ??= offset
      head = offset + b - a
      if (sel.empty) {
        if (a <= sel.head) anchor = offset + Math.min(b, sel.head) - a
        head = anchor
      }
    }
    insert += left + doc.sliceString(a, b) + right
  }
  function text(a: number, b: number) {
    const current = styles[styles.length - 1]
    let l = Math.max(a, start),
      r = Math.min(b, end)
    if (l >= r) {
      if (a < b) write(a, b, current, false)
      else if (start === end && a === start) write(a, b, { ...current, ...patch }, true)
      return
    }
    // Keep Markdown separators (e.g. the space after # or - [ ]) outside
    // new spans. Existing colored whitespace is part of the user's content.
    const body = doc.sliceString(l, r)
    if (!current.color && !current.background) {
      l += body.length - body.trimStart().length
      r -= body.length - body.trimEnd().length
      if (l >= r) {
        insert += doc.sliceString(a, b)
        return
      }
    }
    const next = { ...current, ...patch }
    if (a < l) write(a, l, current, false)
    write(l, r, next, true)
    if (r < b) write(r, b, current, false)
  }
  let pos = from
  for (const part of locked.sort((a, b) => a.from - b.from || b.to - a.to)) {
    if (part.to <= pos || part.from >= to) continue
    if (part.from >= pos) text(pos, part.from)
    const tag = tags.get(part.from)
    if (tag) styles.push({ ...styles[styles.length - 1], ...tag })
    else if (tag === null) styles.pop()
    else insert += doc.sliceString(Math.max(part.from, pos), Math.min(part.to, to))
    pos = Math.min(to, part.to)
  }
  text(pos, to)
  if (!changed || anchor === undefined) return
  if (sel.anchor > sel.head) [anchor, head] = [head, anchor]
  view.dispatch({ changes: { from, to, insert }, selection: { anchor, head }, userEvent: 'input.color' })
}

const palette = () => [
  [t('石墨'), '#495664', '#e2e7ec'],
  [t('朱红'), '#c43645', '#ffd3d4'],
  [t('橘子'), '#bb531c', '#ffddbc'],
  [t('琥珀'), '#946600', '#ffedaf'],
  [t('青叶'), '#418234', '#d8efbd'],
  [t('松绿'), '#087966', '#bdeee0'],
  [t('湖蓝'), '#2468bd', '#cae5ff'],
  [t('紫藤'), '#7951bb', '#e5d7ff'],
  [t('玫瑰'), '#b63581', '#fbd3ea'],
]
let dismiss: (() => void) | undefined

export function showColors(view: EditorView, anchor: HTMLElement | { x: number; y: number }) {
  dismiss?.()
  const panel = document.createElement('div')
  panel.className = 'color-palette'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', t('文字与背景颜色'))
  const { doc, selection } = view.state
  const sel = selection.main
  const current: Colors = {}
  const context = scan(view.state, true)
  for (const span of context.spans) {
    if (span.from <= sel.from && span.to >= sel.to && span.from < sel.to && span.to > sel.from)
      Object.assign(current, span.colors)
  }
  if (current.background === legacy) current.background = '#ffedaf'
  const controller = new AbortController()
  const { signal } = controller
  function close() {
    controller.abort()
    panel.remove()
    dismiss = undefined
  }
  dismiss = close
  function choose(patch: Colors) {
    close()
    if (view.state.doc !== doc || !selection.eq(view.state.selection)) return
    paint(view, patch, context)
    view.focus()
  }
  function button(label: string, patch: Colors) {
    const el = document.createElement('button')
    el.type = 'button'
    el.title = label
    el.setAttribute('aria-label', label)
    el.onclick = () => choose(patch)
    return el
  }
  for (const key of ['color', 'background'] as const) {
    const ink = key === 'color'
    const title = ink ? t('文字颜色') : t('背景高亮')
    const header = document.createElement('div')
    header.className = 'color-heading'
    header.textContent = title
    const reset = button(ink ? t('去除文字颜色') : t('去除高亮'), { [key]: undefined })
    reset.textContent = ink ? t('默认颜色') : t('无高亮')
    header.append(reset)
    const row = document.createElement('div')
    row.className = 'color-row'
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', title)
    for (const [name, fg, bg] of palette()) {
      const value = ink ? fg : bg
      const swatch = button(`${title} · ${name} ${value}`, { [key]: value })
      swatch.style.backgroundColor = value
      swatch.setAttribute('aria-pressed', String(current[key] === value))
      if (current[key] === value)
        swatch.append(createElement(Check, { width: '15', height: '15', stroke: ink ? 'white' : '#273936' }))
      row.append(swatch)
    }
    const custom = document.createElement('input')
    custom.type = 'color'
    custom.title = t('自定义{0}', title)
    custom.setAttribute('aria-label', custom.title)
    custom.value = current[key] || (ink ? '#087966' : '#ffedaf')
    custom.onchange = () => {
      if (hex.test(custom.value)) choose({ [key]: custom.value })
    }
    row.append(custom)
    panel.append(header, row)
  }
  const clear = button(t('去除所有颜色'), { color: undefined, background: undefined })
  clear.append(createElement(Eraser, { width: '15', height: '15' }), clear.title)
  panel.append(clear)
  document.body.append(panel)
  const { left, top, bottom } =
    anchor instanceof HTMLElement
      ? anchor.getBoundingClientRect()
      : { left: anchor.x, top: anchor.y, bottom: anchor.y }
  panel.style.left = Math.max(8, Math.min(left, innerWidth - panel.offsetWidth - 8)) + 'px'
  panel.style.top =
    Math.max(8, bottom + panel.offsetHeight + 14 > innerHeight ? top - panel.offsetHeight - 6 : bottom + 6) +
    'px'
  panel.onmousedown = (e) => {
    if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!panel.contains(e.target as Node)) close()
    },
    { capture: true, signal },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        view.focus()
      } else if (!panel.contains(e.target as Node)) close()
    },
    { capture: true, signal },
  )
  window.addEventListener('resize', close, { signal })
  window.addEventListener(
    'blur',
    () => {
      if (!(document.activeElement instanceof HTMLInputElement && panel.contains(document.activeElement)))
        close()
    },
    { signal },
  )
  const first =
    panel.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ??
    panel.querySelector<HTMLButtonElement>('.color-row button')!
  first.focus({ preventScroll: true })
}
