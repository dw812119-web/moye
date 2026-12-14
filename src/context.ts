import { t, translate } from './i18n'
import { syntaxTree } from '@codemirror/language'
import { redoDepth, undoDepth } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { button, element, closeMenu, labels, icons, shortcut, notify, type IconId } from './ui'
import { showColors } from './colors'
import { tableMenu, cellClipboard } from './table'
import { mod } from './examples'
import { baseName } from './text'
import { visit } from './platform'
import './context.css'

type Item = { label: string; run: () => unknown; disabled?: boolean; icon?: IconId; key?: string }
type Point = { x: number; y: number }
const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    throw Error(t('无法访问剪贴板，请使用 {0}+C', mod))
  }
}
async function readClipboard() {
  try {
    return await navigator.clipboard.readText()
  } catch {
    throw Error(t('无法读取剪贴板，请使用 {0}+V', mod))
  }
}

// Map a replaced widget back to the original Markdown, even if its inner content
// (a code token, KaTeX glyph or image) has no independent editor position.
function locate(view: EditorView, target: Element, point: Point) {
  const widget = target.closest('.preview,.taskbox')
  if (widget) return view.posAtDOM(widget)
  if (point.x || point.y) {
    const pos = view.posAtCoords(point)
    if (pos != null) return pos
  }
  const line = target.closest('.cm-line')
  return line ? view.posAtDOM(line) : view.state.selection.main.head
}

