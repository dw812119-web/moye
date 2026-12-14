import { t, locale, useLanguage, languages, errorText, type Language } from './i18n'
import { initBackground, openBackground } from './background'
import { showColors } from './colors'
import { attachContext } from './context'
import { attachTitlebar, setWindowTitle } from './titlebar'
import { searchFolder } from './searchFolder'
import './style.css'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { listen } from '@tauri-apps/api/event'
import { EditorView } from '@codemirror/view'
import { examples, mac, updateExamples } from './examples'
import { updateEditorLanguage, makeEditor, format, insert, switchMode, updateTools } from './editor'
import { baseName, count, imageLink, outline, type Heading } from './text.ts'
import { article, htmlFile } from './render'
import { desktop, emptyDoc, download, asDataUrl, type Doc, type Entry } from './platform'
import {
  $,
  updateLabels,
  showDialog,
  element,
  button,
  menuButton,
  notify,
  ask,
  closeMenu,
  keys,
  labels,
  shortcut,
  svg,
  colorModes,
  type IconId,
} from './ui'

const win = desktop ? getCurrentWindow() : null
let sampleNames = Object.keys(examples)
const pref = {
  language: 'system',
  theme: 'light',
  side: true,
  tab: 'outline',
  width: 246,
  font: 16,
  toolbar: true,
  autosave: false,
  serif: false,
  wide: false,
  ...JSON.parse(localStorage.getItem('prefs') || '{}'),
}
const flags: Record<string, boolean> = { focus: false, typewriter: false, source: false }
let view: EditorView,
  doc = emptyDoc(),
  name = sampleNames[0],
  folder = '',
  recent: string[] = [],
  heads: Heading[] = [],
  words = 0
let sampleIndex = -1,
  restored = false,
  dirty = false,
  trashing = '',
  saving: { write: Promise<boolean>; as: boolean } | null = null,
  confirmingLeave = false,
  downloaded = false,
  autoTimer = 0,
  statsTimer = 0,
  loadId = 0
if (!colorModes.includes(pref.theme)) pref.theme = 'light'
if (!languages.includes(pref.language)) pref.language = 'system'
function refreshLanguage() {
  useLanguage(pref.language)
  updateLabels()
  updateExamples()
  sampleNames = Object.keys(examples)
}
refreshLanguage()
const text = () => view.state.doc.toString()
const theme = () =>
  pref.theme === 'system'
    ? matchMedia('(prefers-color-scheme:dark)').matches
      ? 'night'
      : 'light'
    : pref.theme
const active = (id: string) =>
  id === 'sidebar'
    ? pref.side
    : colorModes.includes(id)
      ? pref.theme === id
      : !!(flags[id] || pref[id] === true)
