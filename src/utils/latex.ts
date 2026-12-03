import katex from 'katex'

const MATH_PATTERN = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

export function renderMath(tex: string, display: boolean, throwOnError = false): string {
  try {
    return katex.renderToString(tex, { displayMode: display, throwOnError, strict: false })
  } catch {
    return escapeHtml(tex)
  }
}

/** 将文本按 $...$ / $$...$$ / \(...\) / \[...\] 分段，公式交给 KaTeX 渲染，其余文本转义后保留换行。 */
export function renderLatexText(source: string): string {
  if (!source.trim()) return ''
  let html = ''
  let cursor = 0
  let match: RegExpExecArray | null
  MATH_PATTERN.lastIndex = 0
  while ((match = MATH_PATTERN.exec(source)) !== null) {
    html += escapeHtml(source.slice(cursor, match.index)).replace(/\n/g, '<br>')
    const display = match[1] !== undefined || match[2] !== undefined
    const tex = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? '').trim()
    html += renderMath(tex, display)
    cursor = match.index + match[0].length
  }
  html += escapeHtml(source.slice(cursor)).replace(/\n/g, '<br>')
  return html
}
