import { api } from '../api'

export interface AdminMathSymbol {
  id: number
  baseId?: number
  subjectId?: number
  categoryId?: number
  categoryName?: string
  code: string
  name: string
  children?: AdminMathSymbol[]
}

export interface FlatMathSymbol {
  id: number
  code: string
  name: string
  baseId: number
  categoryId: number
  categoryName: string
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
    result.push({
      id: base.id, code: base.code, name: base.name, baseId: 0,
      categoryId: base.categoryId || 0, categoryName: base.categoryName || '',
    })
    for (const variant of base.children || []) {
      result.push({
        id: variant.id, code: variant.code, name: variant.name, baseId: base.id,
        categoryId: base.categoryId || 0, categoryName: base.categoryName || '',
      })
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

/** 中文/结构/关系类符号的补充匹配规则，按符号 code 匹配原始题干与选项。 */
const CODE_RULES: Record<string, RegExp[]> = {
  e: [/e\s*\^/],
  sqrt: [/\\sqrt(?![A-Za-z])(?!\s*\[)/],
  nth_root: [/\\sqrt\s*\[/],
  matrix: [/\\begin\{(?:b|p|B|small)?matrix\}/, /矩阵|方阵/],
  determinant: [/\\begin\{[vV]matrix\}/, /\\det(?![A-Za-z])/, /行列式/],
  orthodox_matrix: [/正交阵|正交矩阵/],
  triangle_matrix: [/三角阵|三角矩阵/],
  transpose: [/转置/, /\^\s*\{?\s*(?:T|\\top|\\mathrm\{T\})\s*\}?/],
  inverse_matrix: [/逆矩阵/, /\^\s*\{?\s*-\s*1\s*\}?/],
  adjugate_matrix: [/伴随/, /\^\s*\{?\s*\*\s*\}?/],
  rank: [/秩/, /(?:^|[^A-Za-z])r\s*\(\s*[A-Z]/],
  trace: [/迹/, /(?:^|[^A-Za-z])tr\s*\(\s*[A-Z]/],
  eigenvalue: [/特征值/],
  scale_multiplication: [/[0-9A-Za-z)\]]\s*!/],
  floor: [/\\lfloor|\\lceil|\\rfloor|\\rceil/],
  abs: [/\|[^|\n]+\|/, /\\lvert|\\rvert|\\left\||\\right\|/],
  le: [/\\le(?![A-Za-z])/, /\\leq(?![A-Za-z])/, /\\leqslant(?![A-Za-z])/],
  ge: [/\\ge(?![A-Za-z])/, /\\geq(?![A-Za-z])/, /\\geqslant(?![A-Za-z])/],
  ne: [/\\ne(?![A-Za-z])/, /\\neq(?![A-Za-z])/],
  normal_distribution: [/N\s*\(\s*0\s*,\s*1\s*\)/, /正态分布/],
  uniform_distribution: [/U\s*\(\s*0\s*,\s*1\s*\)/, /均匀分布/],
  bernoulli_distribution: [/B\s*\(\s*1\s*,\s*p\s*\)/, /伯努利/],
  binomial_distribution: [/B\s*\(\s*n\s*,\s*p\s*\)/, /二项分布/],
  geometric_distribution: [/Ge\s*\(/, /几何分布/],
  poisson_distribution: [/泊松分布/],
  exponential_distribution: [/指数分布/],
  chi_square_distribution: [/\\chi(?![A-Za-z])/, /卡方分布/],
  rayleigh_distribution: [/瑞利分布/],
}

/**
 * 本地匹配题干中出现的已录入数学符号。
 * 优先精确匹配完整 LaTeX，其次按首个命令匹配（如 \sqrt{3} 命中 \sqrt{x}）；
 * 同一命令已有更精确的匹配时不再补充基础命令；结构类符号按 CODE_RULES 补充匹配。
 */
export function matchMathSymbolIds(content: string, symbols: FlatMathSymbol[]): number[] {
  const ids = new Set<number>()
  const formulaText = extractFormulaText(content)
  const text = normalizeTex(formulaText)

  const exact: Array<{ symbol: FlatMathSymbol; core: string }> = []
  const byCommand: FlatMathSymbol[] = []
  for (const symbol of symbols) {
    if (CODE_RULES[symbol.code]) continue
    const core = normalizeTex(symbol.name)
    // $e$ 这类单字符符号容易误匹配，只自动匹配 LaTeX 命令类符号。
    if (!core.startsWith('\\')) continue
    if (text.includes(core)) {
      exact.push({ symbol, core })
      continue
    }
    const command = commandOf(core)
    if (command && containsCommand(text, command)) {
      byCommand.push(symbol)
    }
  }

  // 精确匹配优先保留更长的公式，避免 \sin 与 \sin^{2} 同时命中。
  exact.sort((a, b) => b.core.length - a.core.length)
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

  for (const symbol of symbols) {
    const rules = CODE_RULES[symbol.code]
    if (!rules) continue
    if (symbol.code === 'sqrt' && /\\sqrt\s*\[/.test(content) && !/\\sqrt(?![A-Za-z])(?!\s*\[)/.test(content)) {
      continue
    }
    if (rules.some((rule) => rule.test(content))) {
      ids.add(symbol.id)
    }
  }
  return Array.from(ids)
}