const remember = () => localStorage.setItem('prefs', JSON.stringify(pref))
const action = (id: string) => {
  run(id).catch(notify)
}
function command(id: string, caption = '', icon: IconId = id as IconId) {
  const b = button(caption, () => action(id), icon, [labels[id], shortcut(id)].filter(Boolean).join('  '))
  b.dataset.command = id
  return b
}
function setupDivider() {
  const divider = $('resizer')
  const root = document.body
  function resize(width: number, visible: boolean) {
    const opened = !pref.side && visible
    pref.side = visible
    pref.width = Math.min(380, Math.max(170, Math.round(width)))
    if (opened) sidebar()
    root.style.setProperty('--side', pref.width + 'px')
    root.classList.toggle('hide-side', !visible)
    view?.requestMeasure()
  }
  divider.ondblclick = () => action('sidebar')
  divider.onkeydown = (e) => {
    if (e.key === 'Enter') action('sidebar')
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const step = e.key === 'ArrowRight' ? 16 : -16
      if (pref.side && pref.width + step >= 170) resize(pref.width + step, true)
      else resize(pref.width, step > 0)
      apply()
    } else return
    e.preventDefault()
  }
  divider.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    const startWidth = pref.width,
      startSide = pref.side
    const left = startSide ? document.querySelector('aside')!.getBoundingClientRect().width : 0
    divider.setPointerCapture(e.pointerId)
    root.classList.add('resizing')
    divider.onpointermove = (ev) => {
      if (ev.pointerId !== e.pointerId || Math.abs(ev.clientX - e.clientX) < 2) return
      const width = Math.min(left + ev.clientX - e.clientX, window.innerWidth * 0.32)
      if (width < (pref.side ? 120 : 146)) resize(startWidth, false)
      else resize(width, true)
    }
    divider.onpointercancel = () => resize(startWidth, startSide)
    divider.onlostpointercapture = () => {
      divider.onpointermove = divider.onpointercancel = divider.onlostpointercapture = null
      root.classList.remove('resizing')
      apply()
    }
  }
}
const context = attachContext($('editor'), () => view, action, paste)
function renderChrome() {
  for (const id of ['menus', 'side-switch', 'top-actions', 'toolbar']) $(id).replaceChildren()
  $('side-heading').replaceChildren($('tabs'))
  $('sidebottom').replaceChildren($('side-switch'))
  $('tabs').setAttribute('aria-label', t('侧栏视图'))
  $('window-controls').setAttribute('aria-label', t('窗口控制'))
  $('menus').setAttribute('aria-label', t('主菜单'))
  $('leave-focus').replaceChildren(t('退出专注'), element('kbd', '', 'Esc'))
  $('leave-focus').title = t('退出专注模式 (Esc)')
  $('resizer').title = t('向左拖动收起，双击切换侧栏')
  $('resizer').setAttribute('aria-label', t('拖动调整侧栏，向左拖到底收起'))
  const mode = $('window-maximize').dataset.mode
  for (const [id, label] of [
    ['minimize', t('最小化')],
    ['maximize', mode === 'fullscreen' ? t('退出全屏') : mode === 'maximized' ? t('还原') : t('最大化')],
    ['close', t('关闭')],
  ]) {
    const b = $('window-' + id)
    b.setAttribute('aria-label', label)
    b.title = label
  }
  $('menus').append(menuButton('', 'main', action, active, 'menu'))
  $('side-switch').append(command('sidebar'))
  const exportBtn = menuButton(t('导出'), 'share', action, active, 'share')
  exportBtn.append(svg('down', 13))
  $('top-actions').append(
    command('find'),
    menuButton('', 'theme', action, active, 'light'),
    command('focus'),
    exportBtn,
  )
  $('files').replaceChildren(svg('notebook'), element('span', '', locale === 'en' ? 'Files' : t('文件')))
  $('outline').replaceChildren(svg('tree'), element('span', '', t('大纲')))
  for (const id of ['files', 'outline']) {
    const tab = $(id)
    tab.title = tab.textContent || ''
    tab.setAttribute('aria-label', tab.title)
    tab.onclick = () => action(id)
  }
  $('side-heading').append(command('new', '', 'compose'))
  $('sidebottom').prepend(command('folder', t('打开文件夹')), element('div', 'grow'))
  $('sidebottom').append(menuButton('', 'settings', action, active, 'preferences'))
  const toolbar = $('toolbar')
  const titles = menuButton(t('正文'), 'titles', action, active)
  titles.append(svg('down', 13))
  for (const row of [
    'undo redo',
    'titles',
    'bold italic strike mark colors code',
    'bullet ordered task quote',
    'link image table fence',
  ]) {
    const group = element('div', 'tool-group')
    for (const id of row.split(' ')) group.append(id === 'titles' ? titles : command(id))
    toolbar.append(group)
  }
  toolbar.append(menuButton('', 'more', action, active, 'more'))
}
function languageDialog() {
  const dialog = element('dialog', 'language-dialog')
  const choices: Record<Language, string> = {
    system: t('跟随系统'),
    zh: '简体中文',
    ja: '日本語',
    en: 'English',
  }
  dialog.append(element('h3', '', t('语言')))
  for (const key of languages) {
    const b = button(choices[key], () => {
      dialog.close()
      changeLanguage(key)
    })
    b.lang = key === 'system' ? document.documentElement.lang : key
    b.dataset.language = key
    b.setAttribute('aria-pressed', String(key === pref.language))
    if (key === pref.language) b.append(svg('check'))
    dialog.append(b)
  }
  dialog.append(button(t('取消'), () => dialog.close()))
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  showDialog(dialog)
}
function changeLanguage(language: Language) {
  const previous = locale
  const sample = !dirty && !saving ? sampleIndex : -1
  const untitled = !doc.path && name === t('未命名.md')
  pref.language = language
  refreshLanguage()
  remember()
  if (previous === locale) return
  closeMenu()
  context.close()
  renderChrome()
  listing = undefined
  if (sample >= 0) {
    openSample(sample)
    return
  }
  if (untitled) name = t('未命名.md')
  updateEditorLanguage(view, flags.source, doc.path)
  titleBar()
  stats(false)
  sidebar()
  apply()
}
function setup() {
  initBackground()
  $('sidebar').addEventListener('scroll', context.close)
  $('leave-focus').onclick = () => action('focus')
  $('window-title').prepend(svg('file', 16))
  renderChrome()
  window.addEventListener('languagechange', () => {
    if (pref.language === 'system') changeLanguage('system')
  })
  setupDivider()
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', apply)
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        closeMenu()
        if (flags.focus) {
          e.preventDefault()
          e.stopPropagation()
          if (!e.repeat) action('focus')
        }
        return
      }
      const mod = mac ? e.metaKey : e.ctrlKey
      if (e.altKey || (!mod && !/^F(8|9|11)$/.test(e.key))) return
      let key = (e.shiftKey ? 'Shift+' : '') + e.key.toUpperCase()
      if (e.key === '+') key = '='
      const id =
        Object.keys(keys).find((id) => keys[id] === key) || (key === 'Y' ? 'redo' : key === 'H' ? 'find' : '')
      if (
        !id ||
        (e.target instanceof Element &&
          e.target.closest('input,textarea') &&
          !['save', 'saveas', 'find', 'new', 'open'].includes(id))
      )
        return
      if (e.repeat && ['save', 'saveas', 'focus'].includes(id)) {
        e.preventDefault()
        return
      }
      if (['undo', 'redo', 'all'].includes(id) && view.hasFocus) return
      e.preventDefault()
      e.stopPropagation()
      closeMenu()
      action(id)
    },
    true,
  )
}
function apply() {
  const root = document.body
  const switching = root.hasAttribute('data-theme') && root.classList.contains('hide-side') === pref.side
  if (switching) root.classList.add('switching-side')
  root.dataset.theme = theme()
  root.style.setProperty('--size', pref.font + 'px')
  root.style.setProperty('--side', pref.width + 'px')
  root.classList.toggle('hide-side', !pref.side)
  root.classList.toggle('hide-tools', !pref.toolbar)
  for (const mode of ['wide', 'serif', 'focus', 'typewriter']) root.classList.toggle(mode, active(mode))
  for (const b of document.querySelectorAll<HTMLElement>('[data-command]:not(#toolbar button)'))
    b.classList.toggle('checked', active(b.dataset.command!))
  const themeBtn = document.querySelector('[data-menu="theme"]')!
  themeBtn.replaceChildren(svg(theme() as IconId, 17))
  const sideButton = document.querySelector<HTMLButtonElement>('#side-switch button')!
  sideButton.replaceChildren(svg(pref.side ? 'collapse' : 'expand', 17))
  sideButton.classList.remove('checked')
  sideButton.setAttribute('aria-expanded', String(pref.side))
  sideButton.setAttribute('aria-controls', 'sidebar')
  sideButton.title = [pref.side ? t('收起侧边栏') : t('展开侧边栏'), shortcut('sidebar')].join('  ')
  sideButton.setAttribute('aria-label', sideButton.title)
  $('resizer').setAttribute(
    'aria-valuenow',
    String(pref.side ? Math.min(pref.width, Math.round(window.innerWidth * 0.32)) : 0),
  )
  $('resizer').setAttribute('aria-valuemax', '380')
  if (view) updateTools(view, $('toolbar'))
  view?.requestMeasure()
  if (switching) {
    // 只在主动收放时启用过渡，避免窗口缩放和拖动分隔线时跟手延迟。
    const rail = document.querySelector('aside')!
    const animations = rail.getAnimations?.() ?? []
    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (rail.getAnimations?.().length) return
      root.classList.remove('switching-side')
      view?.requestMeasure()
    })
  }
  remember()
}
// 只缓存位置。重新打开时仍从磁盘读取内容，版本改变后不恢复旧选区。
const positions = new Map<
  string,
  {
    stamp: string
    anchor: number
    head: number
    scroll: ReturnType<EditorView['scrollSnapshot']>
  }
