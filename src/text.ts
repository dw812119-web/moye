import { t } from './i18n'
import { parser, GFM } from '@lezer/markdown'
const mdParser = parser.configure(GFM)
export type Heading = { level: number; text: string; from: number }
export function outline(text: string): Heading[] {
  const headings: Heading[] = []
  mdParser.parse(text).iterate({
    enter({ name, from, to }) {
      const level = /^(ATX|Setext)Heading([1-6])$/.exec(name)?.[2]
      if (!level) return
      const title = text
        .slice(from, to)
        .split('\n')[0]
        .replace(/^#+\s*|\s+#+$/g, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/<span\s+style=['"][^<>]*['"]>|<\/span>/gi, '')
        .replace(/==([^=]+)==/g, '$1')
        .replace(/[*`~]/g, '')
        .trim()
      headings.push({ level: Number(level), text: title || t('无标题'), from })
    },
  })
  return headings
}
export function count(text: string) {
  // Count each CJK character and each surrounding word separately.
  const segmented = text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu, ' $& ')
  return segmented.match(/[\p{L}\p{N}]+/gu)?.length ?? 0
}
export const baseName = (s: string) => s.split(/[\\/]/).pop() || s
export function imageLink(src: string, doc: string) {
  const path = src.replace(/^\\\\\?\\/, '').replace(/\\/g, '/')
  const dir = doc
    .replace(/^\\\\\?\\/, '')
    .replace(/\\/g, '/')
    .replace(/[^/]+$/, '')
  const href = dir && path.startsWith(dir) ? path.slice(dir.length) : path
  return `![${baseName(path).replace(/[\[\]]/g, '')}](${encodeURI(href).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/#/g, '%23')})`
}
export function lineFormat(line: string, prefix: string) {
  const match = line.match(/^(\s*)(#{1,6} |[-+*] (?:\[[ xX]\] )?|\d+\. |> )?(.*)$/)!
  const [, indent, marker, body] = match
  return indent + (marker === prefix ? '' : prefix) + body
}
