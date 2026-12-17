<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'
import { uploadMedia, uploadVideo } from '../media'
import LatexEditor from '../components/LatexEditor.vue'
import LatexText from '../components/LatexText.vue'
import { flattenMathSymbols, loadMathSymbols, matchMathSymbolIds } from '../utils/mathSymbols'

const loading = ref(false)
const router = useRouter()
const list = ref<any[]>([])
const total = ref(0)
const query = reactive({
  page: 1,
  pageSize: 20,
  keyword: '',
  status: '',
  access: '',
  ownerType: '',
  visibility: '',
  reviewStatus: '',
  chapterTagId: undefined as number | undefined
})

const examSubjects = ref<any[]>([])
const subjectList = ref<any[]>([])
const chapters = ref<any[]>([])
const knowledgePoints = ref<any[]>([])
const symbols = ref<any[]>([])

const subjectName = computed(() => new Map(subjectList.value.map((item) => [item.id, item.name])))
const chapterName = computed(() => new Map(chapters.value.map((item) => [item.id, item.name])))

const examTags = computed(() => examSubjects.value.map((item) => ({ id: item.id, label: item.name })))
const chapterTags = computed(() =>
  chapters.value.map((item) => ({
    id: item.id,
    label: `${subjectName.value.get(item.subjectId) || ''} / ${item.name}`
  }))
)
const knowledgeTags = computed(() =>
  knowledgePoints.value.map((item) => ({
    id: item.id,
    label: `${chapterName.value.get(item.chapterId) || ''} / ${item.name}`
  }))
)
/** 基础符号与其变体都可被题目引用，变体标签带上级符号名，按符号分类分组展示。 */
const symbolTags = computed(() => {
  const groups = new Map<string, Array<{ id: number; label: string }>>()
  for (const base of symbols.value) {
    const groupName = base.categoryName || '未分类'
    if (!groups.has(groupName)) groups.set(groupName, [])
    const options = groups.get(groupName)!
    options.push({ id: base.id, label: base.name })
    for (const variant of base.children || []) {
      options.push({ id: variant.id, label: `${base.name} / ${variant.name}` })
    }
  }
  return Array.from(groups.entries()).map(([label, options]) => ({ label, options }))
})

/** 自动匹配过程中用户手动取消的符号，避免再次被加回。 */
const manualRemovedSymbolIds = ref<Set<number>>(new Set())
let autoMatchTimer: ReturnType<typeof setTimeout> | undefined

const dialogVisible = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const uploading = ref(false)
const uploadingVideo = ref(false)
const form = reactive<any>({
  type: '计算题',
  stem: '',
  options: [],
  images: [],
  difficulty: 'medium',
  isRealExam: 0,
  year: 0,
  access: 'free',
  trialSeconds: 0,
  priceFen: 0,
  visibility: 'public',
  reviewStatus: 'approved',
  status: 'draft',
  sort: 0,
  examTagId: 0,
  chapterTagId: 0,
  questionNo: 0,
  symbolIds: [],
  knowledgePointIds: []
})

/** 扫描题干与选项中的 LaTeX 公式，自动勾选已录入的数学符号。 */
function autoMatchSymbols() {
  const content = [form.stem, ...(form.options || []).map((option: any) => option.text || '')].join('\n')
  const matched = matchMathSymbolIds(content, flattenMathSymbols(symbols.value))
  const current = new Set<number>(form.symbolIds || [])
  for (const id of matched) {
    if (!manualRemovedSymbolIds.value.has(id)) {
      current.add(id)
    }
  }
  form.symbolIds = Array.from(current)
}

function scheduleAutoMatchSymbols() {
  if (!dialogVisible.value) return
  if (autoMatchTimer) clearTimeout(autoMatchTimer)
  autoMatchTimer = setTimeout(autoMatchSymbols, 400)
}

/** 每次新建/编辑前确认数学符号缓存是最新的（标签页新增后会失效）。 */
async function refreshSymbols() {
  try {
    symbols.value = await loadMathSymbols()
  } catch (error) {
    console.warn('[questions] load math symbols failed', error)
  }
}

watch(
  () => [form.stem, ...(form.options || []).map((option: any) => option.text || '')],
  () => scheduleAutoMatchSymbols(),
  { deep: true }
)

// 用户手动取消的符号记录下来，后续自动匹配不再加回。
watch(
  () => form.symbolIds,
  (next: number[], prev: number[]) => {
    const nextSet = new Set(next || [])
    for (const id of prev || []) {
      if (!nextSet.has(id)) {
        manualRemovedSymbolIds.value.add(id)
      }
    }
  },
  { deep: true }
)

const solutionVisible = ref(false)
const solutionLoading = ref(false)
const solutions = ref<any[]>([])
const activeQuestion = ref<any>(null)
const solutionFormVisible = ref(false)
const solutionSaving = ref(false)
const editingSolutionId = ref<number | null>(null)
const solutionForm = reactive<any>({
  type: 'formula',
  title: '',
  answer: '',
  content: '',
  assets: [],
  mediaUrl: '',
  coverUrl: '',
  durationSeconds: 0,
  sort: 0,
  status: 'draft'
})
const assetsText = ref('')