>()
function openSample(index: number) {
  const file = sampleNames[index]
  setDoc({ ...emptyDoc(), content: examples[file] }, file, false, index)
}
function setDoc(next: Doc, title: string, restore = false, sample = -1) {
  sampleIndex = sample
  clearTimeout(autoTimer)
  clearTimeout(statsTimer)
  if (view) $('toast').hidden = true
  if (view && doc.path && doc.path !== trashing && !dirty) {
    const { anchor, head } = view.state.selection.main
    positions.set(doc.path, { stamp: doc.stamp, anchor, head, scroll: view.scrollSnapshot() })
  }
  view?.destroy()
  ++loadId
  downloaded = false
  doc = next
  name = title
  dirty = restore
  if (doc.content.length > 500000 && !flags.source) {
    flags.source = true
    notify(t('大文档已使用源码模式打开，可手动切回即时排版'))
  }
  view = makeEditor(doc.content, doc.path, flags.source, update, (f) => paste(f).catch(notify), notify)
  restored = restore
  view.scrollDOM.addEventListener('scroll', markHeading, { passive: true })
  if (doc.path) recent = [doc.path, ...recent.filter((p) => p !== doc.path)].slice(0, 12)
  for (const path of positions.keys()) if (!recent.includes(path)) positions.delete(path)
  if (!restore) localStorage.removeItem('draft')
  stats(false)
  sidebar()
  titleBar()
  apply()
  const position = positions.get(doc.path)
  if (!restore && position && position.stamp === doc.stamp) {
    const { anchor, head, scroll } = position
    view.dispatch({ selection: { anchor, head }, effects: scroll })
  }
  if (doc.path || !doc.content || restore) view.focus()
}
function titleBar() {
  setWindowTitle(name, doc.path, dirty)
  $('editor').classList.toggle('welcome', sampleIndex === 0)
  document.title = (dirty ? '● ' : '') + name + ' — ' + t('墨页')
  win?.setTitle(document.title).catch(notify)
}
function scheduleAutosave() {
  clearTimeout(autoTimer)
  if (!confirmingLeave && pref.autosave && dirty && doc.path)
    autoTimer = window.setTimeout(() => save(false, true).catch(notify), 1400)
}
function update(changed: boolean) {
  if (changed) {
    const was = dirty
    dirty = restored || text() !== doc.content
    if (was !== dirty) titleBar()
    clearTimeout(statsTimer)
    statsTimer = window.setTimeout(stats, 180)
    scheduleAutosave()
  }
  status()
  if (flags.typewriter && view.hasFocus)
    requestAnimationFrame(() =>
      view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'center' }) }),
    )
}
function stats(refreshOutline = true) {
  const raw = text()
  const nextHeads = outline(raw)
  const changed =
    heads.length !== nextHeads.length ||
    nextHeads.some((h, i) => h.text !== heads[i].text || h.level !== heads[i].level)
  heads = nextHeads
  words = count(raw)
  if (refreshOutline && pref.tab === 'outline' && pref.side) {
    if (changed) showOutline()
    else requestAnimationFrame(markHeading)
  }
  status()
  if (dirty) {
    try {
      localStorage.setItem('draft', JSON.stringify({ ...doc, content: raw, name }))
    } catch {
      notify(t('草稿超过本机缓存容量，请手动保存'))
    }
  } else localStorage.removeItem('draft')
}
function status() {
  const sel = view.state.selection.main,
    line = view.state.doc.lineAt(sel.head)
  updateTools(view, $('toolbar'))
  const title = document.querySelector<HTMLElement>('[data-menu="titles"] span')!
  const level = /^(#{1,6}) /.exec(line.text)?.[1].length
  title.textContent = level ? t('标题 {0}', level) : t('正文')
  const left = $('status-left'),
    right = $('status-right')
  const state = saving
    ? t('保存中…')
    : dirty
      ? t('未保存')
      : doc.path || downloaded
        ? t('已保存')
        : sampleIndex >= 0
          ? t('示例文档')
          : t('新文档')
  if (left.textContent !== state) {
    if (dirty && !saving) {
      const saveButton = command('save', state)
      saveButton.className = 'save-state'
      left.replaceChildren(saveButton)
    } else {
      const label = element('span', 'save-state', state)
      label.prepend(svg(saving ? 'time' : doc.path ? 'done' : 'welcome', 14))
      left.replaceChildren(label)
    }
  }
  left.title = doc.path || name
  const info = element(
    'span',
    'wordcount',
    sel.empty
      ? t('{0} 字', words.toLocaleString(locale))
      : t('已选 {0} 字', count(view.state.sliceDoc(sel.from, sel.to))),
  )
  info.title = t('{0} 个字符，{1} 行', view.state.doc.length, view.state.doc.lines)
  right.replaceChildren(
    info,
    element('span', 'position', t('行 {0}，列 {1}', line.number, sel.head - line.from + 1)),
    element('i', 'divider'),
    element('span', 'encoding', doc.bom ? 'UTF-8 BOM' : 'UTF-8'),
    element('span', 'eol', doc.crlf ? 'CRLF' : 'LF'),
    command('source', flags.source ? t('源码') : 'Markdown', 'code'),
  )
}
function markHeading() {
  if (pref.tab !== 'outline' || !pref.side || !heads.length) return
  const top = view.lineBlockAtHeight(view.scrollDOM.scrollTop + 60).from
  let idx = 0
  heads.forEach((h, i) => {
    if (h.from <= top) idx = i
  })
  const side = $('sidebar')
  const active = side.children[idx]
  if (!active || active.classList.contains('selected')) return
  side.querySelector('.selected')?.classList.remove('selected')
  active.classList.add('selected')
  active.scrollIntoView?.({ block: 'nearest' })
}
function showOutline() {
  const side = $('sidebar')
  side.replaceChildren()
  if (!heads.length) {
    side.append(element('p', 'empty', t('添加标题后，这里会显示文档大纲。')))
    return
  }
  const min = Math.min(...heads.map((h) => h.level))
  for (const [i, h] of heads.entries()) {
    const b = button(h.text, () => {
      const pos = Math.min(heads[i].from, view.state.doc.length)
      view.dispatch({
        selection: { anchor: pos },
        effects: EditorView.scrollIntoView(pos, { y: 'start', yMargin: 28 }),
      })
      view.focus()
    })
    b.className = 'heading-link'
    b.setAttribute('aria-label', h.text)
    b.style.setProperty('--depth', String(h.level - min))
    if (h.level === min) b.classList.add('top-level')
    side.append(b)
  }
  requestAnimationFrame(markHeading)
}
const trashName = () => (mac ? t('废纸篓') : t('回收站'))
async function trashFile(path: string) {
  if (trashing || document.querySelector('dialog[open]')) return
  if (saving) return notify(t('正在保存，请稍后再试'))
  if (path === doc.path && dirty) return notify(t('当前文档有未保存的修改，请先保存或另存为'))
  const choice = await ask(t('将“{0}”移到{1}？', baseName(path), trashName()), path, [
    t('取消'),
    t('移到{0}', trashName()),
  ])
  if (choice !== 1 || trashing || saving || (path === doc.path && dirty)) return
  trashing = path
  ++loadId
  try {
    await invoke('trash_doc', { path })
    positions.delete(path)
    listing = undefined
    recent = recent.filter((p) => p !== path)
    if (path === doc.path) {
      // 系统回收期间仍可能收到输入，保留这部分编辑为未命名草稿。
      const draft = dirty
      setDoc({ ...emptyDoc(), content: draft ? text() : '' }, t('未命名.md'), draft)
    } else sidebar()
    notify(t('已将“{0}”移到{1}', baseName(path), trashName()))
  } catch (error) {
    notify(t('无法移到{0}，{1}', trashName(), errorText(error)))
  } finally {
    trashing = ''
  }
}
function fileRow(path: string, level = 0) {
  const row = element('div', 'file-row')
  row.oncontextmenu = (e) =>
    context.fileMenu(
      e,
      path,
      () => load(path),
      () => trashFile(path),
      t('移到{0}', trashName()),
    )
  const open = button(baseName(path), () => load(path).catch(notify), 'file', path)
  row.style.setProperty('--depth', String(level))
  open.classList.toggle('selected', path === doc.path)
  const remove = button(
    '',
    () => trashFile(path).catch(notify),
    'remove',
    t('将“{0}”移到{1}', baseName(path), trashName()),
  )
  remove.className = 'trash-file'
  row.append(open, remove)
  return row
}
// 切换文档时复用文件树，刷新磁盘内容时仅重读已展开的目录。
const expanded = new Set<string>()
let listing: HTMLElement | undefined
let fileScroll = 0
async function tree(parent: HTMLElement, path: string, level = 0) {
  parent.replaceChildren(element('p', 'empty', t('正在读取…')))
  let entries: Entry[]
  try {
    entries = await invoke<Entry[]>('directory', { path })
  } catch (error) {
    if (!listing?.contains(parent)) return
    parent.replaceChildren(
      element('p', 'empty', t('无法读取此文件夹')),
      button(t('重新读取'), () => tree(parent, path, level), 'refresh', errorText(error)),
    )
    return
  }
  if (!listing?.contains(parent)) return
  parent.replaceChildren()
  if (!entries.length) parent.append(element('p', 'empty', t('此文件夹中没有 Markdown 文档')))
  const pending: Promise<void>[] = []
  for (const item of entries) {
    if (!item.folder) {
      parent.append(fileRow(item.path, level))
      continue
    }
    const children = element('div')
    children.hidden = !expanded.has(item.path)
    const b = button(
      item.name,
      () => {
        children.hidden = !children.hidden
        if (children.hidden) expanded.delete(item.path)
        else expanded.add(item.path)
        b.setAttribute('aria-expanded', String(!children.hidden))
        b.firstElementChild!.replaceWith(svg(children.hidden ? 'right' : 'down', 13))
        if (!children.hidden && !children.childElementCount)
          tree(children, item.path, level + 1).catch(notify)
      },
      'dir',
      item.path,
    )
    b.className = 'folder-row'
    b.style.setProperty('--depth', String(level))
    b.setAttribute('aria-expanded', String(!children.hidden))
    b.prepend(svg(children.hidden ? 'right' : 'down', 13))
    parent.append(b, children)
    if (!children.hidden) pending.push(tree(children, item.path, level + 1))
  }
  await Promise.all(pending)
}
function sidebar(refresh = false) {
  context.close()
  const side = $('sidebar')
  if (refresh) listing = undefined
  if (side.dataset.tab === 'files') fileScroll = side.scrollTop
  side.dataset.tab = pref.tab
  side.replaceChildren()
  side.setAttribute('aria-labelledby', pref.tab)
  for (const id of ['files', 'outline']) {
    $(id).classList.toggle('active', id === pref.tab)
    $(id).setAttribute('aria-pressed', String(id === pref.tab))
  }
  if (pref.tab === 'outline') return showOutline()
  if (folder) {
    const head = element('div', 'side-label folder-label')
    const label = element('span', '', baseName(folder))
    label.title = folder
    head.append(
      svg('folder', 15),
      label,
      element('div', 'grow'),
      command('folderfind', '', 'find'),
      command('refresh'),
    )
    side.append(head)
    if (!listing) {
      const root = element('div')
      listing = root
      tree(root, folder)
        .then(() => {
          if (root.isConnected && side.scrollTop === 0) side.scrollTop = fileScroll
        })
        .catch(notify)
    } else {
      for (const b of listing.querySelectorAll<HTMLButtonElement>('.file-row button:first-child'))
        b.classList.toggle('selected', b.title === doc.path)
    }
    side.append(listing)
  }
  if (recent.length) {
    const label = element('div', 'side-label recent-label')
    label.append(svg('recent', 15), element('span', '', t('最近打开')))
    side.append(label)
    for (const p of recent) side.append(fileRow(p))
  }
  if (!folder && !recent.length) {
    const empty = element('div', 'empty file-start')
    for (const [id, label] of [
      ['open', t('打开文件')],
      ['new', t('新建文档')],
    ]) {
      const start = command(id, label)
      start.append(element('kbd', '', shortcut(id)))
      empty.append(start)
    }
    side.append(empty)
  }
  side.scrollTop = fileScroll
}
async function confirmLeave() {
  const target = view
  while (saving) {
    if (!(await saving.write) || target !== view) return false
  }
  if (confirmingLeave || document.querySelector('dialog[open]')) return false
  if (!dirty) return true
  // 等待用户决定期间暂停自动保存，保证“放弃更改”不会写盘。
  confirmingLeave = true
  clearTimeout(autoTimer)
  try {
    const result = await ask(t('保存对文档的更改？'), t('“{0}”尚未保存。放弃更改后将无法撤销。', name), [
      t('取消'),
      t('放弃更改'),
      t('保存'),
    ])
    if (target !== view) return false
    if (result === 2) return (await save()) && !dirty
    return result === 1
  } finally {
    confirmingLeave = false
    if (target === view) scheduleAutosave()
  }
}
async function save(as = false, auto = false): Promise<boolean> {
  if (trashing && (as || !doc.path || doc.path === trashing)) {
    if (!auto) notify(t('正在移到{0}，请稍后再保存', trashName()))
    return false
  }
  const target = view
  // 普通保存不能吞掉后续的另存为，同一轮另存为只弹一次文件选择框。
  while (saving) {
    if (saving.as) as = false
    if (!(await saving.write) || target !== view) return false
  }
  if (auto && (confirmingLeave || !pref.autosave || !doc.path)) return false
  if (!as && !dirty && (doc.path || downloaded)) return true
  clearTimeout(autoTimer)
  saving = { write: writeSnapshot(as, auto), as: as || !doc.path }
  status()
  try {
    return await saving.write
  } finally {
    saving = null
    status()
  }
}
async function writeSnapshot(as: boolean, auto: boolean): Promise<boolean> {
  const target = view
  const content = text()
  const snap = { ...doc, content }
  if (!desktop) {
    download(content, name, 'text/markdown')
    doc.content = content
    downloaded = true
  } else {
    let result: [string, string] | null
    try {
      result = await invoke('save_doc', {
        locale,
        doc: snap,
        saveAs: as || !doc.path,
        name,
        folder: folder || null,
      })
    } catch (e) {
      if (target !== view) return false
      if (String(e) !== 'CONFLICT') throw e
      pref.autosave = false
      remember()
      const opt = await ask(
        t('检测到外部更改'),
        t('原文件已被其他程序更改或移走。自动保存已暂停，可以另存一份以保留当前编辑。'),
        [t('取消'), t('另存为…')],
      )
      return opt === 1 ? writeSnapshot(true, false) : false
    }
    if (!result || target !== view) return false
    const [path, stamp] = result
    const old = doc.path
    doc = { ...snap, path, stamp }
    name = baseName(path)
    recent = [path, ...recent.filter((p) => p !== path)].slice(0, 12)
    if (old !== path) {
      switchMode(view, flags.source, path)
      sidebar(true)
    }
  }
  sampleIndex = -1
  restored = false
  dirty = text() !== doc.content
  scheduleAutosave()
  titleBar()
  stats()
  if (!auto && !dirty && (as || !snap.path)) notify(desktop ? t('已保存 {0}', name) : t('已下载 {0}', name))
  return true
}
async function load(path: string) {
  if (trashing || path === doc.path) return
  const id = ++loadId
  const result = await invoke<Doc>('load_doc', { path })
  if (id !== loadId || !(await confirmLeave()) || id !== loadId) return
  // 刚才的另存为可能恰好覆盖目标文件，此时保留刚写入的内容。
  if (result.path !== doc.path) setDoc(result, baseName(path))
}
async function jumpTo(path: string, line: number) {
  if (path !== doc.path) await load(path)
  if (path !== doc.path) return
  const anchor = view.state.doc.line(Math.min(view.state.doc.lines, line)).from
  view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: 'center' }) })
  view.focus()
}
async function openPath(path: string, isFolder: boolean) {
  if (isFolder) {
    if (folder !== path) {
      expanded.clear()
      fileScroll = 0
      if ($('sidebar').dataset.tab === 'files') $('sidebar').scrollTop = 0
    }
    listing = undefined
    folder = path
    action('files')
    return
  }
  if (/\.(png|jpg|jpeg|gif|webp|bmp|svg|avif)$/i.test(path)) {
    insert(view, imageLink(path, doc.path))
    return
  }
  await load(path)
}
async function choose(kind: string) {
  if (desktop) {
    const path = await invoke<string | null>('choose', { kind, locale })
    if (path) await openPath(path, kind === 'folder')
    return
  }
  if (kind === 'folder') {
    notify(t('请在桌面版中打开本地文件夹'))
    return
  }
  const file = element('input')
  file.type = 'file'
  file.accept = kind === 'image' ? 'image/*' : '.md,.markdown,.txt,.mdown,.mkd'
  file.onchange = async () => {
    const f = file.files?.[0]
    if (!f) return
    if (kind === 'image') await paste(f)
    else if (await confirmLeave())
      setDoc({ ...emptyDoc(), content: (await f.text()).replace(/\r\n/g, '\n') }, f.name)
  }
  file.click()
}
async function paste(file: File) {
  if (file.size > 16 * 1024 * 1024) throw Error(t('图片不能超过 16 MB'))
  if (desktop && !doc.path && !(await save(true))) return
  const target = view
  const data = await asDataUrl(file)
  const src = desktop
    ? await invoke<string>('paste_image', { doc: doc.path, data: data.slice(data.indexOf(',') + 1) })
    : data
  if (view === target) insert(view, `![${t('图片')}](${src})`)
}
async function output(print: boolean) {
  if (print) {
    const el = await article(text(), doc.path)
    el.id = 'print'
    document.getElementById('print')?.remove()
    document.body.append(el)
    await Promise.all(Array.from(el.querySelectorAll('img')).map((img) => img.decode().catch(() => {})))
    window.print()
  } else {
    const title = name.replace(/\.[^.]+$/, '')
    const html = await htmlFile(text(), doc.path, title)
    if (!desktop) download(html, title + '.html', 'text/html')
    else if (await invoke('export_html', { locale, name: title + '.html', html })) notify(t('HTML 已导出'))
  }
}
async function run(id: string) {
  if (id === 'language') return languageDialog()
  if (['new', 'welcome', 'guide', 'shortcuts'].includes(id)) {
    if (!(await confirmLeave())) return
    if (id === 'new') setDoc(emptyDoc(), t('未命名.md'))
    else openSample(['welcome', 'guide', 'shortcuts'].indexOf(id))
    return
  }
  if (['open', 'folder', 'image'].includes(id)) return choose(id)
  if (id === 'folderfind') {
    if (!folder) await choose('folder')
    if (folder) searchFolder(folder, (p, line) => jumpTo(p, line).catch(notify))
    return
  }
  if (id === 'save' || id === 'saveas') {
    await save(id === 'saveas')
    return
  }
  if (['import', 'docx', 'odt', 'epub'].includes(id)) {
    if (!desktop) return notify(t('此格式需要桌面版与 Pandoc'))
    if (id === 'import') {
      const result = await invoke<[string, string] | null>('import_other', { locale })
      if (result && (await confirmLeave())) setDoc({ ...emptyDoc(), content: result[1] }, result[0], true)
    } else if (
      await invoke('export_other', {
        locale,
        name: name.replace(/\.[^.]+$/, ''),
        format: id,
        content: text(),
        base: doc.path || null,
      })
    )
      notify(t('文档已导出'))
    return
  }
  if (id === 'export' || id === 'print') return output(id === 'print')
  if (id === 'background') return openBackground()
  if (id === 'colors') {
    const trigger = document.querySelector<HTMLElement>('#toolbar [data-command="colors"]')!
    const more = document.querySelector<HTMLElement>('#toolbar [data-menu="more"]')!
    const point = view.coordsAtPos(view.state.selection.main.head)
    showColors(
      view,
      trigger.offsetWidth
        ? trigger
        : more.offsetWidth
          ? more
          : { x: point?.left ?? window.innerWidth / 2, y: point?.bottom ?? window.innerHeight / 2 },
    )
    return
  }
  if (id === 'about') {
    await ask(
      t('墨页') + '  0.1.12',
      t('本地 Markdown 编辑器') + '\nRust · Tauri 2 · CodeMirror 6\n\n' + t('文档保存在你选择的文件夹中。'),
      [t('知道了')],
    )
    return
  }
  if (id === 'fullscreen') {
    if (win) await win.setFullscreen(!(await win.isFullscreen()))
    else if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
    return
  }
  if (id in flags) {
    flags[id] = !flags[id]
    if (id === 'source') switchMode(view, flags.source, doc.path)
    if (!view.hasFocus) view.focus()
    if (id === 'focus') {
      const pos = view.state.selection.main.head
      view.dispatch({ effects: EditorView.scrollIntoView(pos, { y: 'nearest', yMargin: 50 }) })
    }
    status()
  } else if (id === 'sidebar') {
    pref.side = !pref.side
    if (pref.side) sidebar()
  } else if (id === 'outline' || id === 'files') {
    pref.tab = id
    pref.side = true
    sidebar()
  } else if (id === 'refresh') sidebar(true)
  else if (colorModes.includes(id)) pref.theme = id
  else if (['toolbar', 'autosave', 'serif', 'wide'].includes(id)) {
    pref[id] = !pref[id]
    if (id === 'autosave') {
      clearTimeout(autoTimer)
      notify(pref.autosave ? t('自动保存已开启，仅适用于已保存的文档') : t('自动保存已关闭'))
      if (pref.autosave && dirty && doc.path) await save(false, true)
    }
  } else if (['larger', 'smaller', 'reset'].includes(id)) {
    pref.font = id === 'reset' ? 16 : Math.max(12, Math.min(28, pref.font + (id === 'larger' ? 1 : -1)))
    notify(t('正文字号 {0} px', pref.font))
  } else {
    format(view, id)
    return
  }
  apply()
}
async function init() {
  setup()
  const draft = localStorage.getItem('draft')
  let pending: string | null = null
  if (win) {
    try {
      const data = await invoke<{ recent: string[]; pending: string | null }>('startup')
      recent = data.recent
      pending = data.pending
    } catch (e) {
      notify(e)
    }
    await win.onCloseRequested(async (e) => {
      e.preventDefault()
      if (await confirmLeave()) {
        clearTimeout(statsTimer)
        clearTimeout(autoTimer)
        localStorage.removeItem('draft')
        await win.destroy()
      }
    })
    attachTitlebar(win, mac)
    await listen<[string, boolean]>('file-drop', (e) => openPath(...e.payload).catch(notify))
  } else
    window.onbeforeunload = (e) => {
      if (dirty) {
        e.preventDefault()
        e.returnValue = true
      }
    }
  if (draft) {
    const last = JSON.parse(draft)
    if (
      (await ask(t('恢复上次的草稿？'), t('检测到“{0}”的未保存内容。', last.name), [
        t('舍弃草稿'),
        t('恢复'),
      ])) !== 0
    ) {
      setDoc(last, last.name, true)
      return
    }
  }
  openSample(0)
  if (pending) await load(pending)
}
init().catch(notify)
