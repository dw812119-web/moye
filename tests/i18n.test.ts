import { expect, it } from 'vitest'
import { messages, resolveLocale, errorText } from '../src/i18n'
import { current, key, native, startSession } from './sessionHarness'

const click = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!.click()
function changeLanguage(label: string, locale: string) {
  click('[data-menu=settings]')
  click('#popup button[title="' + label + '"]')
  click('dialog[open] [data-language=' + locale + ']')
}

it('按系统主语言回退，显式选择优先', () => {
  expect(resolveLocale('system', 'zh-Hant-TW')).toBe('zh')
  expect(resolveLocale('system', 'ja-JP')).toBe('ja')
  expect(resolveLocale('system', 'fr-FR')).toBe('en')
  expect(resolveLocale('zh', 'en-US')).toBe('zh')
})

it('每种译文保留相同的参数', () => {
  const placeholders = (s: string) => (s.match(/\{\d+\}|\$/g) ?? []).sort()
  for (const [source, translations] of Object.entries(messages)) {
    for (const translation of translations) {
      expect(translation.trim(), source).not.toBe('')
      expect(placeholders(translation), source).toEqual(placeholders(source))
    }
  }
})

it('两处语言入口同步切换示例、菜单和原生对话框，保留编辑内容、选区和撤销记录', async () => {
  await startSession()
  expect(document.querySelector('#bamboo')).toBeNull()
  changeLanguage('语言', 'en')
  expect(document.documentElement.lang).toBe('en')
  expect(document.querySelector('#outline')?.getAttribute('aria-label')).toBe('Outline')
  expect(current().state.doc.line(1).text).toBe('# Welcome to Moye')
  expect(errorText('请选择 .epub 文件名')).toContain('.epub')
  click('[data-menu=theme]')
  expect(document.querySelectorAll('#popup .theme-swatch')).toHaveLength(7)
  click('#popup .theme-swatch[data-theme=twilight]')
  expect(document.body.dataset.theme).toBe('twilight')
  click('[data-menu=main]')
  click('#popup .sections button[title=Help]')
  click('#popup .menu-list button[title=Language]')
  click('dialog[open] [data-language=ja]')
  expect(document.documentElement.lang).toBe('ja')
  expect(current().state.doc.line(1).text).toBe('# 墨頁へようこそ')
  expect(document.body.dataset.theme).toBe('twilight')
  await key('o')
  expect(native.call).toHaveBeenCalledWith('choose', { kind: 'open', locale: 'ja' })
  const editor = current()
  const initial = editor.state.doc.toString()
  editor.dispatch({ changes: { from: 0, insert: '筆記\n' }, selection: { anchor: 0, head: 2 } })
  changeLanguage('言語', 'zh')
  expect(current()).toBe(editor)
  expect(current().state.doc.toString()).toBe('筆記\n' + initial)
  expect(current().state.selection.main).toMatchObject({ anchor: 0, head: 2 })
  expect(JSON.parse(localStorage.getItem('draft')!).content).toBe('筆記\n' + initial)
  expect(JSON.parse(localStorage.getItem('prefs')!).language).toBe('zh')
  expect(document.documentElement.lang).toBe('zh-CN')
  expect(document.querySelectorAll('#toolbar [data-command=undo]')).toHaveLength(1)
  click('#toolbar [data-command=undo]')
  expect(current().state.doc.toString()).toBe(initial)
})