/** 题解预览：按 C 端展示方式渲染当前题解内容。 */
const solutionPreviewVisible = ref(false)
const solutionPreview = ref<any | null>(null)
/** 多页笔记题解当前展示的图片下标。 */
const solutionPreviewImageIndex = ref(0)
const solutionPreviewImages = computed(() =>
  ((solutionPreview.value?.assets || []) as string[]).filter((url) => !/\.pdf(\?|#|$)/i.test(url))
)
const solutionPreviewFiles = computed(() =>
  ((solutionPreview.value?.assets || []) as string[]).filter((url) => /\.pdf(\?|#|$)/i.test(url))
)

/** 保存题目/题解后弹出的未处理报错，由管理员手动勾选本次修复关联的记录。 */
const reportVisible = ref(false)
const reportSaving = ref(false)
const reportList = ref<any[]>([])
const reportSelected = ref<number[]>([])
const reportTarget = ref<{ type: 'question' | 'solution'; id: number } | null>(null)

function reportTime(value: number): string {
  return new Date(value * 1000).toLocaleString()
}

async function promptPendingReports(questionId: number, targetType: 'question' | 'solution', targetId: number) {
  try {
    const resp = await api.get('/api/v1/admin/question-reports', {
      page: 1,
      pageSize: 50,
      status: 'pending',
      questionId
    })
    const rows = resp.list || []
    if (!rows.length) return
    reportTarget.value = { type: targetType, id: targetId }
    reportList.value = rows
    reportSelected.value = rows.map((row: any) => row.id)
    reportVisible.value = true
  } catch (error) {
    console.warn('[questions] load pending reports failed', error)
  }
}

async function confirmResolveReports() {
  if (!reportTarget.value) return
  if (!reportSelected.value.length) {
    ElMessage.warning('请至少选择一条本次修复关联的报错')
    return
  }
  reportSaving.value = true
  try {
    await api.post('/api/v1/admin/question-reports/handle', {
      ids: reportSelected.value,
      action: 'resolve',
      targetType: reportTarget.value.type,
      targetId: reportTarget.value.id
    })
    ElMessage.success(`已关联 ${reportSelected.value.length} 条报错`)
    reportVisible.value = false
  } catch (e: any) {
    ElMessage.error(e.message || '关联报错失败')
  } finally {
    reportSaving.value = false
  }
}

const aliasVisible = ref(false)
const aliasLoading = ref(false)
const aliasList = ref<any[]>([])
const aliasQuestion = ref<any>(null)
const aliasSaving = ref(false)
const aliasEditingId = ref<number | null>(null)
const aliasForm = reactive({ aliasText: '' })

const STATUS_TEXT: Record<string, string> = { draft: '草稿', published: '已发布', disabled: '已下架' }
const ALIAS_SOURCE_TEXT: Record<string, string> = {
  stem: '原题干',
  stem_plain: '去公式题干',
  manual: '手动'
}
const REVIEW_TEXT: Record<string, string> = { pending: '待审核', approved: '已通过', rejected: '已驳回' }
const SOLUTION_TYPE_TEXT: Record<string, string> = {
  formula: '公式',
  note: '笔记',
  video: '视频'
}

function textOf(map: Record<string, string>, key: string): string {
  return map[key] || key || '-'
}

/** 题解类型去重后的展示文案，例如 formula+note 显示为「公式、笔记」。 */
function solutionLabels(types: string[] | undefined): string[] {
  const labels: string[] = []
  for (const type of types || []) {
    const label = textOf(SOLUTION_TYPE_TEXT, type)
    if (!labels.includes(label)) labels.push(label)
  }
  return labels
}

/**
 * 高结构公式（矩阵、行列式、分段函数、大括号、分式、根号、大型运算符）渲染后高度会超过两行，
 * 列表里对这类题干不做行数截断，避免字形被裁掉。
 */
const TALL_LATEX_PATTERN =
  /\\begin\{|\\left|\\right|\\frac|\\dfrac|\\tfrac|\\cfrac|\\binom|\\genfrac|\\sqrt|\\sum|\\prod|\\int|\\lim|\\substack|\\stackrel|\\overset|\\underset|\\overline|\\underline/

function hasTallLatex(stem: string | undefined): boolean {
  return !!stem && TALL_LATEX_PATTERN.test(stem)
}

/** 题解在管理端的三种形态：公式（图文）、笔记（图片/PDF）、视频。 */
const solutionKinds = [
  { value: 'formula', label: '公式' },
  { value: 'note', label: '笔记' },
  { value: 'video', label: '视频' }
] as const
const solutionKind = ref<'formula' | 'note' | 'video'>('formula')

/** el-upload 的 on-change 回调参数是 UploadFile，真实文件在 raw 上。 */
function pickFile(event: any): File | null {
  return event?.raw || event?.target?.files?.[0] || event?.file || null
}

async function load() {
  loading.value = true
  try {
    const data = await api.get('/api/v1/admin/questions', {
      ...query,
      chapterTagId: query.chapterTagId || undefined
    })
    list.value = data.list || []
    total.value = data.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载题目失败')
  } finally {
    loading.value = false
  }
}

async function loadMeta() {
  try {
    const [exam, subject, chapter, point, symbol] = await Promise.all([
      api.get('/api/v1/admin/exam-subjects'),
      api.get('/api/v1/admin/subjects'),
      api.get('/api/v1/admin/chapters'),
      api.get('/api/v1/admin/knowledge-points'),
      loadMathSymbols()
    ])
    examSubjects.value = exam || []
    subjectList.value = subject || []
    chapters.value = chapter || []
    knowledgePoints.value = point || []
    symbols.value = symbol || []
  } catch {
    // 元数据失败不阻塞主流程
  }
}

function resetForm() {
  editingId.value = null
  manualRemovedSymbolIds.value.clear()
  Object.assign(form, {
    type: '计算题',
    stem: '',
    options: [],
    images: [],
    difficulty: 'medium',
    isRealExam: 0,
    year: 0,
    access: 'free',
    trialSeconds: 0,
    priceFen: 0,
    visibility: 'public',
    reviewStatus: 'approved',
    status: 'draft',
    sort: 0,
    examTagId: 0,
    chapterTagId: 0,
    questionNo: 0,
    symbolIds: [],
    knowledgePointIds: []
  })
}

async function openCreate() {
  resetForm()
  await refreshSymbols()
  dialogVisible.value = true
  // 新增题目默认选中考试科目「数学一」，未配置时保持为空
  const defaultExam = examSubjects.value.find((item) => String(item.name || '').includes('数学一'))
  if (defaultExam) form.examTagId = defaultExam.id
  const chapterTagId = query.chapterTagId
  if (!chapterTagId) return
  form.chapterTagId = chapterTagId
  await fillNextQuestionNo(chapterTagId)
}

/** 新增时按筛选章节预填题号：取该章节最大题号 +1。 */
async function fillNextQuestionNo(chapterTagId: number) {
  try {
    const data = await api.get('/api/v1/admin/questions/next-no', { chapterTagId })
    form.questionNo = data.questionNo || 1
  } catch {
    // 预填失败不阻塞新增，用户可手动填写题号
  }
}

async function openEdit(row: any) {
  resetForm()
  await refreshSymbols()
  try {
    const detail = await api.get(`/api/v1/admin/questions/${row.id}`)
    editingId.value = row.id
    Object.assign(form, {
      type: detail.type || '单选题',
      stem: detail.stem || '',
      options: detail.options || [],
      images: detail.images || [],
      difficulty: detail.difficulty || 'medium',
      isRealExam: detail.isRealExam || 0,
      year: detail.year || 0,
      access: detail.access || 'free',
      trialSeconds: detail.trialSeconds || 0,
      priceFen: detail.priceFen || 0,
      visibility: detail.visibility || 'public',
      reviewStatus: detail.reviewStatus || 'approved',
      status: detail.status || 'draft',
      sort: detail.sort || 0,
      examTagId: detail.examTagId || 0,
      chapterTagId: detail.chapterTagId || 0,
      questionNo: detail.questionNo || 0,
      symbolIds: detail.symbolIds || [],
      knowledgePointIds: detail.knowledgePointIds || []
    })
    autoMatchSymbols()
    dialogVisible.value = true
  } catch (e: any) {
    ElMessage.error(e.message || '加载题目详情失败')
  }
}

function addOption() {
  const key = String.fromCharCode(65 + form.options.length)
  form.options.push({ key, text: '' })
}

function removeOption(index: number) {
  form.options.splice(index, 1)
}

/** 选择题类型，选中后默认生成 A~D 四个选项。 */
const CHOICE_TYPES = ['单选题', '多选题', '选择题']

function fillDefaultOptions() {
  if (editingId.value || !CHOICE_TYPES.includes(form.type) || form.options.length) return
  form.options = ['A', 'B', 'C', 'D'].map((key) => ({ key, text: '' }))
}

/** 题干中的选项标记：行首或空白后的 A./B./C./D.（含全角点与顿号）。 */
const OPTION_LABEL_PATTERN = /(?:^|[\s])([ABCD])[.．、]/g

interface StemOption {
  key: string
  text: string
}

/** 同时出现 A~D 标记时，取每个字母最后一次匹配，把末尾这段整块解析成选项。 */
function extractOptionsFromStem(stem: string): { stem: string; options: StemOption[] } | null {
  const marks: Array<{ key: string; start: number; end: number }> = []
  for (const match of stem.matchAll(OPTION_LABEL_PATTERN)) {
    const offset = match.index || 0
    // match[0] 可能带前导空白，标签实际起始位置按末尾「字母 + 标点」两位推算
    marks.push({ key: match[1], start: offset + match[0].length - 2, end: offset + match[0].length })
  }
  const last: Record<string, { start: number; end: number }> = {}
  for (const mark of marks) {
    last[mark.key] = mark
  }
  const order = ['A', 'B', 'C', 'D']
  if (order.some((key) => !last[key])) return null
  // 四个最后匹配必须按 A→B→C→D 顺序出现，否则视为题干中的普通引用
  for (let i = 1; i < order.length; i += 1) {
    if (last[order[i - 1]].start >= last[order[i]].start) return null
  }
  const options: StemOption[] = []
  for (let i = 0; i < order.length; i += 1) {
    const key = order[i]
    const from = last[key].end
    const to = i + 1 < order.length ? last[order[i + 1]].start : stem.length
    const text = stem.slice(from, to).trim()
    if (!text) return null
    options.push({ key, text })
  }
  return { stem: stem.slice(0, last.A.start).trim(), options }
}

let extractOptionTimer: ReturnType<typeof setTimeout> | undefined

/** 输入题干时延迟解析，避免每敲一个字就搬运选项。 */
function scheduleExtractOptions() {
  if (editingId.value || !dialogVisible.value) return
  if (extractOptionTimer) clearTimeout(extractOptionTimer)
  extractOptionTimer = setTimeout(() => {
    if (editingId.value || !dialogVisible.value) return
    const parsed = extractOptionsFromStem(form.stem || '')
    if (!parsed) return
    form.stem = parsed.stem
    form.options = parsed.options
  }, 500)
}

watch(
  () => form.type,
  () => {
    if (!dialogVisible.value) return
    fillDefaultOptions()
  }
)

watch(
  () => form.stem,
  () => scheduleExtractOptions()
)

function onAccessChange(value: string) {
  if (value === 'free') {
    form.trialSeconds = 0
    form.priceFen = 0
  }
}

async function uploadFile(file: File): Promise<any> {
  return uploadMedia(file)
}

async function uploadQuestionImage(event: any) {
  const file = pickFile(event)
  if (!file) return
  uploading.value = true
  try {
    const resp = await uploadFile(file)
    if (resp?.url) {
      form.images.push(resp.url)
    }
    ElMessage.success('上传成功')
  } catch (e: any) {
    ElMessage.error(e.message || '上传失败')
  } finally {
    uploading.value = false
  }
}

async function save() {
  if (!form.stem.trim()) {
    ElMessage.warning('请填写题干')
    return
  }
  if (!form.chapterTagId) {
    ElMessage.warning('请选择章节')
    return
  }
  if (!form.questionNo || form.questionNo <= 0) {
    ElMessage.warning('请填写题号')
    return
  }
  saving.value = true
  const savedId = editingId.value
  try {
    const payload = { ...form }
    delete payload.tagIds
    if (editingId.value) {
      await api.put(`/api/v1/admin/questions/${editingId.value}`, payload)
    } else {
      await api.post('/api/v1/admin/questions', payload)
    }
    ElMessage.success('保存成功')
    dialogVisible.value = false
    await load()
    if (savedId) {
      await promptPendingReports(savedId, 'question', savedId)
    }
  } catch (e: any) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function remove(row: any) {
  try {
    await ElMessageBox.confirm(`确认删除题目 #${row.id}？`, '提示', { type: 'warning' })
    await api.delete(`/api/v1/admin/questions/${row.id}`)
    ElMessage.success('已删除')
    await load()
  } catch {
    // 取消或失败
  }
}

async function changeStatus(row: any, status: string) {
  try {
    await api.post(`/api/v1/admin/questions/${row.id}/status`, { status })
    row.status = status
    ElMessage.success('状态已更新')
  } catch (e: any) {
    ElMessage.error(e.message || '更新失败')
  }
}

async function openSolutions(row: any) {
  activeQuestion.value = row
  solutionVisible.value = true
  await loadSolutions()
}

/** 跳转到用户题解审核页，按当前题筛选已通过的用户题解。 */
function openUserSolutions(row: any) {
  router.push({ path: '/user-solutions', query: { questionId: String(row.id), reviewStatus: 'approved' } })
}

async function loadSolutions() {
  if (!activeQuestion.value) return
  solutionLoading.value = true
  try {
    solutions.value = (await api.get(`/api/v1/admin/questions/${activeQuestion.value.id}/solutions`)) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载题解失败')
  } finally {
    solutionLoading.value = false
  }
}

function resetSolutionForm() {
  editingSolutionId.value = null
  solutionKind.value = 'formula'
  Object.assign(solutionForm, {
    type: 'formula',
    title: '',
    answer: '',
    content: '',
    assets: [],
    mediaUrl: '',
    coverUrl: '',
    durationSeconds: 0,
    sort: 0,
    status: 'draft'
  })
  assetsText.value = ''
}

function openSolutionCreate() {
  resetSolutionForm()
  solutionFormVisible.value = true
}

function openSolutionEdit(row: any) {
  editingSolutionId.value = row.id
  solutionKind.value = row.type
  Object.assign(solutionForm, {
    type: row.type,
    title: row.title || '',
    answer: row.answer || '',
    content: row.content || '',
    assets: row.assets || [],
    mediaUrl: row.mediaUrl || '',
    coverUrl: row.coverUrl || '',
    durationSeconds: row.durationSeconds || 0,
    sort: row.sort || 0,
    status: row.status || 'draft'
  })
  assetsText.value = (row.assets || []).join('\n')
  solutionFormVisible.value = true
}

function openSolutionPreview(row: any) {
  solutionPreview.value = row
  solutionPreviewImageIndex.value = 0
  solutionPreviewVisible.value = true
}

/** 多页笔记题解左右切换，首尾循环。 */
function switchSolutionPreviewImage(step: number) {
  const total = solutionPreviewImages.value.length
  if (total <= 1) {
    return
  }
  solutionPreviewImageIndex.value = (solutionPreviewImageIndex.value + step + total) % total
}

async function uploadSolutionAsset(event: any) {
  const file = pickFile(event)
  if (!file) return
  try {
    const resp = await uploadFile(file)
    if (resp?.url) {
      solutionForm.assets.push(resp.url)
      assetsText.value = solutionForm.assets.join('\n')
    }
  } catch (e: any) {
    ElMessage.error(e.message || '上传失败')
  }
}

async function uploadSolutionVideo(event: any) {
  const file = pickFile(event)
  if (!file) return
  uploadingVideo.value = true
  try {
    const resp = await uploadVideo(file)
    if (resp?.url) {
      solutionForm.mediaUrl = resp.url
    }
    ElMessage.success('视频上传成功')
  } catch (e: any) {
    ElMessage.error(e.message || '视频上传失败')
  } finally {
    uploadingVideo.value = false
  }
}

async function saveSolution() {
  if (!activeQuestion.value) return
  const assets = assetsText.value.split('\n').map((s) => s.trim()).filter(Boolean)
  solutionForm.assets = assets
  if (solutionKind.value === 'formula') {
    solutionForm.type = 'formula'
    solutionForm.mediaUrl = ''
  } else if (solutionKind.value === 'video') {
    solutionForm.type = 'video'
    if (!solutionForm.mediaUrl.trim()) {
      ElMessage.warning('请填写视频地址或上传视频')
      return
    }
  } else {
    if (!assets.length && !solutionForm.mediaUrl.trim()) {
      ElMessage.warning('请上传笔记图片/PDF，或填写对应 COS 地址')
      return
    }
    const pdfs = assets.filter((url) => /\.pdf(\?|#|$)/i.test(url))
    if (pdfs.length) {
      if (assets.length > 1) {
        ElMessage.warning('PDF 笔记只能上传一个文件')
        return
      }
      solutionForm.type = 'note'
      solutionForm.mediaUrl = pdfs[0]
      solutionForm.assets = []
      assetsText.value = ''
    } else {
      solutionForm.type = 'note'
      solutionForm.mediaUrl = assets[0] || solutionForm.mediaUrl.trim()
    }
  }
  solutionSaving.value = true
  const savedSolutionId = editingSolutionId.value
  try {
    if (editingSolutionId.value) {
      await api.put(`/api/v1/admin/solutions/${editingSolutionId.value}`, solutionForm)
    } else {
      await api.post(`/api/v1/admin/questions/${activeQuestion.value.id}/solutions`, solutionForm)
    }
    ElMessage.success('题解已保存')
    solutionFormVisible.value = false
    await loadSolutions()
    await load()
    if (savedSolutionId) {
      await promptPendingReports(activeQuestion.value.id, 'solution', savedSolutionId)
    }
  } catch (e: any) {
    ElMessage.error(e.message || '保存题解失败')
  } finally {
    solutionSaving.value = false
  }
}

async function changeSolutionStatus(row: any, status: string) {
  try {
    await api.post(`/api/v1/admin/solutions/${row.id}/status`, { status })
    row.status = status
    ElMessage.success('题解状态已更新')
  } catch (e: any) {
    ElMessage.error(e.message || '更新失败')
  }
}

async function removeSolution(row: any) {
  try {
    await ElMessageBox.confirm('确认删除该题解？绑定文件会一并清理。', '提示', { type: 'warning' })
    await api.delete(`/api/v1/admin/solutions/${row.id}`)
    if (editingSolutionId.value === row.id) {
      resetSolutionForm()
      solutionFormVisible.value = false
    }
    ElMessage.success('已删除')
    await loadSolutions()
    await load()
  } catch {
    // 取消或失败
  }
}

async function openAliases(row: any) {
  aliasQuestion.value = row
  aliasEditingId.value = null
  aliasForm.aliasText = ''
  aliasVisible.value = true
  await loadAliases()
}

async function loadAliases() {
  if (!aliasQuestion.value) return
  aliasLoading.value = true
  try {
    aliasList.value = (await api.get(`/api/v1/admin/questions/${aliasQuestion.value.id}/aliases`)) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载别名失败')
  } finally {
    aliasLoading.value = false
  }
}

async function submitAlias() {
  if (!aliasQuestion.value) return
  const text = aliasForm.aliasText.trim()
  if (!text) {
    ElMessage.warning('请输入别名')
    return
  }
  aliasSaving.value = true
  try {
    if (aliasEditingId.value) {
      await api.put(`/api/v1/admin/aliases/${aliasEditingId.value}`, { aliasText: text })
      aliasEditingId.value = null
    } else {
      await api.post(`/api/v1/admin/questions/${aliasQuestion.value.id}/aliases`, { aliasText: text })
    }
    aliasForm.aliasText = ''
    ElMessage.success('别名已保存')
    await loadAliases()
  } catch (e: any) {
    ElMessage.error(e.message || '保存别名失败')
  } finally {
    aliasSaving.value = false
  }
}

function startEditAlias(row: any) {
  if (!row.editable) return
  aliasEditingId.value = row.id
  aliasForm.aliasText = row.aliasText || ''
}

function cancelEditAlias() {
  aliasEditingId.value = null
  aliasForm.aliasText = ''
}

async function removeAlias(row: any) {
  try {
    await ElMessageBox.confirm(`确认删除别名「${row.aliasText}」？`, '提示', { type: 'warning' })
    await api.delete(`/api/v1/admin/aliases/${row.id}`)
    ElMessage.success('已删除')
    if (aliasEditingId.value === row.id) cancelEditAlias()
    await loadAliases()
  } catch {
    // 取消或失败
  }
}

onMounted(() => {
  load()
  loadMeta()
})
</script>

<template>
  <el-card>
    <div class="toolbar">
      <el-input v-model="query.keyword" placeholder="题干关键词" clearable style="width: 200px" />
      <el-select v-model="query.chapterTagId" placeholder="章节" clearable filterable style="width: 220px">
        <el-option v-for="tag in chapterTags" :key="tag.id" :label="tag.label" :value="tag.id" />
      </el-select>
      <el-select v-model="query.status" placeholder="状态" clearable style="width: 130px">
        <el-option label="草稿" value="draft" />
        <el-option label="已发布" value="published" />
        <el-option label="已下架" value="disabled" />
      </el-select>
      <el-select v-model="query.access" placeholder="权限" clearable style="width: 120px">
        <el-option label="免费" value="free" />
        <el-option label="会员" value="member" />
      </el-select>
      <el-select v-model="query.ownerType" placeholder="来源" clearable style="width: 130px">
        <el-option label="管理端" value="admin" />
        <el-option label="用户上传" value="user" />
      </el-select>
      <el-select v-model="query.visibility" placeholder="可见性" clearable style="width: 130px">
        <el-option label="公开" value="public" />
        <el-option label="私有" value="private" />
      </el-select>
      <el-select v-model="query.reviewStatus" placeholder="审核" clearable style="width: 130px">
        <el-option label="待审核" value="pending" />
        <el-option label="通过" value="approved" />
        <el-option label="驳回" value="rejected" />
      </el-select>
      <el-button type="primary" @click="query.page = 1; load()">查询</el-button>
      <el-button type="success" @click="openCreate">新增题目</el-button>
    </div>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column prop="questionNo" label="题号" width="70" />
      <el-table-column label="题干" min-width="240">
        <template #default="{ row }">
          <div class="stem-preview" :class="{ 'stem-preview--rich': hasTallLatex(row.stem) }">
            <LatexText :text="row.stem" />
          </div>
        </template>
      </el-table-column>
      <el-table-column label="来源" width="100">
        <template #default="{ row }">
          <el-tag :type="row.ownerType === 'user' ? 'warning' : 'info'">{{ row.ownerType === 'user' ? '用户上传' : '管理端' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="可见性" width="90">
        <template #default="{ row }">{{ row.visibility === 'private' ? '私有' : '公开' }}</template>
      </el-table-column>
      <el-table-column label="权限" width="90">
        <template #default="{ row }">
          <el-tag :type="row.access === 'member' ? 'warning' : 'success'">{{ row.access === 'member' ? '会员' : '免费' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="试看" width="80">
        <template #default="{ row }">{{ row.trialSeconds ? `${row.trialSeconds}s` : '-' }}</template>
      </el-table-column>
      <el-table-column label="题解" width="170">
        <template #default="{ row }">
          <template v-if="row.solutionTypes?.length">
            <el-tag v-for="label in solutionLabels(row.solutionTypes)" :key="label" size="small" class="solution-tag">{{ label }}</el-tag>
          </template>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.status === 'published' ? 'success' : row.status === 'draft' ? 'info' : 'danger'">{{ textOf(STATUS_TEXT, row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="审核" width="90">
        <template #default="{ row }">{{ textOf(REVIEW_TEXT, row.reviewStatus) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="390" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link type="warning" @click="openSolutions(row)">题解</el-button>
          <el-button link type="success" @click="openUserSolutions(row)">用户题解</el-button>
          <el-button link type="primary" @click="openAliases(row)">别名</el-button>
          <el-button v-if="row.status !== 'published'" link type="success" @click="changeStatus(row, 'published')">发布</el-button>
          <el-button v-else link type="warning" @click="changeStatus(row, 'disabled')">下架</el-button>
          <el-button link type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      class="pager"
      layout="total, prev, pager, next, sizes"
      :total="total"
      v-model:current-page="query.page"
      v-model:page-size="query.pageSize"
      :page-sizes="[10, 20, 50]"
      @current-change="load"
      @size-change="load"
    />

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑题目' : '新增题目'" width="760px">
      <el-form label-width="90px">
        <el-form-item label="题型">
          <el-select v-model="form.type" filterable allow-create default-first-option style="width: 200px">
            <el-option label="单选题" value="单选题" />
            <el-option label="多选题" value="多选题" />
            <el-option label="判断题" value="判断题" />
            <el-option label="计算题" value="计算题" />
            <el-option label="证明题" value="证明题" />
          </el-select>
        </el-form-item>
        <el-form-item label="题干">
          <LatexEditor v-model="form.stem" :rows="3" />
        </el-form-item>
        <el-form-item label="题干图片">
          <div class="assets">
            <div v-for="(url, idx) in form.images" :key="url" class="asset-row">
              <el-input v-model="form.images[idx]" />
              <el-button link type="danger" @click="form.images.splice(idx, 1)">删除</el-button>
            </div>
            <el-upload :show-file-list="false" :auto-upload="false" :on-change="uploadQuestionImage">
              <el-button link type="primary" :loading="uploading">+ 上传图片</el-button>
            </el-upload>
          </div>
        </el-form-item>
        <el-form-item label="选项">
          <div class="options">
            <div v-for="(opt, idx) in form.options" :key="idx" class="option-row">
              <el-input v-model="opt.key" style="width: 70px" placeholder="键" />
              <div class="option-editor">
                <LatexEditor v-model="opt.text" :rows="2" compact placeholder="选项内容，支持 LaTeX：行内公式用 $...$" />
              </div>
              <el-button link type="danger" @click="removeOption(idx)">删除</el-button>
            </div>
            <el-button link type="primary" @click="addOption">+ 添加选项</el-button>
          </div>
        </el-form-item>
        <el-form-item label="难度">
          <el-select v-model="form.difficulty" style="width: 150px">
            <el-option label="简单" value="easy" />
            <el-option label="中等" value="medium" />
            <el-option label="困难" value="hard" />
          </el-select>
        </el-form-item>
        <el-form-item label="权限">
          <el-select v-model="form.access" style="width: 150px" @change="onAccessChange">
            <el-option label="免费" value="free" />
            <el-option label="会员" value="member" />
          </el-select>
        </el-form-item>
        <el-form-item label="试看时长">
          <el-input-number
            v-model="form.trialSeconds"
            :min="0"
            :max="1800"
            :step="30"
            :disabled="form.access === 'free'"
            style="width: 150px"
          />
          <span class="form-hint">秒，0 表示不可试看，仅会员题可设置</span>
        </el-form-item>
        <el-form-item label="单题价格">
          <el-input-number
            v-model="form.priceFen"
            :min="0"
            :max="1000000"
            :step="100"
            :disabled="form.access === 'free'"
            style="width: 150px"
          />
          <span class="form-hint">分；0 表示默认 100 分（1 元），仅会员题可设置</span>
        </el-form-item>
        <el-form-item label="可见性">
          <el-select v-model="form.visibility" style="width: 150px">
            <el-option label="公开" value="public" />
            <el-option label="私有" value="private" />
          </el-select>
        </el-form-item>
        <el-form-item label="审核">
          <el-select v-model="form.reviewStatus" style="width: 150px">
            <el-option label="待审核" value="pending" />
            <el-option label="通过" value="approved" />
            <el-option label="驳回" value="rejected" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status" style="width: 150px">
            <el-option label="草稿" value="draft" />
            <el-option label="已发布" value="published" />
            <el-option label="已下架" value="disabled" />
          </el-select>
        </el-form-item>
        <el-form-item label="考试科目">
          <el-select v-model="form.examTagId" clearable filterable placeholder="单选" style="width: 240px">
            <el-option v-for="tag in examTags" :key="tag.id" :label="tag.label" :value="tag.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="章节">
          <el-select v-model="form.chapterTagId" clearable filterable placeholder="单选" style="width: 100%">
            <el-option v-for="tag in chapterTags" :key="tag.id" :label="tag.label" :value="tag.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="题号">
          <el-input-number v-model="form.questionNo" :min="1" :precision="0" controls-position="right" style="width: 100%" />
        </el-form-item>
        <el-form-item label="数学符号">
          <div style="width: 100%">
            <el-select v-model="form.symbolIds" multiple filterable placeholder="可多选" style="width: 100%">
              <el-option-group v-for="group in symbolTags" :key="group.label" :label="group.label">
                <el-option v-for="tag in group.options" :key="tag.id" :label="tag.label" :value="tag.id">
                  <LatexText :text="tag.label" />
                </el-option>
              </el-option-group>
            </el-select>
            <div class="form-hint">
              已根据题干和选项中的 LaTeX 公式自动匹配
              <el-link type="primary" :underline="false" @click="autoMatchSymbols">重新匹配</el-link>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="知识点">
          <el-select v-model="form.knowledgePointIds" multiple filterable placeholder="可多选" style="width: 100%">
            <el-option v-for="tag in knowledgeTags" :key="tag.id" :label="tag.label" :value="tag.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="solutionVisible" :title="`题解管理 · #${activeQuestion?.id || ''}`" width="820px">
      <div class="toolbar">
        <el-button type="success" @click="openSolutionCreate">新增题解</el-button>
      </div>
      <el-table v-loading="solutionLoading" :data="solutions" border>
        <el-table-column prop="id" label="ID" width="70" />
        <el-table-column label="类型" width="80">
          <template #default="{ row }">{{ textOf(SOLUTION_TYPE_TEXT, row.type) }}</template>
        </el-table-column>
        <el-table-column prop="title" label="标题" min-width="140" />
        <el-table-column prop="sort" label="排序" width="70" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'published' ? 'success' : row.status === 'draft' ? 'info' : 'danger'">{{ textOf(STATUS_TEXT, row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openSolutionPreview(row)">预览</el-button>
            <el-button link type="primary" @click="openSolutionEdit(row)">编辑</el-button>
            <el-button v-if="row.status !== 'published'" link type="success" @click="changeSolutionStatus(row, 'published')">发布</el-button>
            <el-button v-else link type="warning" @click="changeSolutionStatus(row, 'disabled')">下架</el-button>
            <el-button link type="danger" @click="removeSolution(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-divider content-position="left">题解编辑</el-divider>
      <el-form v-if="solutionFormVisible" label-width="90px">
        <el-form-item label="类型">
          <el-select v-model="solutionKind" style="width: 160px">
            <el-option v-for="t in solutionKinds" :key="t.value" :label="t.label" :value="t.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="标题"><el-input v-model="solutionForm.title" /></el-form-item>

        <template v-if="solutionKind === 'formula'">
          <el-form-item label="答案"><el-input v-model="solutionForm.answer" /></el-form-item>
          <el-form-item label="正文">
            <el-input v-model="solutionForm.content" type="textarea" :rows="5" placeholder="公式题解正文，支持 Markdown" />
          </el-form-item>
        </template>

        <template v-else-if="solutionKind === 'note'">
          <el-form-item label="笔记文件">
            <div class="assets">
              <el-input v-model="assetsText" type="textarea" :rows="3" placeholder="每行一个图片或 PDF 的 COS 地址" />
              <el-upload :show-file-list="false" :auto-upload="false" accept="image/*,.pdf" :on-change="uploadSolutionAsset">
                <el-button link type="primary">+ 上传图片 / PDF</el-button>
              </el-upload>
              <span class="form-hint">图片可多张；PDF 只能一个</span>
            </div>
          </el-form-item>
        </template>

        <template v-else>
          <el-form-item label="视频地址">
            <div class="assets">
              <el-input v-model="solutionForm.mediaUrl" placeholder="VOD 视频地址" />
              <el-upload
                :show-file-list="false"
                :auto-upload="false"
                accept="video/*"
                :on-change="uploadSolutionVideo"
              >
                <el-button link type="primary" :loading="uploadingVideo">+ 上传视频</el-button>
              </el-upload>
            </div>
          </el-form-item>
          <el-form-item label="封面"><el-input v-model="solutionForm.coverUrl" placeholder="封面图地址" /></el-form-item>
          <el-form-item label="时长(秒)"><el-input-number v-model="solutionForm.durationSeconds" :min="0" /></el-form-item>
        </template>

        <el-form-item label="排序"><el-input-number v-model="solutionForm.sort" :min="0" /></el-form-item>
        <el-form-item label="状态">
          <el-select v-model="solutionForm.status" style="width: 150px">
            <el-option label="草稿" value="draft" />
            <el-option label="已发布" value="published" />
            <el-option label="已下架" value="disabled" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="solutionSaving" @click="saveSolution">保存题解</el-button>
          <el-button @click="solutionFormVisible = false">收起</el-button>
        </el-form-item>
      </el-form>
    </el-dialog>

    <el-dialog v-model="solutionPreviewVisible" :title="`题解预览 · ${solutionPreview?.title || '未命名'}`" width="760px">
      <div v-if="solutionPreview" class="solution-preview">
        <div class="solution-preview__meta">
          <el-tag size="small">{{ textOf(SOLUTION_TYPE_TEXT, solutionPreview.type) }}</el-tag>
          <el-tag
            size="small"
            :type="solutionPreview.status === 'published' ? 'success' : solutionPreview.status === 'draft' ? 'info' : 'danger'"
          >
            {{ textOf(STATUS_TEXT, solutionPreview.status) }}
          </el-tag>
          <span>排序 {{ solutionPreview.sort }}</span>
          <span v-if="solutionPreview.type === 'video' && solutionPreview.durationSeconds">
            时长 {{ solutionPreview.durationSeconds }} 秒
          </span>
        </div>

        <template v-if="solutionPreview.type === 'formula'">
          <div v-if="solutionPreview.answer" class="solution-preview__block">
            <div class="solution-preview__label">答案</div>
            <LatexText :text="solutionPreview.answer" />
          </div>
          <div class="solution-preview__block">
            <div class="solution-preview__label">正文</div>
            <LatexText v-if="solutionPreview.content" :text="solutionPreview.content" />
            <div v-else class="solution-preview__empty">暂无正文</div>
          </div>
        </template>

        <template v-else-if="solutionPreview.type === 'note'">
          <div v-if="solutionPreviewImages.length" class="solution-preview__viewer">
            <el-image
              class="solution-preview__image"
              :src="solutionPreviewImages[solutionPreviewImageIndex]"
              :preview-src-list="solutionPreviewImages"
              :initial-index="solutionPreviewImageIndex"
              fit="contain"
              preview-teleported
            />
            <template v-if="solutionPreviewImages.length > 1">
              <button
                class="solution-preview__arrow solution-preview__arrow--prev"
                type="button"
                @click="switchSolutionPreviewImage(-1)"
              >
                ‹
              </button>
              <button
                class="solution-preview__arrow solution-preview__arrow--next"
                type="button"
                @click="switchSolutionPreviewImage(1)"
              >
                ›
              </button>
              <div class="solution-preview__counter">
                {{ solutionPreviewImageIndex + 1 }} / {{ solutionPreviewImages.length }}
              </div>
            </template>
          </div>
          <div v-for="url in solutionPreviewFiles" :key="url" class="solution-preview__file">
            <el-link :href="url" target="_blank" type="primary">打开 PDF 笔记</el-link>
          </div>
          <div v-if="!solutionPreviewImages.length && !solutionPreviewFiles.length" class="solution-preview__block">
            <el-link v-if="solutionPreview.mediaUrl" :href="solutionPreview.mediaUrl" target="_blank" type="primary">
              打开笔记文件
            </el-link>
            <div v-else class="solution-preview__empty">暂无笔记内容</div>
          </div>
        </template>

        <template v-else>
          <video
            v-if="solutionPreview.mediaUrl"
            class="solution-preview__video"
            :src="solutionPreview.mediaUrl"
            :poster="solutionPreview.coverUrl || undefined"
            controls
          />
          <div v-else class="solution-preview__empty">暂无视频</div>
          <div v-if="solutionPreview.mediaUrl" class="solution-preview__file">
            <el-link :href="solutionPreview.mediaUrl" target="_blank" type="primary">在新窗口打开</el-link>
          </div>
        </template>
      </div>
    </el-dialog>

    <el-dialog v-model="aliasVisible" :title="`题目别名 #${aliasQuestion?.id || ''}`" width="640px">
      <div class="toolbar">
        <el-input
          v-model="aliasForm.aliasText"
          placeholder="输入手动别名"
          clearable
          style="width: 320px"
          @keyup.enter="submitAlias"
        />
        <el-button type="primary" :loading="aliasSaving" @click="submitAlias">
          {{ aliasEditingId ? '保存' : '新增' }}
        </el-button>
        <el-button v-if="aliasEditingId" @click="cancelEditAlias">取消编辑</el-button>
      </div>
      <el-table v-loading="aliasLoading" :data="aliasList" border max-height="400">
        <el-table-column label="别名" min-width="240">
          <template #default="{ row }">
            <div class="alias-text">{{ row.aliasText }}</div>
          </template>
        </el-table-column>
        <el-table-column label="来源" width="120">
          <template #default="{ row }">{{ textOf(ALIAS_SOURCE_TEXT, row.source) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="140">
          <template #default="{ row }">
            <template v-if="row.editable">
              <el-button link type="primary" @click="startEditAlias(row)">编辑</el-button>
              <el-button link type="danger" @click="removeAlias(row)">删除</el-button>
            </template>
            <span v-else class="alias-system">系统生成</span>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>

    <el-dialog v-model="reportVisible" title="本次修复关联的报错" width="640px">
      <p class="report-tip">
        该题还有未处理的报错，请勾选本次修复实际解决的记录（可多选，默认全选）；未勾选的记录保持未解决。
      </p>
      <el-checkbox-group v-model="reportSelected" class="report-list">
        <el-checkbox v-for="report in reportList" :key="report.id" :value="report.id" class="report-item">
          <div class="report-item__main">
            <span class="report-item__type">
              {{ report.type === 'mismatch' ? '题目与题解不符' : '题解内容有误' }}
            </span>
            <span class="report-item__meta">
              #{{ report.id }} · 用户#{{ report.userId }} · {{ reportTime(report.createdAt) }}
            </span>
          </div>
        </el-checkbox>
      </el-checkbox-group>
      <template #footer>
        <el-button @click="reportVisible = false">暂不处理</el-button>
        <el-button type="primary" :loading="reportSaving" @click="confirmResolveReports">标记所选为已解决</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<style scoped>
.toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.pager {
  margin-top: 16px;
  justify-content: flex-end;
}
.form-hint {
  margin-left: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.solution-preview__meta {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  color: var(--el-text-color-regular);
  font-size: 13px;
}
.solution-preview__block {
  margin-bottom: 16px;
}
.solution-preview__label {
  margin-bottom: 6px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.solution-preview {
  max-height: 70vh;
  overflow-y: auto;
  padding-right: 6px;
}
.solution-preview__viewer {
  position: relative;
}
.solution-preview__image {
  display: block;
  width: 100%;
  max-height: 520px;
  border-radius: 6px;
  overflow: hidden;
  background: var(--el-fill-color-light);
}
.solution-preview__arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.45);
  color: #fff;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
  transition: background 0.2s;
}
.solution-preview__arrow:hover {
  background: rgba(0, 0, 0, 0.65);
}
.solution-preview__arrow--prev {
  left: 12px;
}
.solution-preview__arrow--next {
  right: 12px;
}
.solution-preview__counter {
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  padding: 2px 10px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.45);
  color: #fff;
  font-size: 12px;
}
.solution-preview__video {
  width: 100%;
  max-height: 480px;
  border-radius: 6px;
  background: #000;
}
.solution-preview__file {
  margin-top: 8px;
}
.solution-preview__empty {
  color: var(--el-text-color-placeholder);
  font-size: 13px;
}
.options,
.assets {
  width: 100%;
}
.option-row,
.asset-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}
.option-row {
  align-items: flex-start;
}
.option-editor {
  flex: 1;
  min-width: 0;
}
.solution-tag {
  margin-right: 4px;
}
/* 普通题干保留两行预览，避免长文本把表格行撑得过高 */
.stem-preview {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  /* latex-text 是块级子元素，行数截断不一定生效，再用两行高度兜底 */
  max-height: 3.2em;
  overflow: hidden;
  line-height: 1.6;
}
/* 含矩阵、行列式、大括号、分式等高结构公式时完整展示，宽公式在单元格内横向滚动 */
.stem-preview--rich {
  display: block;
  -webkit-line-clamp: unset;
  max-height: none;
  overflow: auto;
  padding-bottom: 2px;
}
/* 左对齐保证宽公式超宽时左侧内容不会被居中溢出裁掉 */
.stem-preview--rich :deep(.katex-display) {
  text-align: left;
  margin: 0.2em 0;
}
.alias-text {
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.6;
}
.alias-system {
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}
.report-tip {
  margin: 0 0 12px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.6;
}
.report-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 320px;
  overflow: auto;
}
.report-item {
  height: auto;
  align-items: flex-start;
}
.report-item__main {
  display: flex;
  flex-direction: column;
  line-height: 1.5;
}
.report-item__type {
  font-weight: 500;
}
.report-item__meta {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
