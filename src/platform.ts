import { t } from './i18n'
import { invoke, isTauri } from '@tauri-apps/api/core'
import lake from './lake.webp'
export const desktop = isTauri()
export interface Doc {
  content: string
  path: string
  stamp: string
  crlf: boolean
  bom: boolean
}
export interface Entry {
  path: string
  name: string
  folder: boolean
}
export const emptyDoc = (): Doc => ({ content: '', path: '', stamp: '', crlf: false, bom: false })
export async function resolveImage(source: string, doc: string, embed = false): Promise<string> {
  if (/^data:image\//i.test(source)) return source
  if (/^https?:\/\//i.test(source)) return source
  if (source === 'moye-lake.webp') {
    if (doc && desktop) {
      try {
        return await invoke('image_data', { doc, source })
      } catch {
        /* The bundled guide is available offline. */
      }
    }
    return embed ? asDataUrl(await (await fetch(lake)).blob()) : lake
  }
  if (!desktop) throw new Error(t('本地图片需在桌面端打开'))
  return invoke('image_data', { doc: doc || null, source: decodeURIComponent(source) })
}
export async function visit(url: string) {
  if (!/^(https?:\/\/|mailto:)/i.test(url)) throw new Error(t('仅支持网页和邮箱链接'))
  if (desktop) await invoke('visit', { url })
  else window.open(url, '_blank', 'noopener,noreferrer')
}
export function asDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
export function download(content: string, name: string, type: string) {
  const anchor = document.createElement('a')
  anchor.download = name
  anchor.href = URL.createObjectURL(new Blob([content], { type }))
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 5000)
}
