<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ElMessage } from 'element-plus'
import katex from 'katex'
import 'katex/dist/katex.min.css'

interface Snippet {
  label: string
  tex: string
  /** 插入后选中 tex 内的字符区间，方便直接改写占位内容 */
  select?: [number, number]
  display?: boolean
}

const props = withDefaults(
  defineProps<{
    modelValue: string
    rows?: number
    placeholder?: string
    /** compact 模式隐藏预览开关、提示与优化按钮，保留公式工具栏和实时预览。 */
    compact?: boolean
  }>(),
  {
    rows: 4,
    placeholder: '支持 LaTeX：行内公式写作 $...$，独立公式写作 $$...$$',
    compact: false
  }
)

const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>()

const inputRef = ref<any>()
const formulaRef = ref<any>()
const showPreview = ref(true)
const formulaVisible = ref(false)
const formulaDisplay = ref(false)
const formulaSource = ref('')

const value = computed({
  get: () => props.modelValue,
  set: (next: string) => emit('update:modelValue', next)
})

const QUICK_SNIPPETS: Snippet[] = [
  { label: '分数', tex: '\\frac{a}{b}', select: [6, 7] },
  { label: '根号', tex: '\\sqrt{x}', select: [6, 7] },
  { label: '上下标', tex: 'x_{i}^{2}' },
  { label: '积分', tex: '\\int_{a}^{b} f(x)\\,\\mathrm{d}x' },
  { label: '求和', tex: '\\sum_{i=1}^{n} a_i' },
  { label: '极限', tex: '\\lim_{x \\to 0}' }
]

const PALETTE: Snippet[] = [
  { label: '分数', tex: '\\frac{a}{b}' },
  { label: '根号', tex: '\\sqrt{x}' },
  { label: 'n 次根', tex: '\\sqrt[n]{x}' },
  { label: '上标', tex: '^{2}' },
  { label: '下标', tex: '_{n}' },
  { label: '积分', tex: '\\int_{a}^{b}' },
  { label: '二重积分', tex: '\\iint_{D}' },
  { label: '求和', tex: '\\sum_{i=1}^{n}' },
  { label: '连乘', tex: '\\prod_{i=1}^{n}' },
  { label: '极限', tex: '\\lim_{x \\to 0}' },
  { label: '导数', tex: '\\frac{\\mathrm{d}y}{\\mathrm{d}x}' },
  { label: '偏导', tex: '\\frac{\\partial z}{\\partial x}' },
  { label: '无穷', tex: '\\infty' },
  { label: '大于等于', tex: '\\ge' },
  { label: '小于等于', tex: '\\le' },
  { label: '不等于', tex: '\\ne' },
  { label: '乘号', tex: '\\times' },
  { label: '除号', tex: '\\div' },
  { label: '向量', tex: '\\vec{a}' },
  { label: '角度', tex: '\\angle ABC' },
  { label: '三角形', tex: '\\triangle ABC' },
  { label: '组合数', tex: '\\binom{n}{k}' },
  { label: '对数', tex: '\\log_{a} b' },
  { label: '矩阵', tex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { label: '分段函数', tex: '\\begin{cases} x, & x \\ge 0 \\\\ 0, & x < 0 \\end{cases}' },
  { label: '对齐推导', tex: '\\begin{aligned} a &= b + c \\\\ &= d \\end{aligned}' }
]

interface GreekLetter {
  symbol: string
  tex: string
  name: string
}

// 按钮直接显示希腊字符，中文名仅作为 title 提示，避免占用按钮空间。
const GREEK_LETTERS: GreekLetter[] = [
  { symbol: 'α', tex: '\\alpha', name: '阿尔法' },
  { symbol: 'β', tex: '\\beta', name: '贝塔' },
  { symbol: 'γ', tex: '\\gamma', name: '伽马' },
  { symbol: 'δ', tex: '\\delta', name: '德尔塔' },
  { symbol: 'ε', tex: '\\epsilon', name: '伊普西龙' },
  { symbol: 'ζ', tex: '\\zeta', name: '泽塔' },
  { symbol: 'η', tex: '\\eta', name: '伊塔' },
  { symbol: 'θ', tex: '\\theta', name: '西塔' },
  { symbol: 'ι', tex: '\\iota', name: '约塔' },
  { symbol: 'κ', tex: '\\kappa', name: '卡帕' },
  { symbol: 'λ', tex: '\\lambda', name: '兰布达' },
  { symbol: 'μ', tex: '\\mu', name: '缪' },
  { symbol: 'ν', tex: '\\nu', name: '纽' },
  { symbol: 'ξ', tex: '\\xi', name: '克西' },
  { symbol: 'ο', tex: '\\omicron', name: '奥密克戎' },
  { symbol: 'π', tex: '\\pi', name: '派' },
  { symbol: 'ρ', tex: '\\rho', name: '柔' },
  { symbol: 'σ', tex: '\\sigma', name: '西格玛' },
  { symbol: 'τ', tex: '\\tau', name: '陶' },
  { symbol: 'υ', tex: '\\upsilon', name: '宇普西龙' },
  { symbol: 'φ', tex: '\\varphi', name: '斐' },
  { symbol: 'χ', tex: '\\chi', name: '希' },
  { symbol: 'ψ', tex: '\\psi', name: '普西' },
  { symbol: 'ω', tex: '\\omega', name: '欧米伽' },
  { symbol: 'Γ', tex: '\\Gamma', name: '伽马（大写）' },
  { symbol: 'Δ', tex: '\\Delta', name: '德尔塔（大写）' },
  { symbol: 'Θ', tex: '\\Theta', name: '西塔（大写）' },
  { symbol: 'Λ', tex: '\\Lambda', name: '兰布达（大写）' },
  { symbol: 'Ξ', tex: '\\Xi', name: '克西（大写）' },
  { symbol: 'Π', tex: '\\Pi', name: '派（大写）' },
  { symbol: 'Σ', tex: '\\Sigma', name: '西格玛（大写）' },
  { symbol: 'Φ', tex: '\\Phi', name: '斐（大写）' },
  { symbol: 'Ψ', tex: '\\Psi', name: '普西（大写）' },
  { symbol: 'Ω', tex: '\\Omega', name: '欧米伽（大写）' }
]

function escapeHtml(text: string): string {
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

function renderMath(tex: string, display: boolean, throwOnError = false): string {
  try {
    return katex.renderToString(tex, { displayMode: display, throwOnError, strict: false })
  } catch {
    return escapeHtml(tex)
  }
}

/** 将题干按 $...$ / $$...$$ / \(...\) / \[...\] 分段，公式交给 KaTeX 渲染，其余文本转义后保留换行。 */
const contentPreview = computed(() => {
  const source = value.value
  if (!source.trim()) return '<span class="le-empty">预览区：输入的公式会实时渲染</span>'
  const pattern = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g
  let html = ''
  let cursor = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(source)) !== null) {
    html += escapeHtml(source.slice(cursor, match.index)).replace(/\n/g, '<br>')
    const display = match[1] !== undefined || match[2] !== undefined
    const tex = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? '').trim()
    html += renderMath(tex, display)
    cursor = match.index + match[0].length
  }
  html += escapeHtml(source.slice(cursor)).replace(/\n/g, '<br>')
  return html
})

