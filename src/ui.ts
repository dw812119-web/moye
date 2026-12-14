import { translate, errorText } from './i18n'
import {
  createElement,
  Languages,
  Waves,
  Flower2,
  Gem,
  Eclipse,
  Copy,
  Scissors,
  Clipboard,
  ChevronUp,
  Trash2,
  Unlink,
  FilePlus2,
  FolderOpen,
  Folder,
  FileText,
  FileDown,
  Save,
  SaveAll,
  Printer,
  Undo2,
  Redo2,
  Search,
  Bold,
  Italic,
  Strikethrough,
  Code,
  Link2,
  Image,
  Highlighter,
  Baseline,
  Wallpaper,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Table2,
  SquareCode,
  SeparatorHorizontal,
  Sigma,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  TextCursor,
  Expand,
  Minus,
  Plus,
  Moon,
  Sun,
  Coffee,
  Palette,
  BookOpen,
  Keyboard,
  Info,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  History,
  Upload,
  Settings2,
  Text,
  Rows2,
  FileCode2,
  WrapText,
  RefreshCw,
  AlignLeft,
  AlignRight,
  AlignCenter,
  AlignJustify,
  BetweenHorizontalStart,
  BetweenVerticalStart,
  CircleCheck,
  BookOpenText,
  Monitor,
  Menu,
  SquarePen,
  Ellipsis,
  FileStack,
  ListTree,
  Settings,
} from 'lucide'
import { mod } from './examples'
export const icons = {
  menu: Menu,
  alignLeft: AlignLeft,
  alignCenter: AlignCenter,
  alignRight: AlignRight,
  alignDefault: AlignJustify,
  addRow: BetweenHorizontalStart,
  addCol: BetweenVerticalStart,
  copy: Copy,
  cut: Scissors,
  paste: Clipboard,
  up: ChevronUp,
  remove: Trash2,
  unlink: Unlink,
  notebook: FileStack,
  tree: ListTree,
  compose: SquarePen,
  more: Ellipsis,
  preferences: Settings,
  new: FilePlus2,
  open: FolderOpen,
  folder: FolderOpen,
  save: Save,
  saveas: SaveAll,
  print: Printer,
  export: FileDown,
  undo: Undo2,
  redo: Redo2,
  find: Search,
  bold: Bold,
  italic: Italic,
  strike: Strikethrough,
  mark: Highlighter,
  colors: Baseline,
  background: Wallpaper,
  code: Code,
  link: Link2,
  image: Image,
  bullet: List,
  ordered: ListOrdered,
  task: ListChecks,
  quote: Quote,
  table: Table2,
  fence: SquareCode,
  rule: SeparatorHorizontal,
  math: Sigma,
  formula: Sigma,
  sidebar: PanelLeft,
  collapse: PanelLeftClose,
  expand: PanelLeftOpen,
  focus: ScanLine,
  typewriter: TextCursor,
  fullscreen: Expand,
  smaller: Minus,
  larger: Plus,
  mist: Waves,
  blossom: Flower2,
  celadon: Gem,
  twilight: Eclipse,
  language: Languages,
  night: Moon,
  light: Sun,
  paper: Coffee,
  theme: Palette,
  welcome: BookOpen,
  shortcuts: Keyboard,
  about: Info,
  check: Check,
  down: ChevronDown,
  right: ChevronRight,
  file: FileText,
  dir: Folder,
  recent: History,
  time: Clock3,
  share: Upload,
  settings: Settings2,
  normal: Text,
  toolbar: Rows2,
  source: FileCode2,
  wrap: WrapText,
  refresh: RefreshCw,
  outline: AlignLeft,
  done: CircleCheck,
  guide: BookOpenText,
  system: Monitor,
}
export type IconId = keyof typeof icons
export const $ = (id: string) => document.getElementById(id)!
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') {
  const el = document.createElement(tag)
  el.className = cls
  el.textContent = text
  return el
}
export function svg(id: IconId, size = 16) {
  return createElement(icons[id], {
    width: String(size),
    height: String(size),
    'stroke-width': '1.7',
    'aria-hidden': 'true',
  })
}
export function button(text: string, action: () => void, icon?: IconId, title = text) {
  const b = element('button')
  if (icon) b.append(svg(icon))
  if (text) b.append(element('span', '', text))
  b.title = title
  b.setAttribute('aria-label', title)
  b.onclick = action
  b.onmousedown = (e) => e.preventDefault()
  return b
}
const sourceLabels: Record<string, string> = {
  main: '主菜单',
  more: '更多格式',
  diagram: 'Mermaid 图表',
  import: '从 Word / EPUB / ODT 导入…',
  docx: '导出 Word…',
  epub: '导出 EPUB…',
  odt: '导出 ODT…',
  new: '新建文档',
  open: '打开文件…',
  folder: '打开文件夹…',
  save: '保存',
  saveas: '另存为…',
  print: '打印 / 另存为 PDF',
  export: '导出 HTML…',
  undo: '撤销',
  redo: '重做',
  find: '查找与替换',
  folderfind: '在文件夹中查找…',
  all: '全选',
  bold: '加粗',
  italic: '斜体',
  strike: '删除线',
  mark: '高亮',
  colors: '文字与背景颜色',
  background: '编辑器背景…',
  code: '行内代码',
  link: '插入链接',
  image: '插入图片…',
  bullet: '无序列表',
  ordered: '有序列表',
  task: '任务列表',
  quote: '引用',
  table: '插入表格',
  fence: '代码块',
  rule: '分隔线',
  math: '行内公式',
  formula: '公式块',
  sidebar: '切换侧边栏',
  focus: '专注模式',
  typewriter: '打字机模式',
  fullscreen: '全屏',
  smaller: '缩小字号',
  larger: '增大字号',
  reset: '恢复默认字号',
  language: '语言',
  mist: '雾蓝',
  blossom: '樱粉',
  celadon: '青瓷',
  twilight: '暮紫',
  night: '深夜',
  light: '白昼',
  paper: '纸张',
  system: '跟随系统',
  theme: '切换主题',
  welcome: '欢迎使用墨页',
  guide: 'Markdown 语法',
  shortcuts: '快捷键',
  about: '关于墨页',
  share: '导出与打印',
  settings: '编辑偏好',
  normal: '正文',
  toolbar: '格式工具栏',
  source: '源码模式',
  refresh: '刷新文件夹',
  autosave: '自动保存',
  outline: '文档大纲',
  files: '文件列表',
  serif: '使用衬线字体',
  wide: '宽版页面',
  h1: '一级标题',
  h2: '二级标题',
  h3: '三级标题',
  h4: '四级标题',
  h5: '五级标题',
  h6: '六级标题',
}
export const labels: Record<string, string> = {}
export function updateLabels() {
  for (const [key, label] of Object.entries(sourceLabels)) labels[key] = translate(label)
}
updateLabels()
export const keys: Record<string, string> = {
  new: 'N',
  open: 'O',
  folder: 'Shift+O',
  save: 'S',
  saveas: 'Shift+S',
  print: 'P',
  undo: 'Z',
  redo: 'Shift+Z',
  find: 'F',
  folderfind: 'Shift+F',
  all: 'A',
  bold: 'B',
  italic: 'I',
  strike: 'Shift+X',
  code: 'E',
  link: 'K',
  image: 'Shift+I',
  table: 'T',
  fence: 'Shift+K',
  sidebar: 'Shift+L',
  source: '/',
  h1: '1',
  h2: '2',
  h3: '3',
  h4: '4',
  h5: '5',
  h6: '6',
  normal: '0',
  smaller: '-',
  larger: '=',
  focus: 'F8',
  typewriter: 'F9',
  fullscreen: 'F11',
}
export function shortcut(op: string) {
  const key = keys[op]
  return key ? (/^F\d/.test(key) ? key : `${mod}+${key}`) : ''
}
export const colorModes = ['light', 'paper', 'mist', 'blossom', 'celadon', 'night', 'twilight', 'system']
const themes = colorModes.join(' ')
const headings = 'normal h1 h2 h3 h4 h5 h6'
export const menuItems: Record<string, string> = {
  文件: 'new open folder import | save saveas autosave | export print docx epub odt',
  编辑: 'undo redo | all find folderfind',
  段落: headings + ' | bullet ordered task quote | table fence diagram formula rule',
  格式: 'bold italic strike mark colors code math | link image',
  视图: 'sidebar files outline toolbar | source focus typewriter fullscreen | larger smaller reset wide',
  主题: themes + ' | background serif',
  帮助: 'language | welcome guide shortcuts | about',
  settings: 'language | background | autosave toolbar wide serif | smaller larger reset | shortcuts about',
  share: 'export print | docx epub odt',
  titles: headings,
  theme: themes + ' | background',
  more: 'strike mark colors code | link image table | bullet ordered task quote fence | math formula diagram rule',
}

