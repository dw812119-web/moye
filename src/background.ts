import { t } from './i18n'
import { ArrowUp, ImagePlus, Trash2, X, createElement } from 'lucide'
import { $, button, element, showDialog } from './ui'
import './background.css'

const defaults = { opacity: 22, direction: 0, strength: 65, blur: 0 }
const formats = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/bmp']
type Background = typeof defaults & { bytes: ArrayBuffer; type: string }
type Preview = Background & { url: string }

let saved: Preview | null = null
let ready: Promise<void> | undefined
let warning = ''

// Store bytes and settings atomically. A file path or an object URL would not survive a restart.
function storage(change?: Background | null) {
  return new Promise<Background | undefined>((resolve, reject) => {
    const request = indexedDB.open('moye-background', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('images')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      try {
        const tx = db.transaction('images', change === undefined ? 'readonly' : 'readwrite')
        const store = tx.objectStore('images')
        const read = change === undefined ? store.get('editor') : null
        if (change === null) store.delete('editor')
        else if (change) store.put(change, 'editor')
        tx.oncomplete = () => resolve(read?.result)
        tx.onabort = () => reject(tx.error)
      } catch (error) {
        reject(error)
      } finally {
        db.close()
      }
    }
  })
}

async function decode(value: Background): Promise<Preview> {
  const url = URL.createObjectURL(new Blob([value.bytes], { type: value.type }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return { ...value, url }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

function paint(target: HTMLElement, value: Preview | null) {
  target.classList.toggle('has-writing-bg', !!value)
  const style = target.style
  if (!value) {
    for (const key of ['image', 'opacity', 'mask', 'blur']) style.removeProperty(`--writing-${key}`)
    return
  }
  style.setProperty('--writing-image', `url("${value.url}")`)
  style.setProperty('--writing-opacity', String(value.opacity / 100))
  style.setProperty('--writing-blur', `${value.blur}px`)
  const end = (100 - value.strength) / 100
  style.setProperty('--writing-mask', `linear-gradient(${value.direction}deg, black, rgba(0,0,0,${end}))`)
}

async function restore() {
  try {
    const record = await storage()
    if (record) {
      saved = await decode(record)
      paint($('editor'), saved)
    }
  } catch {
    warning = t('无法读取本机背景，请重新选择图片。')
  }
}

export function initBackground() {
  return (ready ??= restore())
}

export async function openBackground() {
  await initBackground()
  if (document.querySelector('dialog[open], .background-dialog')) return

  const dialog = element('dialog', 'background-dialog')
  const editor = $('editor')
  let draft = saved && { ...saved }
  let loading = false
  let saving = false

  const header = element('div', 'bg-header')
  const title = element('h3', '', t('写作区背景'))
  title.id = 'background-title'
  dialog.setAttribute('aria-labelledby', title.id)
  const cancel = button(t('取消'), () => dialog.close())
  const close = button('', () => dialog.close(), undefined, t('关闭'))
  const icon = { width: '16', height: '16', 'stroke-width': '1.8', 'aria-hidden': 'true' }
  close.append(createElement(X, icon))
  header.append(title, close)

  const file = element('input')
  file.type = 'file'
  file.accept = formats.join(',')
  file.hidden = true
  const pick = button('', () => file.click())
  pick.className = 'bg-pick'
  const caption = element('span')
  const text = element('span')
  caption.append(createElement(ImagePlus, icon), text)
  pick.append(caption)
  const note = element('div', 'bg-note')
  note.setAttribute('role', 'status')
  function message(error = '') {
    note.classList.toggle('bg-error', !!error)
    note.textContent = error || t('图片仅保存在本机，不会随文档打印或导出。')
  }

  const settings = element('fieldset', 'bg-settings')
  function slider(key: 'opacity' | 'strength' | 'blur', label: string, max = 100) {
    const row = element('label', 'bg-row', label)
    const input = element('input')
    const output = element('output')
    input.type = 'range'
    input.max = String(max)
    input.setAttribute('aria-label', label)
    row.append(input, output)
    settings.append(row)
    input.oninput = () => {
      if (!draft) return
      draft[key] = input.valueAsNumber
      update()
      preview()
    }
    return update

    function update() {
      const value = (draft ?? defaults)[key]
      input.value = String(value)
      input.style.setProperty('--fill', `${(100 * value) / max}%`)
      output.value = value + (key === 'blur' ? ' px' : '%')
      input.setAttribute('aria-valuetext', output.value)
    }
  }

  const opacity = slider('opacity', t('不透明度'))
  const direction = element('div', 'bg-row', t('渐变方向'))
  const arrows = element('div', 'bg-arrows')
  const choices = [t('向上淡出'), t('向右淡出'), t('向下淡出'), t('向左淡出')].map((name, index) => {
    const angle = index * 90
    const choice = button(
      '',
      () => {
        if (!draft) return
        draft.direction = angle
        refresh()
      },
      undefined,
      name,
    )
    const arrow = createElement(ArrowUp, icon)
    arrow.style.transform = `rotate(${angle}deg)`
    choice.append(arrow)
    arrows.append(choice)
    return choice
  })
  direction.append(arrows)
  settings.append(direction)
  const strength = slider('strength', t('渐变强度'))
  const blur = slider('blur', t('模糊'), 20)

  const actions = element('div', 'bg-actions')
  const remove = button(t('移除'), () => {
    discard()
    draft = null
    message()
    refresh()
  })
  remove.prepend(createElement(Trash2, icon))
  const apply = button(t('应用'), commit)
  actions.append(remove, element('div', 'grow'), cancel, apply)

  // Keep the saved URL alive for cancellation, even when previewing removal.
  function discard() {
    if (draft && draft.url !== saved?.url) URL.revokeObjectURL(draft.url)
  }
  function preview() {
    paint(editor, draft)
    paint(pick, draft)
  }
  function refresh() {
    preview()
    text.textContent = loading ? t('正在读取…') : draft ? t('更换图片') : t('选择本地图片')
    pick.setAttribute('aria-label', text.textContent)
    pick.disabled = loading || saving
    settings.disabled = !draft || saving || loading
    remove.disabled = settings.disabled
    apply.disabled = saving || loading || (!draft && !saved)
    cancel.disabled = close.disabled = saving
    opacity()
    strength()
    blur()
    choices.forEach((choice, i) => {
      choice.setAttribute('aria-pressed', String((draft ?? defaults).direction === i * 90))
    })
  }

  file.onchange = async () => {
    const image = file.files?.[0]
    file.value = ''
    if (!image || loading || saving) return
    if (!formats.includes(image.type)) return message(t('请选择 JPG、PNG、WebP、AVIF、GIF 或 BMP 图片。'))
    if (image.size > 16 * 1024 * 1024) return message(t('请选择不超过 16 MB 的图片。'))
    loading = true
    message()
    refresh()
    try {
      const bytes = await image.arrayBuffer()
      const next = await decode({ ...(draft ?? defaults), bytes, type: image.type })
      if (!dialog.hasAttribute('open')) return URL.revokeObjectURL(next.url)
      discard()
      draft = next
    } catch {
      message(t('无法读取图片，请检查文件或更换图片。'))
    } finally {
      loading = false
      if (dialog.hasAttribute('open')) refresh()
    }
  }

  async function commit() {
    saving = true
    refresh()
    try {
      if (draft) {
        const { url, ...record } = draft
        await storage(record)
      } else await storage(null)
      if (saved && saved.url !== draft?.url) URL.revokeObjectURL(saved.url)
      saved = draft
      warning = ''
      dialog.close()
    } catch {
      saving = false
      message(t('保存失败，请检查本机存储空间或权限后重试。'))
      refresh()
    }
  }

  dialog.oncancel = (event) => {
    if (saving) event.preventDefault()
  }
  dialog.onkeydown = (event) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    if (!saving) dialog.close()
  }
  dialog.onclose = () => {
    discard()
    paint(editor, saved)
    dialog.remove()
  }
  dialog.append(header, file, pick, note, settings, actions)
  message(warning)
  refresh()
  document.body.append(dialog)
  showDialog(dialog)
  pick.focus()
}
