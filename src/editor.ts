import { t } from './i18n'
import { EditorState, Compartment, EditorSelection } from '@codemirror/state'
import { EditorView, keymap, placeholder, lineNumbers, highlightActiveLine } from '@codemirror/view'
import {
  defaultKeymap,
  history,
  historyKeymap,
  undoDepth,
  redoDepth,
  indentWithTab,
  undo,
  redo,
  selectAll,
} from '@codemirror/commands'
import { markdown, markdownKeymap } from '@codemirror/lang-markdown'
import { defaultHighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { searchKeymap, search, closeSearchPanel, searchPanelOpen, openSearchPanel } from '@codemirror/search'
import { GFM } from '@lezer/markdown'
import { livePreview, trackEditing } from './preview'
import { lineFormat } from './text.ts'
import { insertTable } from './table'
import { focusLines } from './focus'
import { visit } from './platform'

const display = new Compartment()
const language = new Compartment()
function translations() {
  return [
    EditorView.contentAttributes.of({ 'aria-label': t('Markdown 编辑区'), spellcheck: 'false' }),
    placeholder(t('开始写作…')),
    EditorState.phrases.of({
      Find: t('查找'),
      Replace: t('替换'),
      'Replace all': t('全部替换'),
      next: t('下一个'),
      previous: t('上一个'),
      all: t('全部'),
      'match case': t('区分大小写'),
      regexp: t('正则'),
      'by word': t('全词匹配'),
      replace: t('替换'),
      'replace all': t('全部替换'),
      close: t('关闭'),
      'on line': t('所在行'),
      'replaced match on line $': t('第 $ 行的匹配项已替换'),
      'replaced $ matches': t('已替换 $ 个匹配项'),
      'current match': t('当前匹配项'),
      'Go to line': t('跳转到行'),
      go: t('前往'),
      'Selection deleted': t('已删除选区'),
    }),
  ]
}
export function updateEditorLanguage(view: EditorView, source: boolean, path: string) {
  const searching = searchPanelOpen(view.state)
  if (searching) closeSearchPanel(view)
  view.dispatch({ effects: [language.reconfigure(translations()), display.reconfigure(mode(source, path))] })
  if (searching) openSearchPanel(view)
}
export const mode = (source: boolean, path: string) =>
  source
    ? [
        EditorView.editorAttributes.of({ class: 'source' }),
        lineNumbers(),
        highlightActiveLine(),
        syntaxHighlighting(defaultHighlightStyle),
      ]
    : livePreview(path)
export function switchMode(v: EditorView, source: boolean, path: string) {
  v.dispatch({ effects: display.reconfigure(mode(source, path)) })
}
export function makeEditor(
  content: string,
  path: string,
  source: boolean,
  update: (textChanged: boolean) => void,
  paste: (image: File) => void,
  error: (e: unknown) => void,
) {
  const v = new EditorView({
    parent: document.getElementById('editor')!,
    doc: content,
    extensions: [
      history(),
      trackEditing,
      focusLines,
      markdown({ extensions: [GFM], addKeymap: false }),
      language.of(translations()),
      search({ top: true }),
      keymap.of([...markdownKeymap, ...historyKeymap, ...searchKeymap, indentWithTab, ...defaultKeymap]),
      EditorView.lineWrapping,

      display.of(mode(source, path)),
      EditorView.updateListener.of((u) => {
        if (u.selectionSet || u.docChanged) update(u.docChanged)
      }),
      EditorView.domEventHandlers({
        paste(e) {
          const file = e.clipboardData?.files[0]
          if (file?.type.startsWith('image/')) {
            e.preventDefault()
            paste(file)
            return true
          }
        },
        mousedown(e) {
          const link = (e.target as Element)?.closest<HTMLElement>('[data-href]')
          if (link && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            visit(link.dataset.href!).catch(error)
            return true
          }
        },
      }),
    ],
  })
  return v
}
export function insert(v: EditorView, value: string, offset = value.length, end = offset) {
  const { from, to } = v.state.selection.main
  v.dispatch({
    changes: { from, to, insert: value },
    selection: { anchor: from + offset, head: from + end },
    userEvent: 'input',
    scrollIntoView: true,
  })
  v.focus()
}
function wrap(v: EditorView, left: string, right = left, sample = '') {
  const { doc, selection } = v.state
  const { from, to } = selection.main
  const body = doc.sliceString(from, to)
  if (
    from >= left.length &&
    doc.sliceString(from - left.length, from) === left &&
    doc.sliceString(to, to + right.length) === right
  ) {
    v.dispatch({
      changes: [
        { from: from - left.length, to: from },
        { from: to, to: to + right.length },
      ],
      selection: { anchor: from - left.length, head: to - left.length },
      userEvent: 'input',
    })
    v.focus()
  } else if (body.length >= left.length + right.length && body.startsWith(left) && body.endsWith(right)) {
    const inner = body.slice(left.length, -right.length)
    insert(v, inner, 0, inner.length)
  } else insert(v, left + (body || sample) + right, left.length, left.length + (body || sample).length)
}
export const formats: Record<string, string> = {
  bold: '**',
  italic: '*',
  strike: '~~',
  code: '`',
  mark: '==',
  math: '$',
}
export const prefixes: Record<string, string> = {
  normal: '',
  h1: '# ',
  h2: '## ',
  h3: '### ',
  h4: '#### ',
  h5: '##### ',
  h6: '###### ',
  task: '- [ ] ',
  bullet: '- ',
  ordered: '1. ',
  quote: '> ',
}
export function format(v: EditorView, op: string) {
  const { doc, selection } = v.state
  const { from, to } = selection.main
  if (op in formats) {
    wrap(v, formats[op])
    return
  }
  if (op in prefixes) {
    const start = doc.lineAt(from).number,
      end = doc.lineAt(Math.max(from, to - 1)).number
    const changes = []
    for (let n = start; n <= end; n++) {
      const line = doc.line(n),
        next = lineFormat(line.text, op === 'ordered' ? `${n - start + 1}. ` : prefixes[op])
      const tail = line.text.match(/^(?:\s*)(?:#{1,6} |[-+*] (?:\[[ xX]\] )?|\d+\. |> )?(.*)$/)![1]
      changes.push({
        from: line.from,
        to: line.to - tail.length,
        insert: next.slice(0, next.length - tail.length),
      })
    }
    const change = v.state.changes(changes)
    v.dispatch({
      changes: change,
      selection: EditorSelection.single(change.mapPos(from, 1), change.mapPos(to, 1)),
      userEvent: 'input',
    })
    v.focus()
    return
  }
  if (op === 'link') {
    const name = doc.sliceString(from, to) || t('链接文字')
    insert(v, `[${name}](https://)`, name.length + 3, name.length + 11)
    return
  }
  if (op === 'table') return insertTable(v)
  const blocks: Record<string, string> = {
    diagram:
      '```mermaid\nflowchart LR\n  A[' +
      t('开始') +
      '] --> B[' +
      t('写作') +
      '] --> C[' +
      t('结束') +
      ']\n```',
    rule: '---',
    fence: '```\n' + doc.sliceString(from, to) + '\n```',
    formula: '$$\n' + (doc.sliceString(from, to) || 'x^2') + '\n$$',
  }
  if (op in blocks) {
    const before = from && doc.lineAt(from).from !== from ? '\n\n' : ''
    const after = doc.lineAt(to).to > to ? '\n\n' : '\n'
    const cursor = before.length + ({ fence: 4, formula: 3 }[op] ?? blocks[op].length + 1)
    insert(v, before + blocks[op] + after, cursor, cursor + (op === 'formula' && from === to ? 3 : 0))
    return
  }
  if (op === 'find') {
    openSearchPanel(v)
    return
  }
  v.focus()
  if (op === 'undo') undo(v)
  if (op === 'redo') redo(v)
  if (op === 'all') selectAll(v)
}

const syntaxTools: Record<string, string> = {
  StrongEmphasis: 'bold',
  Emphasis: 'italic',
  Strikethrough: 'strike',
  InlineCode: 'code',
  Task: 'task',
  BulletList: 'bullet',
  OrderedList: 'ordered',
  Blockquote: 'quote',
  Link: 'link',
  Image: 'image',
  Table: 'table',
  FencedCode: 'fence',
}
const toggleTools = new Set(Object.values(syntaxTools))
export function updateTools(view: EditorView, toolbar: HTMLElement) {
  const state = view.state,
    cursor = state.selection.main.head
  const current = new Set<string>()
  const tree = syntaxTree(state)
  for (
    let node: ReturnType<typeof tree.resolveInner> | null = tree.resolveInner(cursor, -1);
    node;
    node = node.parent
  ) {
    const id = syntaxTools[node.name]
    if (id) current.add(id)
  }
  if (current.has('task')) current.delete('bullet')
  for (const item of toolbar.querySelectorAll<HTMLButtonElement>('button[data-command]')) {
    const id = item.dataset.command!
    if (id === 'undo' || id === 'redo') {
      item.disabled = (id === 'undo' ? undoDepth(state) : redoDepth(state)) === 0
      continue
    }
    item.classList.toggle('checked', current.has(id))
    if (toggleTools.has(id)) item.setAttribute('aria-pressed', String(current.has(id)))
  }
}
