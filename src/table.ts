import { t, translate } from './i18n'
import { undo, redo } from '@codemirror/commands'
import { forceParsing } from '@codemirror/language'
import { type EditorView, WidgetType } from '@codemirror/view'
import './table.css'

// Markdown uses a backslash to escape a literal pipe, including inside inline code.
export function splitRow(line: string): string[] {
  const cells: string[] = []
  let cell = '',
    escape = false
  for (const c of line.trim()) {
    if (c === '|' && !escape) {
      cells.push(cell.trim())
      cell = ''
    } else cell += c
    escape = c === '\\' && !escape
  }
  cells.push(cell.trim())
  if (line.trimStart().startsWith('|')) cells.shift()
  if (!cell.trim() && cells.length > 1) cells.pop()
  return cells
}
export function joinRows(rows: string[][]) {
  return rows
    .map(
      (row) =>
        '| ' +
        row
          .map((value) => {
            let result = '',
              escape = false
            for (const c of value) {
              if (c === '|' && !escape) result += '\\'
              result += c
              escape = c === '\\' && !escape
            }
            return result
          })
          .join(' | ') +
        ' |',
    )
    .join('\n')
}

type MenuItem = { label: string; run: () => void; disabled?: boolean }
type RenderBlock = (el: HTMLElement, source: string, path: string, view: EditorView) => void
const alignments = [
  ['---', '默认对齐'],
  [':---', '左对齐'],
  [':---:', '居中对齐'],
  ['---:', '右对齐'],
]
const mounted = new WeakMap<Element, InlineTable>()

// Widget descriptions are immutable. Keep the input, selection and IME session on the mounted DOM.
export class TableWidget extends WidgetType {
  constructor(
    readonly source: string,
    readonly path: string,
    readonly render: RenderBlock,
  ) {
    super()
  }
  eq(other: TableWidget) {
    return this.source === other.source && this.path === other.path
  }
  toDOM(view: EditorView) {
    const root = view.dom.ownerDocument.createElement('span')
    root.className = 'preview table'
    root.title = t('单击编辑单元格，Alt + 单击编辑源码')
    mounted.set(root, new InlineTable(view, root, this.source, this.path, this.render))
    return root
  }
  updateDOM(root: HTMLElement) {
    const table = mounted.get(root)
    // Only reuse a live input for the exact text it wrote. External edits get a fresh widget.
    if (!table || table.source !== this.source || (!table.input && this.path !== table.path)) return false
    table.setPath(this.path)
    return true
  }
  destroy(root: HTMLElement) {
    mounted.get(root)?.destroy()
    mounted.delete(root)
  }
}

function cellAt(target: Element) {
  const cell = target.closest<HTMLTableCellElement>('th,td')
  if (!cell?.parentElement) return
  return { row: (cell.parentElement as HTMLTableRowElement).rowIndex, col: cell.cellIndex }
}

function atPosition(view: EditorView, from: number) {
  for (const root of view.contentDOM.querySelectorAll('.preview.table')) {
    if (view.posAtDOM(root) === from) return mounted.get(root)
  }
}

// The delimiter is a Markdown line, never a navigable row.
const lineIndex = (row: number) => (row === 0 ? 0 : row + 1)
const prefix = (line: string) => line.match(/^[ \t>]*/)![0]
const rowCells = (line: string) => splitRow(line.slice(prefix(line).length))

