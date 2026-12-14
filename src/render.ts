import { t } from './i18n'
import footnote from 'markdown-it-footnote'
import MarkdownIt from 'markdown-it'
import tasks from 'markdown-it-task-lists'
import purify from 'dompurify'
import katex from 'katex'
import hljs from 'highlight.js/lib/core'
import rust from 'highlight.js/lib/languages/rust'
import javascript from 'highlight.js/lib/languages/javascript'
import typescript from 'highlight.js/lib/languages/typescript'
import python from 'highlight.js/lib/languages/python'
import bash from 'highlight.js/lib/languages/bash'
import json from 'highlight.js/lib/languages/json'
import css from 'highlight.js/lib/languages/css'
import xml from 'highlight.js/lib/languages/xml'
import sql from 'highlight.js/lib/languages/sql'
import cpp from 'highlight.js/lib/languages/cpp'
import java from 'highlight.js/lib/languages/java'
import go from 'highlight.js/lib/languages/go'
import { colorStyle, readColorTag } from './colors'
import { resolveImage } from './platform'
import 'katex/dist/katex.min.css'
import './article.css'
import articleCSS from './article.css?inline'
for (const [id, language] of Object.entries({
  rust,
  javascript,
  typescript,
  python,
  bash,
  json,
  css,
  xml,
  sql,
  cpp,
  java,
  go,
}))
  hljs.registerLanguage(id, language)
export function math(source: string, displayMode: boolean, native = false) {
  return katex.renderToString(source, {
    throwOnError: false,
    displayMode,
    trust: false,
    maxSize: 20,
    maxExpand: 500,
    output: native ? 'mathml' : 'htmlAndMathml',
  })
}
const md = new MarkdownIt({
  html: false,
  breaks: true,
  highlight(str, lang) {
    return hljs.getLanguage(lang) ? hljs.highlight(str, { language: lang, ignoreIllegals: true }).value : ''
  },
})
  .use(tasks)
  .use(footnote)

// Keep HTML disabled. Only a pair of recognized delimiters in the same inline
// context can produce a span. Markdown (including code) still parses normally.
md.inline.ruler.before('escape', 'color', (state, silent) => {
  if (state.src[state.pos] !== '<') return false
  const raw = /^<[^<>\n]{1,100}>/.exec(state.src.slice(state.pos, state.posMax))?.[0]
  if (!raw) return false
  const colors = readColorTag(raw)
  if (!colors && raw !== '</span>') return false
  if (!silent) {
    const token = state.push('color_delimiter', '', 0)
    token.content = raw
    if (colors) token.info = colorStyle(colors)
  }
  state.pos += raw.length
  return true
})
md.inline.ruler2.before('fragments_join', 'color_pairs', ({ tokens }) => {
  const stack: { token: (typeof tokens)[number]; depth: number }[] = []
  let depth = 0
  for (const token of tokens) {
    depth += token.nesting
    if (token.type === 'softbreak' || token.type === 'hardbreak') stack.length = 0
    while (stack.length && stack[stack.length - 1].depth > depth) stack.pop()
    if (token.type !== 'color_delimiter') continue
    token.type = 'text' // Unpaired delimiters are escaped by the text renderer.
    if (token.info) stack.push({ token, depth })
    else if (stack.length && stack[stack.length - 1].depth === depth) {
      const open = stack.pop()!.token
      open.type = 'color_open'
      open.tag = token.tag = 'span'
      open.nesting = 1
      open.attrSet('style', open.info)
      token.type = 'color_close'
      token.nesting = -1
    }
  }
  return true
})
md.inline.ruler.before('escape', 'math', (state, silent) => {
  if (!'$='.includes(state.src[state.pos])) return false
  const rest = state.src.slice(state.pos)
  const m = /^\$\$([\s\S]+?)\$\$|^\$([^$\n]+?)\$|^==([^=\n]+)==/.exec(rest)
  if (!m) return false
  if (!silent) {
    const token = state.push('formula', '', 0)
    token.content = m[1] ?? m[2] ?? m[3]
    token.info = m[1] ? 'block' : m[2] ? 'inline' : 'mark'
  }
  state.pos += m[0].length
  return true
})
md.renderer.rules.formula = (tokens, i, _options, env) => {
  const t = tokens[i]
  return t.info === 'mark'
    ? '<mark>' + md.utils.escapeHtml(t.content) + '</mark>'
    : math(t.content, t.info === 'block', !!env.native)
}
export function render(source: string, native = false) {
  return purify.sanitize(md.render(source, { native }), {
    FORBID_TAGS: ['style', 'iframe', 'form', 'object'],
  })
}
export async function article(content: string, path: string, native = false) {
  const el = document.createElement('article')
  el.className = 'article'
  el.setAttribute('style', '-webkit-print-color-adjust:exact;print-color-adjust:exact')
  el.innerHTML = render(content, native)
  // Browsers give <mark> a foreground that would mask the surrounding ink.
  for (const mark of el.querySelectorAll<HTMLElement>('span[style] mark')) mark.style.color = 'inherit'
  await Promise.all(
    Array.from(el.querySelectorAll('img')).map(async (img) => {
      try {
        img.src = await resolveImage(img.getAttribute('src')!, path, true)
      } catch {
        img.removeAttribute('src')
      }
    }),
  )
  await diagrams(el)
  return el
}
export async function htmlFile(content: string, path: string, title: string) {
  const rendered = await article(content, path, true)
  return `<!DOCTYPE html><html lang="${document.documentElement.lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${md.utils.escapeHtml(title)}</title><style>${articleCSS}</style><body>${rendered.outerHTML}</body></html>`
}

// Keep the diagram layout engine out of the normal writing path. An SVG image
// also isolates each diagram's CSS and marker identifiers from the editor.
export async function diagrams(root: HTMLElement) {
  const targets = root.querySelectorAll('pre > code.language-mermaid')
  if (!targets.length) return
  const { renderMermaidSVG } = await import('beautiful-mermaid')
  for (const block of targets) {
    try {
      const svg = renderMermaidSVG(block.textContent || '', {
        font: 'sans-serif',
        fg: '#284440',
        accent: '#197969',
        surface: '#eef7f3',
        line: '#6c9a90',
        border: '#71a799',
        padding: 22,
      }).replace(/@import[^\n]+/g, '')
      const img = document.createElement('img')
      img.alt = t('Mermaid 图表')
      img.className = 'mermaid-diagram'
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      block.parentElement!.replaceWith(img)
    } catch {
      block.parentElement!.title = t('暂时无法渲染此图表，保留源码')
    }
  }
}