const formulaPreview = computed(() => {
  const tex = formulaSource.value.trim()
  if (!tex) return '<span class="le-empty">公式预览</span>'
  const display = formulaDisplay.value
  try {
    return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: false })
  } catch {
    return escapeHtml(tex)
  }
})

function textareaOf(target: any): HTMLTextAreaElement | undefined {
  return target?.textarea || undefined
}

// “优化”时允许保留的标点：用户指定的常用中英文标点与公式符号
const ALLOWED_PUNCTUATION = new Set(`\\|~!@#$%^&*()_+-=[]{};':",./<>?，。/《》？：“”；‘「」【】、｜！～`)
// 英文字母、数字、空白、中文、希腊字母、数学运算符、上下标、几何图形及角度/分秒符号
const ALLOWED_CHAR =
  /[A-Za-z0-9\s]|\p{Script=Han}|\p{Script=Greek}|\p{Sm}|[\u00B0-\u00BE\u2032-\u2037\u2070-\u209F\u2100-\u214F\u2190-\u21FF\u25A0-\u25FF]/u

function isAllowedChar(ch: string): boolean {
  return ALLOWED_CHAR.test(ch) || ALLOWED_PUNCTUATION.has(ch)
}

/** 回车、制表符、全角空格等统一为单个空格，并删除英文/数字之间以外的空格 */
function normalizeSpaces(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/ +/g, (match: string, offset: number, source: string) => {
      const prev = source[offset - 1] ?? ''
      const next = source[offset + match.length] ?? ''
      // 仅保留英文或数字之间的空格（如 \angle ABC），其余空格视为无效
      return /[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(next) ? ' ' : ''
    })
    .trim()
}

/** 清理题干：删除英文字母、中文、数字、数学公式符号及常用标点以外的字符，并清理回车和无效空格 */
function optimizeStem() {
  const chars = Array.from(value.value)
  const kept = chars.filter(isAllowedChar)
  const cleaned = normalizeSpaces(kept.join(''))
  const removed = chars.length - Array.from(cleaned).length
  if (!removed) {
    ElMessage.info('题干已符合规范，无需优化')
    return
  }
  value.value = cleaned
  ElMessage.success(`已清理 ${removed} 个字符`)
}

async function insertIntoStem(snippet: Snippet) {
  const el = textareaOf(inputRef.value)
  const wrapped = snippet.display ? `\n$$\n${snippet.tex}\n$$\n` : `$${snippet.tex}$`
  const start = el?.selectionStart ?? value.value.length
  const end = el?.selectionEnd ?? start
  value.value = value.value.slice(0, start) + wrapped + value.value.slice(end)
  await nextTick()
  const base = start + wrapped.indexOf(snippet.tex)
  const caretFrom = snippet.select ? base + snippet.select[0] : base + snippet.tex.length
  const caretTo = snippet.select ? base + snippet.select[1] : caretFrom
  el?.focus()
  el?.setSelectionRange(caretFrom, caretTo)
}