class InlineTable {
  input?: HTMLInputElement
  private controls?: HTMLElement
  private changed = false
  private sync?: () => void
  constructor(
    readonly view: EditorView,
    readonly root: HTMLElement,
    public source: string,
    public path: string,
    private render: RenderBlock,
  ) {
    this.paint()
    root.onmousedown = (e) => {
      const target = e.target as Element
      if (e.button === 2) {
        // Keep the input and the original contextmenu target alive until the menu opens.
        if (this.input) e.preventDefault()
        return
      }
      if (e.button !== 0 || this.controls?.contains(target)) return
      if (!e.altKey && target === this.input) return
      const cell = cellAt(target)
      if (!cell && !e.altKey) return
      e.preventDefault()
      if (e.altKey) this.showSource()
      else if (cell) this.edit(cell.row, cell.col)
    }
    root.addEventListener('focusout', () => {
      // Focus can move to the alignment select or a different cell in this same event.
      queueMicrotask(() => {
        if (this.input && !root.contains(view.root.activeElement)) this.finish()
      })
    })
  }
  setPath(path: string) {
    if (this.path !== path) this.changed = true
    this.path = path
  }
  private paint() {
    // In block quotes the first quote mark is outside the Table syntax node.
    this.render(this.root, this.source.replace(/\n[ \t>]+/g, '\n'), this.path, this.view)
    this.changed = false
  }
  private outside = (e: MouseEvent) => {
    if (!this.root.contains(e.target as Node)) this.finish()
  }
  destroy() {
    // Never dispatch from WidgetType.destroy (CM may be midway through an update).
    this.root.ownerDocument.removeEventListener('mousedown', this.outside, true)
    this.input = undefined
    this.sync = undefined
    this.root.onmousedown = null
  }
  private finish() {
    this.sync?.()
    const input = this.input
    if (!input) return
    this.root.ownerDocument.removeEventListener('mousedown', this.outside, true)
    this.input = undefined
    this.sync = undefined
    input.parentElement?.classList.remove('table-cell-active')
    input.remove()
    this.controls?.remove()
    this.controls = undefined
    if (this.changed) this.paint()
    this.view.requestMeasure()
  }
  private showSource() {
    this.finish()
    const anchor = this.view.posAtDOM(this.root) + 1
    this.view.focus()
    this.view.dispatch({ selection: { anchor }, scrollIntoView: true })
  }
  private write(next: string, userEvent = 'input.table') {
    if (next === this.source || this.view.state.readOnly || mounted.get(this.root) !== this) return
    const from = this.view.posAtDOM(this.root)
    const previous = this.source
    if (this.view.state.sliceDoc(from, from + previous.length) !== previous) return
    // Keep unrelated Markdown lines and CM positions intact, including indentation and escaped pipes.
    let start = 0,
      end = 0
    while (start < previous.length && previous[start] === next[start]) start++
    const limit = Math.min(previous.length, next.length) - start
    while (end < limit && previous[previous.length - end - 1] === next[next.length - end - 1]) end++
    this.source = next
    this.changed = true
    this.view.dispatch({
      changes: {
        from: from + start,
        to: from + previous.length - end,
        insert: next.slice(start, next.length - end),
      },
      userEvent,
    })
  }
  edit(row: number, col: number) {
    this.finish()
    const grid = this.root.querySelector('table')
    if (!grid || mounted.get(this.root) !== this || this.view.state.readOnly) return
    row = Math.min(row, grid.rows.length - 1)
    col = Math.min(col, grid.rows[0].cells.length - 1)
    const cell = grid.rows[row]?.cells[col]
    if (!cell) return
    const from = this.view.posAtDOM(this.root)
    const selection = this.view.state.selection.main
    if (!selection.empty || selection.head !== from) {
      this.view.dispatch({ selection: { anchor: from } })
      // Line decorations can cause CM to remount the widget when moving the caret.
      if (mounted.get(this.root) !== this) {
        atPosition(this.view, from)?.edit(row, col)
        return
      }
    }
    const lines = this.source.split('\n'),
      index = lineIndex(row)
    const cells = rowCells(lines[index]),
      indent = prefix(lines[index])
    while (cells.length <= col) cells.push('')
    const input = (this.input = this.root.ownerDocument.createElement('input'))
    input.className = 'table-cell-input'
    input.ariaLabel = t('{0}，第 {1} 列', row ? t('第 {0} 行', row) : t('表头'), col + 1)
    input.spellcheck = false
    input.value = cells[col].replace(/\\\|/g, '|')
    let last = input.value,
      composing = false,
      firstEdit = true
    // Ctrl+S is handled by the app during window capture. Publish edits immediately, even before blur.
    const sync = (this.sync = () => {
      if (this.input !== input || last === input.value) return
      last = cells[col] = input.value
      lines[index] = indent + joinRows([cells])
      // Start a history entry per cell. Keep a single IME composition together across pauses.
      const event = firstEdit ? 'input.table' : composing ? 'input.type.compose' : 'input.type.table'
      firstEdit = false
      this.write(lines.join('\n'), event)
    })
    input.oninput = sync
    input.addEventListener('compositionstart', () => {
      composing = true
    })
    input.addEventListener('compositionend', () => {
      sync()
      composing = false
    })
    input.onkeydown = (e) => {
      if (composing || e.isComposing || e.keyCode === 229 || this.input !== input) return
      const mod = e.ctrlKey || e.metaKey,
        key = e.key.toLowerCase()
      if (mod && (key === 'z' || key === 'y')) {
        e.preventDefault()
        sync()
        const pos = this.view.posAtDOM(this.root)
        if ((key === 'y' || e.shiftKey ? redo : undo)(this.view)) {
          const table = atPosition(this.view, pos)
          if (table) table.edit(row, col)
          else this.view.focus()
        }
      } else if (key === 'escape' || (key === 'enter' && mod)) {
        e.preventDefault()
        this.finish()
        this.view.focus()
      } else if (key === 'tab' || key === 'enter') {
        e.preventDefault()
        const step = e.shiftKey ? -1 : 1,
          width = grid.rows[0].cells.length
        const next = row * width + col + (key === 'tab' ? step : step * width)
        if (next < 0) return
        if (next >= grid.rows.length * width) this.insertRow(row + 1, next % width)
        else this.edit(Math.floor(next / width), next % width)
      }
    }
    cell.classList.add('table-cell-active')
    cell.append(input)
    this.controls = this.toolbar(row, col, rowCells(lines[1])[col])
    this.root.append(this.controls)
    this.root.ownerDocument.addEventListener('mousedown', this.outside, true)
    input.focus({ preventScroll: true })
    input.select()
    cell.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    this.view.requestMeasure()
  }
  private modify(row: number, col: number, change: (lines: string[]) => void) {
    if (mounted.get(this.root) !== this || this.view.state.readOnly) return
    this.sync?.()
    const lines = this.source.split('\n')
    change(lines)
    this.write(lines.join('\n'))
    if (mounted.get(this.root) === this) {
      if (!this.input && this.changed) this.paint()
      this.edit(row, col)
    }
  }
  private insertRow(row: number, col: number) {
    this.modify(row, col, (lines) => {
      const empty = Array(rowCells(lines[0]).length).fill('')
      lines.splice(lineIndex(row), 0, prefix(lines[1]) + joinRows([empty]))
    })
  }
  private column(row: number, col: number, remove = false) {
    this.modify(row, remove ? Math.max(0, col - 1) : col, (lines) => {
      const width = rowCells(lines[0]).length
      if (remove && width === 1) return
      lines.forEach((line, i) => {
        const cells = rowCells(line)
        while (cells.length < width) cells.push('')
        if (remove) cells.splice(col, 1)
        else cells.splice(col, 0, i === 1 ? '---' : '')
        lines[i] = prefix(line) + joinRows([cells])
      })
    })
  }
  private align(row: number, col: number, value: string) {
    this.modify(row, col, (lines) => {
      const cells = rowCells(lines[1])
      cells[col] = value
      lines[1] = prefix(lines[1]) + joinRows([cells])
    })
  }
  actions(row: number, col: number): MenuItem[] {
    // The context menu snapshots view.state.doc after this call, before it moves focus.
    this.sync?.()
    return [
      { label: '在下方插入行', run: () => this.insertRow(row + 1, col) },
      { label: '在右侧插入列', run: () => this.column(row, col + 1) },
      {
        label: '删除行',
        disabled: !row,
        run: () => {
          if (row) this.modify(row - 1, col, (lines) => lines.splice(lineIndex(row), 1))
        },
      },
      {
        label: '删除列',
        disabled: rowCells(this.source.split('\n', 1)[0]).length === 1,
        run: () => this.column(row, col, true),
      },
      {
        label: '在上方插入行',
        disabled: !row,
        run: () => {
          if (row) this.insertRow(row, col)
        },
      },
      { label: '在左侧插入列', run: () => this.column(row, col) },
      ...alignments.map(([value, label]) => ({ label, run: () => this.align(row, col, value) })),
    ]
  }
  private toolbar(row: number, col: number, alignment = '---') {
    const doc = this.root.ownerDocument,
      bar = doc.createElement('span')
    bar.className = 'table-inline-tools'
    bar.role = 'group'
    bar.ariaLabel = t('编辑表格')
    const button = ({ label, run, disabled }: MenuItem, text = label) => {
      const btn = doc.createElement('button')
      btn.type = 'button'
      btn.textContent = translate(text)
      btn.title = translate(label)
      btn.disabled = !!disabled
      btn.onmousedown = (e) => e.preventDefault()
      btn.onclick = run
      bar.append(btn)
    }
    const [addRow, addCol, removeRow, removeCol] = this.actions(row, col)
    button(addRow, '插入行')
    button(addCol, '插入列')
    button(removeRow)
    button(removeCol)
    const select = doc.createElement('select')
    select.ariaLabel = t('当前列对齐方式')
    for (const [value, name] of alignments) {
      const option = doc.createElement('option')
      option.value = value
      option.textContent = translate(name)
      select.append(option)
    }
    select.value = alignment.replace(/-+/, '---')
    select.onchange = () => this.align(row, col, select.value)
    bar.append(select)
    button({
      label: '完成',
      run: () => {
        this.finish()
        this.view.focus()
      },
    })
    return bar
  }
}

