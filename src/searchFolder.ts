import { t, errorText } from './i18n'
import { invoke } from '@tauri-apps/api/core'
import { button, element, showDialog } from './ui'
import { baseName } from './text.ts'

interface Hit {
  path: string
  line: number
  filename: boolean
  excerpt: string
}
let lastSearch: { path: string; query: string } | undefined

export function searchFolder(path: string, open: (file: string, line: number) => void) {
  const dialog = element('dialog', 'folder-search'),
    title = element('div', 'search-heading'),
    form = element('form'),
    input = element('input'),
    results = element('div', 'matches'),
    label = element('small')
  title.append(
    element('h3', '', `${t('搜索')} · ${baseName(path)}`),
    element('div', 'grow'),
    button(t('关闭'), () => dialog.close()),
  )
  input.type = 'search'
  input.placeholder = t('输入文件名或正文，按 Enter 搜索')
  input.ariaLabel = t('搜索文件夹')
  input.required = true
  if (lastSearch?.path === path) input.value = lastSearch.query
  label.setAttribute('role', 'status')
  results.id = 'folder-matches'
  results.setAttribute('role', 'listbox')
  results.ariaLabel = t('搜索结果')
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-controls', results.id)
  input.setAttribute('aria-expanded', 'false')
  const submit = button(t('搜索'), () => {}, 'find')
  submit.type = 'submit'
  form.append(input, submit)
  dialog.append(title, form, label, results)
  document.body.append(dialog)
  let revision = 0
  let selected = -1
  let composing = false
  input.addEventListener('compositionstart', () => (composing = true))
  input.addEventListener('compositionend', () => (composing = false))
  function clearResults() {
    ++revision
    selected = -1
    input.removeAttribute('aria-activedescendant')
    input.setAttribute('aria-expanded', 'false')
    results.replaceChildren()
    label.textContent = ''
    submit.disabled = false
  }
  input.oninput = clearResults
  input.onkeydown = (e) => {
    if (composing || e.isComposing || e.keyCode === 229) return
    const count = results.childElementCount
    if (e.key === 'Enter') {
      e.preventDefault()
      if (e.repeat) return
      if (count) (results.children[Math.max(0, selected)] as HTMLButtonElement).click()
      else submit.click()
    } else if (count && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      results.children[selected]?.setAttribute('aria-selected', 'false')
      selected = e.key === 'ArrowDown' ? (selected + 1) % count : (selected <= 0 ? count : selected) - 1
      const entry = results.children[selected]
      entry.setAttribute('aria-selected', 'true')
      input.setAttribute('aria-activedescendant', entry.id)
      entry.scrollIntoView?.({ block: 'nearest' })
    }
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (submit.disabled || composing) return
    clearResults()
    const query = input.value.trim()
    if (!query) {
      label.textContent = t('请输入要搜索的文字')
      return
    }
    const request = revision
    lastSearch = { path, query }
    submit.disabled = true
    label.textContent = t('正在搜索…')
    try {
      const reply = await invoke<{ hits: Hit[]; limited: boolean }>('search_folder', { path, query })
      if (request !== revision) return
      const count = reply.hits.length
      input.setAttribute('aria-expanded', String(count > 0))
      label.textContent = count ? t('找到 {0} 个匹配项 · ↑↓ 选择，Enter 打开', count) : t('没有找到匹配项')
      if (reply.limited) label.textContent += ' · ' + t('已达到上限或跳过部分文件')
      for (const [index, hit] of reply.hits.entries()) {
        const relative = hit.path.startsWith(path)
          ? hit.path.slice(path.length).replace(/^[/\\]/, '')
          : hit.path
        const entry = button(
          `${relative} · ${hit.line}`,
          () => {
            dialog.close()
            open(hit.path, hit.line)
          },
          undefined,
          hit.path,
        )
        entry.id = `folder-hit-${index}`
        entry.setAttribute('role', 'option')
        entry.setAttribute('aria-selected', 'false')
        entry.removeAttribute('aria-label')
        entry.tabIndex = -1
        entry.append(element('small', '', hit.filename ? t('文件名匹配') : hit.excerpt))
        results.append(entry)
      }
    } catch (e) {
      if (request === revision) label.textContent = errorText(e)
    } finally {
      if (request === revision) submit.disabled = false
    }
  }
  dialog.onclose = () => {
    ++revision
    dialog.remove()
  }
  showDialog(dialog)
  input.focus()
  input.select()
}