async function insertIntoFormula(tex: string) {
  const el = textareaOf(formulaRef.value)
  const start = el?.selectionStart ?? formulaSource.value.length
  const end = el?.selectionEnd ?? start
  formulaSource.value = formulaSource.value.slice(0, start) + tex + formulaSource.value.slice(end)
  await nextTick()
  const caret = start + tex.length
  el?.focus()
  el?.setSelectionRange(caret, caret)
}

function openFormula() {
  formulaSource.value = ''
  formulaDisplay.value = false
  formulaVisible.value = true
}

async function applyFormula() {
  const tex = formulaSource.value.trim()
  if (!tex) {
    ElMessage.warning('请先输入公式')
    return
  }
  try {
    katex.renderToString(tex, { displayMode: formulaDisplay.value, throwOnError: true, strict: false })
  } catch (e: any) {
    ElMessage.error(e?.message || '公式语法有误')
    return
  }
  await insertIntoStem({ label: '', tex, display: formulaDisplay.value })
  formulaVisible.value = false
}
</script>

<template>
  <div class="latex-editor">
    <div class="le-toolbar">
      <el-button size="small" type="primary" plain @click="openFormula">公式编辑器</el-button>
      <el-button v-for="item in QUICK_SNIPPETS" :key="item.label" size="small" @click="insertIntoStem(item)">
        {{ item.label }}
      </el-button>
      <el-button v-if="!props.compact" size="small" :type="showPreview ? 'primary' : 'default'" plain @click="showPreview = !showPreview">
        {{ showPreview ? '隐藏预览' : '显示预览' }}
      </el-button>
      <el-button
        v-if="!props.compact"
        size="small"
        type="warning"
        plain
        title="删除英文字母、中文、数字、数学公式符号和常用标点以外的字符，并清理回车和无效空格"
        @click="optimizeStem"
      >
        优化
      </el-button>
    </div>
    <el-input ref="inputRef" v-model="value" type="textarea" :rows="rows" :placeholder="placeholder" />
    <div v-if="showPreview" class="le-preview" v-html="contentPreview" />
    <div v-if="!props.compact" class="le-hint">行内公式用 $...$，独立公式用 $$...$$，也可以点击工具栏快速插入常用公式。</div>

    <el-dialog v-model="formulaVisible" title="LaTeX 公式编辑器" width="600px" append-to-body>
      <div class="le-palette-title">常用符号</div>
      <div class="le-palette">
        <el-button v-for="item in PALETTE" :key="item.label" size="small" @click="insertIntoFormula(item.tex)">
          {{ item.label }}
        </el-button>
      </div>
      <div class="le-palette-title">希腊字母</div>
      <div class="le-palette le-palette--greek">
        <el-button
          v-for="item in GREEK_LETTERS"
          :key="item.tex"
          size="small"
          :title="`${item.name} ${item.tex}`"
          @click="insertIntoFormula(item.tex)"
        >
          <span class="le-greek">{{ item.symbol }}</span>
        </el-button>
      </div>
      <el-input
        ref="formulaRef"
        v-model="formulaSource"
        type="textarea"
        :rows="3"
        placeholder="例如 \frac{-b \pm \sqrt{b^2-4ac}}{2a}"
      />
      <div class="le-preview le-preview--formula" v-html="formulaPreview" />
      <el-checkbox v-model="formulaDisplay" class="le-block">独立公式（$$...$$）</el-checkbox>
      <template #footer>
        <el-button @click="formulaVisible = false">取消</el-button>
        <el-button type="primary" @click="applyFormula">{{ props.compact ? '插入' : '插入到题干' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.latex-editor {
  width: 100%;
}
.le-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.le-toolbar :deep(.el-button + .el-button),
.le-palette :deep(.el-button + .el-button) {
  margin-left: 0;
}
.le-preview {
  margin-top: 8px;
  padding: 10px 12px;
  min-height: 40px;
  line-height: 1.9;
  border: 1px dashed var(--el-border-color);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
  overflow-x: auto;
}
.le-preview :deep(.katex-display) {
  margin: 8px 0;
}
.le-preview--formula {
  min-height: 60px;
  margin-top: 10px;
}
.le-preview :deep(.le-empty) {
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}
.le-hint {
  margin-top: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.le-palette {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 160px;
  margin-bottom: 10px;
  overflow-y: auto;
}
.le-palette-title {
  margin-bottom: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.le-palette--greek :deep(.el-button) {
  min-width: 34px;
  padding: 5px 8px;
}
.le-greek {
  font-family: 'Times New Roman', 'Symbol', serif;
  font-size: 16px;
  line-height: 1;
}
.le-block {
  margin-top: 10px;
}
</style>