// Keep clipboard commands tied to the original cell, including after the menu takes focus.
export function cellClipboard(view: EditorView, target: Element) {
  const root = target.closest('.preview.table')
  const table = root && mounted.get(root)
  const cell = cellAt(target)
  if (!table || !cell || table.view !== view) return
  const { row, col } = cell
  const original = table.source
  const value = (rowCells(original.split('\n')[lineIndex(row)])[col] ?? '').replace(/\\\|/g, '|')
  return {
    value,
    put: (text: string) => {
      if (original !== table.source || !table.root.isConnected || view.state.readOnly) return
      table.edit(row, col)
      if (!table.input) return
      table.input.value = text.replace(/[\r\n\t]+/g, ' ')
      table.input.dispatchEvent(new Event('input', { bubbles: true }))
    },
  }
}
export function tableMenu(view: EditorView, target: Element): MenuItem[] {
  const root = target.closest('.preview.table')
  const table = root && mounted.get(root)
  if (!table || table.view !== view || view.state.readOnly) return []
  const cell = cellAt(target)
  return cell ? table.actions(cell.row, cell.col) : []
}

export function insertTable(view: EditorView) {
  if (view.state.readOnly) return
  const { doc, selection } = view.state,
    { from, to } = selection.main
  const before = doc.sliceString(Math.max(0, from - 2), from),
    after = doc.sliceString(to, to + 2)
  const start = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const end = after.startsWith('\n\n') ? '' : !after || after.startsWith('\n') ? '\n' : '\n\n'
  const source = joinRows([
    [t('列一'), t('列二'), t('列三')],
    ['---', '---', '---'],
    ['', '', ''],
    ['', '', ''],
  ])
  const pos = from + start.length,
    raw = view.dom.classList.contains('source')
  view.dispatch({
    changes: { from, to, insert: start + source + end },
    selection: raw ? { anchor: pos + 2, head: pos + 4 } : { anchor: pos },
    scrollIntoView: true,
    userEvent: 'input.table',
  })
  if (!raw) {
    forceParsing(view, pos + source.length)
    const table = atPosition(view, pos)
    if (table) return table.edit(0, 0)
  }
  view.focus()
}