export function contextItems(
  view: EditorView,
  pos: number,
  point: Point,
  run: (id: string) => void,
  paste: (f: File) => Promise<void>,
) {
  const state = view.state,
    { doc } = state,
    sel = state.selection.main
  const selected = !sel.empty && pos >= sel.from && pos <= sel.to
  const from = selected ? sel.from : pos,
    to = selected ? sel.to : pos
  const line = doc.lineAt(pos),
    raw = line.text
  const slice = (start: number, end: number) => doc.sliceString(start, end)
  const text = slice(from, to)
  const tree = syntaxTree(state)
  const find = (pattern: RegExp) => {
    for (const side of [1, -1] as const) {
      for (
        let n: ReturnType<typeof tree.resolveInner> | null = tree.resolveInner(pos, side);
        n;
        n = n.parent
      ) {
        if (pattern.test(n.name)) return n
      }
    }
    return null
  }
  function select(a = from, b = to) {
    view.dispatch({ selection: { anchor: a, head: b }, scrollIntoView: true })
    view.focus()
  }
  function replace(a: number, b: number, insert: string) {
    if (view.state.doc !== doc || !view.dom.isConnected) return
    view.dispatch({
      changes: { from: a, to: b, insert },
      selection: { anchor: a + insert.replace(/\r\n?/g, '\n').length },
      userEvent: 'input.context',
      scrollIntoView: true,
    })
    view.focus()
  }
  const command = (id: string, disabled = false): Item => ({
    label: labels[id],
    icon: id in icons ? (id as IconId) : undefined,
    key: shortcut(id),
    disabled,
    run: () => {
      if (!['undo', 'redo', 'all', 'background', 'source'].includes(id)) select()
      if (id === 'colors') showColors(view, point)
      else run(id)
    },
  })
  const item = (label: string, run: Item['run'], icon?: IconId, key?: string): Item => ({
    label,
    run,
    icon,
    key,
  })
  const groups: Item[][] = []
  let title = '正文'
  const node = find(/^(Image|Link|FencedCode|CodeBlock|InlineCode|HorizontalRule|Table)$/)
  const heading = find(/^(ATX|Setext)Heading[1-6]$/)
  const task = /^(\s*(?:[-+*]|\d+\.)\s+\[)([ xX])\]\s+/.exec(raw)
  const formula = Array.from(raw.matchAll(/\$\$[^$]+\$\$|\$[^$]+\$/g)).find(
    (m) => line.from + m.index! <= pos && pos <= line.from + m.index! + m[0].length,
  )
  if (node) {
    const { from: a, to: b, name } = node,
      source = slice(a, b)
    const remove = (what: string) => item('删除' + what, () => replace(a, b, ''), 'remove')
    const sourceItem = item(
      '编辑 Markdown 源码',
      () => select(Math.min(a + 1, b), Math.min(a + 1, b)),
      'source',
    )
    if (name === 'Image' || name === 'Link') {
      const isImage = name === 'Image',
        url = node.getChild('URL')
      title = isImage ? '图片' : '链接'
      const items: Item[] = []
      if (url) {
        const address = slice(url.from, url.to)
        if (!isImage && /^(https?:\/\/|mailto:)/i.test(address))
          items.push(item('打开链接', () => visit(address), 'link'))
        items.push(
          item(isImage ? '复制图片地址' : '复制链接地址', () => copy(address), 'copy'),
          item('编辑地址', () => select(url.from, url.to), 'compose'),
        )
      }
      const end = node.getChildren('LinkMark')[1]
      if (end && !isImage) items.push(item('取消链接', () => replace(a, b, slice(a + 1, end.from)), 'unlink'))
      if (isImage)
        items.push(
          item(
            '更换图片…',
            () => {
              select(a, b)
              run('image')
            },
            'image',
          ),
          remove('图片'),
        )
      if (!url) items.unshift(sourceItem)
      groups.push(items)
    } else if (name === 'HorizontalRule') {
      title = '分隔线'
      groups.push([remove(title)])
    } else if (name === 'Table') {
      title = '表格'
      groups.push([item('复制表格源码', () => copy(source), 'copy'), sourceItem, remove('表格')])
    } else {
      title = name === 'InlineCode' ? '行内代码' : '代码块'
      const code = node.getChild('CodeText')
      const body = code ? slice(code.from, code.to) : name === 'FencedCode' ? '' : source
      groups.push([
        item('复制代码', () => copy(body), 'copy'),
        item(
          '编辑代码',
          () => {
            const p = code?.from ?? a + 1
            select(p, p)
          },
          'compose',
        ),
        item('转为正文', () => replace(a, b, body), 'normal'),
        remove(title),
      ])
    }
  } else if (formula) {
    const a = line.from + formula.index!,
      b = a + formula[0].length
    title = '数学公式'
    groups.push([
      item('编辑公式', () => select(a + 1, a + 1), 'math'),
      item('复制公式源码', () => copy(formula[0]), 'copy'),
      item('删除公式', () => replace(a, b, ''), 'remove'),
    ])
  } else if (heading) {
    title = '标题'
    const level = Number(heading.name.slice(-1))
    const base = slice(heading.from, heading.to)
      .split('\n')[0]
      .replace(/^\s*#+\s*|\s+#+\s*$/g, '')
    const change = (n: number) => replace(heading.from, heading.to, n ? '#'.repeat(n) + ' ' + base : base)
    groups.push([
      { ...item('提升一级', () => change(level - 1), 'up'), disabled: level === 1 },
      { ...item('降低一级', () => change(level + 1), 'down'), disabled: level === 6 },
      item('转为正文', () => change(0), 'normal'),
      item('复制标题', () => copy(base), 'copy'),
    ])
  } else if (task) {
    title = '任务'
    const a = line.from + task[1].length,
      done = task[2] !== ' '
    groups.push([
      item(done ? '标为未完成' : '标为已完成', () => replace(a, a + 1, done ? ' ' : 'x'), 'task'),
      item('新增下一项', () => replace(line.to, line.to, '\n' + task[1] + ' ] '), 'larger'),
      command('normal'),
    ])
  } else if (/^\s*>/.test(raw)) {
    title = '引用'
    groups.push([
      item('取消引用', () => replace(line.from, line.to, raw.replace(/^(\s*)> ?/, '$1')), 'quote'),
      item('复制引用内容', () => copy(raw.replace(/^\s*> ?/, '')), 'copy'),
    ])
  } else if (/^\s*(?:[-+*]|\d+\.)\s+/.test(raw)) {
    title = '列表'
    groups.push([command('task'), command(/^\s*\d/.test(raw) ? 'bullet' : 'ordered'), command('normal')])
  } else if (selected) title = '选中文字'
  if (selected)
    groups.push([command('colors'), command('mark'), command('bold'), command('italic'), command('link')])
  const clip: Item[] = []
  if (selected)
    clip.push(
      item(
        '剪切',
        async () => {
          await copy(text)
          replace(from, to, '')
        },
        'cut',
        mod + '+X',
      ),
      item('复制', () => copy(text), 'copy', mod + '+C'),
    )
  clip.push(
    item(
      '粘贴',
      async () => {
        if (navigator.clipboard?.read) {
          try {
            const entries = await navigator.clipboard.read()
            const entry = entries.find((e) => e.types.some((t) => t.startsWith('image/')))
            const mime = entry?.types.find((t) => t.startsWith('image/'))
            if (entry && mime) {
              const blob = await entry.getType(mime)
              if (view.state.doc !== doc || !view.dom.isConnected) return
              select()
              return paste(new File([blob], 'image', { type: mime }))
            }
          } catch {
            /* Some WebViews support only plain text. */
          }
        }
        const value = await readClipboard()
        if (value) replace(from, to, value)
      },
      'paste',
      mod + '+V',
    ),
    command('all'),
  )
  if (!groups.length) {
    groups.push(
      [command('undo', !undoDepth(state)), command('redo', !redoDepth(state))],
      clip,
      [command('colors'), command('task'), command('table'), command('image'), command('fence')],
      [command('background')],
    )
  } else groups.push(clip)
  return { title, groups }
}

function cellCommands(view: EditorView, target: Element, table: Item[]) {
  const cell = cellClipboard(view, target)
  const groups: Item[][] = []
  const icons: Record<string, IconId> = {
    默认对齐: 'alignDefault',
    左对齐: 'alignLeft',
    居中对齐: 'alignCenter',
    右对齐: 'alignRight',
  }
  groups.push(
    table
      .filter((row) => row.label.includes('插入'))
      .map((row) => ({ ...row, icon: row.label.endsWith('行') ? 'addRow' : 'addCol' })),
  )
  if (cell)
    groups.push([
      { label: '复制单元格', icon: 'copy', run: () => copy(cell.value) },
      {
        label: '粘贴到单元格',
        icon: 'paste',
        run: async () => {
          const value = await readClipboard()
          if (value) cell.put(value)
        },
      },
    ])
  groups.push(
    table.filter((row) => row.label.endsWith('对齐')).map((row) => ({ ...row, icon: icons[row.label] })),
  )
  groups.push(table.filter((row) => row.label.startsWith('删除')).map((row) => ({ ...row, icon: 'remove' })))
  return { title: '表格', groups }
}
export function attachContext(
  editor: HTMLElement,
  current: () => EditorView,
  run: (id: string) => void,
  paste: (f: File) => Promise<void>,
) {
  const pop = element('div', 'editor-context')
  pop.setAttribute('role', 'menu')
  pop.hidden = true
  document.body.append(pop)
  function close() {
    pop.hidden = true
    pop.replaceChildren()
  }
  const outside = (event: Event) => {
    if (!pop.contains(event.target as Node)) close()
  }
  document.addEventListener('pointerdown', outside, true)
  // 文件行和正文自行处理右键，文字输入框保留系统剪贴板操作。
  document.addEventListener('contextmenu', (e) => {
    const target = e.target
    if (target instanceof HTMLTextAreaElement) return
    if (
      target instanceof HTMLInputElement &&
      ['text', 'search', 'url', 'email', 'tel', 'password'].includes(target.type)
    )
      return
    e.preventDefault()
  })
  window.addEventListener('resize', close)
  window.addEventListener('blur', close)
  editor.addEventListener('scroll', close, true)
  window.addEventListener(
    'keydown',
    (e) => {
      if (pop.hidden) return
      const choices = Array.from(pop.querySelectorAll<HTMLButtonElement>('button:enabled'))
      const i = choices.findIndex((b) => b.classList.contains('hot'))
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const next =
          i < 0
            ? e.key === 'ArrowDown'
              ? 0
              : choices.length - 1
            : (i + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
        choices.forEach((b, j) => b.classList.toggle('hot', next === j))
        choices[next]?.scrollIntoView?.({ block: 'nearest' })
        e.preventDefault()
        e.stopImmediatePropagation()
      } else if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (e.key === 'Escape') close()
        else if (i >= 0 && !e.repeat) choices[i].click()
      } else close()
    },
    true,
  )
  editor.addEventListener(
    'mousedown',
    (e) => {
      if (e.button === 2 && !(e.target as Element).closest('input,textarea')) e.preventDefault()
    },
    true,
  )
  editor.addEventListener(
    'contextmenu',
    (e) => {
      const target = e.target as Element,
        view = current()
      if (!view || !target.closest('.cm-content')) return
      if (target === view.contentDOM && (e.clientX || e.clientY)) return
      e.preventDefault()
      e.stopPropagation()
      const point = { x: e.clientX, y: e.clientY }
      const table = tableMenu(view, target)
      const context = table.length
        ? cellCommands(view, target, table)
        : contextItems(view, locate(view, target, point), point, run, paste)
      const initial = view.state.doc
      if (!point.x && !point.y) {
        const rect = view.coordsAtPos(view.state.selection.main.head)
        if (rect) {
          point.x = rect.left
          point.y = rect.bottom
        }
      }
      show(
        { ...context, title: translate(context.title) },
        point,
        () => view === current() && view.state.doc === initial,
      )
    },
    true,
  )

  function show(context: { title: string; groups: Item[][] }, point: Point, valid: () => boolean) {
    closeMenu()
    close()
    pop.setAttribute('aria-label', context.title)
    pop.append(element('div', 'context-kind', context.title))
    for (const [index, group] of context.groups.entries()) {
      if (index) pop.append(element('hr'))
      for (const row of group) {
        const b = button(
          translate(row.label),
          () => {
            close()
            if (!valid()) return
            try {
              Promise.resolve(row.run()).catch(notify)
            } catch (err) {
              notify(err)
            }
          },
          row.icon,
        )
        b.setAttribute('role', 'menuitem')
        if (row.key) b.append(element('kbd', '', row.key))
        b.disabled = !!row.disabled
        if (row.icon === 'remove' || row.label.startsWith('删除')) b.classList.add('danger')
        pop.append(b)
      }
    }
    pop.hidden = false
    pop.scrollTop = 0
    pop.style.left = Math.max(8, Math.min(point.x, innerWidth - pop.offsetWidth - 8)) + 'px'
    pop.style.top = Math.max(8, Math.min(point.y, innerHeight - pop.offsetHeight - 8)) + 'px'
  }
  function fileMenu(
    e: MouseEvent,
    path: string,
    open: () => unknown,
    remove: () => unknown,
    trashLabel: string,
  ) {
    e.preventDefault()
    e.stopPropagation()
    const row = e.currentTarget as HTMLElement
    const point = { x: e.clientX, y: e.clientY }
    if (!point.x && !point.y) {
      const rect = row.getBoundingClientRect()
      point.x = rect.left
      point.y = rect.bottom
    }
    show(
      {
        title: baseName(path),
        groups: [
          [
            { label: '打开文件', icon: 'file', run: open },
            {
              label: '复制完整路径',
              icon: 'copy',
              run: async () => {
                await copy(path)
                notify(t('已复制文件路径'))
              },
            },
          ],
          [{ label: trashLabel, icon: 'remove', run: remove }],
        ],
      },
      point,
      () => row.isConnected,
    )
  }
  return { fileMenu, close }
}
