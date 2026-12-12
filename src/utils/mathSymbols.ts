import { api } from '../api'

export interface AdminMathSymbol {
  id: number
  baseId?: number
  subjectId?: number
  code: string
  name: string
  children?: AdminMathSymbol[]
}

export interface FlatMathSymbol {
  id: number
  code: string
  name: string
  baseId: number
}

const CACHE_KEY = 'beacon_admin_math_symbols'
const CACHE_VERSION_KEY = 'beacon_admin_math_symbols_version'
const CACHE_TTL = 30 * 60 * 1000

interface MathSymbolCache {
  version: string
  savedAt: number
  items: AdminMathSymbol[]
}

function cacheVersion(): string {
  return localStorage.getItem(CACHE_VERSION_KEY) || '0'
}

/** 数学符号在标签页被新增/修改/删除后调用，让题目编辑页重新拉取。 */
export function invalidateMathSymbolCache() {
  localStorage.setItem(CACHE_VERSION_KEY, String(Date.now()))
}

/** 全量加载数学符号，优先使用本地缓存；版本变化或过期时自动重新获取。 */
export async function loadMathSymbols(force = false): Promise<AdminMathSymbol[]> {
  if (!force) {
    const raw = localStorage.getItem(CACHE_KEY)
    if (raw) {
      try {
        const cached = JSON.parse(raw) as MathSymbolCache
        if (cached.version === cacheVersion() && Date.now() - cached.savedAt < CACHE_TTL) {
          return cached.items
        }
      } catch {
        // 缓存损坏时忽略，走接口重新加载
      }
    }
  }
  const items = ((await api.get<AdminMathSymbol[]>('/api/v1/admin/symbols')) || []) as AdminMathSymbol[]
  const cache: MathSymbolCache = { version: cacheVersion(), savedAt: Date.now(), items }
  localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  return items
}

export function flattenMathSymbols(items: AdminMathSymbol[]): FlatMathSymbol[] {
  const result: FlatMathSymbol[] = []
  for (const base of items) {
    result.push({ id: base.id, code: base.code, name: base.name, baseId: 0 })
    for (const variant of base.children || []) {
      result.push({ id: variant.id, code: variant.code, name: variant.name, baseId: base.id })
    }
  }
  return result
}

const FORMULA_PATTERN = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g

/** 提取文本里所有 LaTeX 公式内容；没有公式时返回空字符串。 */
export function extractFormulaText(text: string): string {
  const parts: string[] = []
  FORMULA_PATTERN.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = FORMULA_PATTERN.exec(text || '')) !== null) {
    parts.push(match[1] ?? match[2] ?? match[3] ?? match[4] ?? '')
  }
  return parts.join(' ')
}

function normalizeTex(tex: string): string {
  return tex
    .replace(/\$/g, '')
    .replace(/\s+/g, '')
    .replace(/\\left|\\right/g, '')
    .replace(/\\[,;!]/g, '')
}

const COMMAND_PATTERN = /^\\[A-Za-z]+/

function commandOf(tex: string): string {
  const match = COMMAND_PATTERN.exec(tex)
  return match ? match[0] : ''
}

/** 命令后不能紧跟字母，避免 \int 命中 \intop。 */
function containsCommand(text: string, command: string): boolean {
  let index = text.indexOf(command)
  while (index >= 0) {
    const next = text[index + command.length]
    if (!next || !/[A-Za-z]/.test(next)) {
      return true
    }
    index = text.indexOf(command, index + 1)
  }
  return false
}

/**
 * 本地匹配题干中出现的已录入数学符号。
 * 优先精确匹配完整 LaTeX，其次按首个命令匹配（如 \sqrt{3} 命中 \sqrt{x}）；
 * 同一命令已有更精确的匹配时不再补充基础命令。
 */
export function matchMathSymbolIds(content: string, symbols: FlatMathSymbol[]): number[] {
  const formulaText = extractFormulaText(content)
  if (!formulaText) return []
  const text = normalizeTex(formulaText)

  const exact: Array<{ symbol: FlatMathSymbol; core: string }> = []
  const byCommand: FlatMathSymbol[] = []
  for (const symbol of symbols) {
    const core = normalizeTex(symbol.name)
    // $e$ 这类单字符符号容易误匹配，只自动匹配 LaTeX 命令类符号。
    if (!core.startsWith('\\')) continue
    if (text.includes(core)) {
      exact.push({ symbol, core })
      continue
    }
    const command = commandOf(core)
    if (command) {
      if (containsCommand(text, command)) {
        byCommand.push(symbol)
      }
    }
  }

  // 精确匹配优先保留更长的公式，避免 \int 与 \int_{a}^{b} 同时命中。
  exact.sort((a, b) => b.core.length - a.core.length)
  const ids = new Set<number>()
  const keptCores: string[] = []
  for (const item of exact) {
    if (keptCores.some((core) => core.includes(item.core))) continue
    keptCores.push(item.core)
    ids.add(item.symbol.id)
  }

  const exactCommands = new Set(keptCores.map((core) => commandOf(core)))
  for (const symbol of byCommand) {
    const command = commandOf(normalizeTex(symbol.name))
    if (command && !exactCommands.has(command)) {
      ids.add(symbol.id)
    }
  }
  return Array.from(ids)
}