let popupFor: HTMLElement | undefined
export function closeMenu() {
  if (!popupFor) return
  popupFor.classList.remove('pressed')
  popupFor.setAttribute('aria-expanded', 'false')
  popupFor = undefined
  $('popup').hidden = true
}
export function popup(
  trigger: HTMLElement,
  name: string,
  run: (id: string) => void,
  active: (id: string) => boolean,
) {
  if (trigger === popupFor) return closeMenu()
  closeMenu()
  popupFor = trigger
  trigger.classList.add('pressed')
  trigger.setAttribute('aria-expanded', 'true')
  const pop = $('popup')
  pop.replaceChildren()
  pop.hidden = false
  pop.classList.toggle('main-menu', name === 'main')
  if (name === 'main') {
    const sections = element('div', 'sections'),
      list = element('div', 'menu-list')
    const categories = ['文件', '编辑', '段落', '格式', '视图', '主题', '帮助']
    function select(label: string) {
      if (list.dataset.section === label) return
      list.dataset.section = label
      for (const b of sections.children) b.classList.toggle('checked', b.textContent === translate(label))
      list.replaceChildren()
      populate(list, label, run, active)
      list.scrollTop = 0
    }
    for (const label of categories) {
      const tab = button(translate(label), () => select(label))
      tab.append(svg('right', 13))
      tab.onmouseenter = () => select(label)
      tab.onfocus = () => select(label)
      sections.append(tab)
    }
    pop.append(sections, list)
    select('文件')
  } else populate(pop, name, run, active)
  const rect = trigger.getBoundingClientRect()
  pop.style.left = Math.max(6, Math.min(rect.left, window.innerWidth - pop.offsetWidth - 8)) + 'px'
  pop.style.top =
    (rect.bottom + pop.offsetHeight + 8 > innerHeight
      ? Math.max(5, rect.top - pop.offsetHeight - 5)
      : rect.bottom + 5) + 'px'
}
function populate(
  pop: HTMLElement,
  name: string,
  run: (id: string) => void,
  active: (id: string) => boolean,
) {
  for (const id of menuItems[name].split(' ')) {
    if (id === '|') {
      pop.append(element('hr'))
      continue
    }
    const checked = active(id)
    const b = button(labels[id], () => {
      closeMenu()
      run(id)
    })
    if (colorModes.includes(id) && id !== 'system') {
      const swatch = element('i', 'theme-swatch')
      swatch.dataset.theme = id
      b.prepend(swatch)
      if (checked) b.append(svg('check', 15))
    } else if (checked || id in icons) b.prepend(svg(checked ? 'check' : (id as IconId), 15))
    else b.prepend(element('i', '', /^h\d$/.test(id) ? id.toUpperCase() : ''))
    if (checked) b.classList.add('checked')
    b.append(element('kbd', '', shortcut(id)))
    pop.append(b)
  }
}
export function menuButton(
  title: string,
  name: string,
  run: (id: string) => void,
  active: (id: string) => boolean,
  icon?: IconId,
) {
  const b = button(title, () => popup(b, name, run, active), icon, labels[name] || title)
  b.dataset.menu = name
  b.setAttribute('aria-expanded', 'false')
  b.setAttribute('aria-controls', 'popup')
  return b
}
document.addEventListener('mousedown', (e) => {
  if (!(e.target as Element).closest('#popup,[data-menu]')) closeMenu()
})
window.addEventListener('resize', closeMenu)
window.addEventListener('blur', closeMenu)
let delay = 0
export function notify(msg: unknown) {
  const toast = $('toast')
  clearTimeout(delay)
  toast.textContent = errorText(msg)
  toast.hidden = false
  delay = window.setTimeout(() => (toast.hidden = true), 3400)
}
export function showDialog(dialog: HTMLDialogElement) {
  // Older WebKit builds on macOS do not provide the native dialog methods.
  if (typeof dialog.showModal === 'function') {
    dialog.showModal()
    return
  }
  const shade = element('div', 'dialog-shade')
  dialog.before(shade)
  dialog.setAttribute('open', '')
  dialog.close = (value = '') => {
    dialog.returnValue = value
    dialog.removeAttribute('open')
    shade.remove()
    dialog.dispatchEvent(new Event('close'))
  }
}
export function ask(title: string, description: string, choices: string[]): Promise<number> {
  const dialog = $('dialog') as HTMLDialogElement
  if (dialog.open) return Promise.resolve(-1)
  dialog.querySelector('h3')!.textContent = title
  dialog.querySelector('p')!.textContent = description
  return new Promise((resolve) => {
    $('choices').replaceChildren(...choices.map((s, i) => button(s, () => dialog.close(String(i)))))
    dialog.onclose = () => resolve(Number(dialog.returnValue))
    dialog.returnValue = '-1'
    showDialog(dialog)
  })
}
