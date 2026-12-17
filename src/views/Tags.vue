<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'
import LatexText from '../components/LatexText.vue'
import { invalidateMathSymbolCache } from '../utils/mathSymbols'

const activeTab = ref<'exam' | 'subject' | 'symbol'>('exam')
const loading = ref(false)

const examSubjects = ref<any[]>([])
const subjects = ref<any[]>([])
const chapters = ref<any[]>([])
const knowledgePoints = ref<any[]>([])
const symbols = ref<any[]>([])
const symbolCategories = ref<any[]>([])
const symbolSubjectId = ref<number>(0)

const subjectRows = computed(() =>
  subjects.value.map((subject) => {
    const chapterRows = chapters.value
      .filter((chapter) => chapter.subjectId === subject.id)
      .map((chapter) => {
        const pointRows = knowledgePoints.value
          .filter((point) => point.chapterId === chapter.id)
          .map((point) => ({ ...point, kind: 'knowledge' }))
        return {
          ...chapter,
          kind: 'chapter',
          subjectName: subject.name,
          children: pointRows.length ? pointRows : undefined
        }
      })
    return {
      ...subject,
      kind: 'subject',
      children: chapterRows.length ? chapterRows : undefined
    }
  })
)

const symbolRows = computed(() =>
  symbolCategories.value.map((category) => {
    const baseRows = symbols.value
      .filter((base) => base.categoryId === category.id)
      .map((base) => ({
        ...base,
        kind: 'symbolBase',
        categoryName: category.name,
        children: base.children && base.children.length
          ? base.children.map((variant: any) => ({
              ...variant,
              kind: 'symbolVariant',
              categoryId: category.id,
              categoryName: category.name
            }))
          : undefined
      }))
    return {
      ...category,
      kind: 'symbolCategory',
      children: baseRows.length ? baseRows : undefined
    }
  })
)

async function loadAll() {
  loading.value = true
  try {
    const [exam, subject, chapter, point, symbol, symbolCategory] = await Promise.all([
      api.get('/api/v1/admin/exam-subjects'),
      api.get('/api/v1/admin/subjects'),
      api.get('/api/v1/admin/chapters'),
      api.get('/api/v1/admin/knowledge-points'),
      api.get('/api/v1/admin/symbols', { subjectId: symbolSubjectId.value || undefined }),
      api.get('/api/v1/admin/symbol-categories')
    ])
    examSubjects.value = exam || []
    subjects.value = subject || []
    chapters.value = chapter || []
    knowledgePoints.value = point || []
    symbols.value = symbol || []
    symbolCategories.value = symbolCategory || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载标签数据失败')
  } finally {
    loading.value = false
  }
}

async function loadSymbols() {
  try {
    symbols.value = (await api.get('/api/v1/admin/symbols', {
      subjectId: symbolSubjectId.value || undefined
    })) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载数学符号失败')
  }
}

// 弹窗
type DialogKind = 'exam' | 'subject' | 'chapter' | 'knowledge' | 'symbolCategory' | 'symbolBase' | 'symbolVariant'
const dialogVisible = ref(false)
const dialogKind = ref<DialogKind>('exam')
const editingId = ref<number | null>(null)
const saving = ref(false)
const form = reactive<any>({})

const kindText: Record<DialogKind, string> = {
  exam: '考试科目',
  subject: '科目',
  chapter: '章节',
  knowledge: '知识点',
  symbolCategory: '符号分类',
  symbolBase: '数学符号',
  symbolVariant: '符号变体'
}

function titleOf() {
  return `${editingId.value ? '编辑' : '新增'}${kindText[dialogKind.value]}`
}

function resetForm() {
  Object.keys(form).forEach((key) => delete form[key])
}

function openCreate(kind: DialogKind, preset: any = {}) {
  dialogKind.value = kind
  editingId.value = null
  resetForm()
  const base = { code: '', name: '', sort: 0, status: 1 }
  if (kind === 'chapter') Object.assign(form, base, { subjectId: preset.subjectId || 0 })
  else if (kind === 'knowledge') Object.assign(form, base, { chapterId: preset.chapterId || 0, summary: '' })
  else if (kind === 'symbolBase') Object.assign(form, base, {
    baseId: 0,
    subjectId: preset.subjectId || subjects.value[0]?.id || 0,
    categoryId: preset.categoryId || symbolCategories.value[0]?.id || 0
  })
  else if (kind === 'symbolVariant') Object.assign(form, base, { baseId: preset.baseId || 0, subjectId: preset.subjectId || 0 })
  else Object.assign(form, base)
  dialogVisible.value = true
}

function openEdit(kind: DialogKind, row: any) {
  dialogKind.value = kind
  editingId.value = row.id
  resetForm()
  Object.assign(form, JSON.parse(JSON.stringify(row)))
  delete form.children
  dialogVisible.value = true
}

function endpointOf(kind: DialogKind): string {
  switch (kind) {
    case 'exam':
      return '/api/v1/admin/exam-subjects'
    case 'subject':
      return '/api/v1/admin/subjects'
    case 'chapter':
      return '/api/v1/admin/chapters'
    case 'knowledge':
      return '/api/v1/admin/knowledge-points'
    case 'symbolCategory':
      return '/api/v1/admin/symbol-categories'
    default:
      return '/api/v1/admin/symbols'
  }
}

async function save() {
  if (!form.code?.trim() || !form.name?.trim()) {
    ElMessage.warning('编码和名称不能为空')
    return
  }
  saving.value = true
  try {
    const endpoint = endpointOf(dialogKind.value)
    const payload: any = {
      code: form.code.trim(),
      name: form.name.trim(),
      sort: form.sort || 0,
      status: form.status
    }
    if (dialogKind.value === 'chapter') payload.subjectId = form.subjectId
    if (dialogKind.value === 'knowledge') {
      payload.chapterId = form.chapterId
      payload.summary = form.summary || ''
    }
    if (dialogKind.value === 'symbolBase') {
      payload.baseId = 0
      payload.subjectId = form.subjectId
      payload.categoryId = form.categoryId
    }
    if (dialogKind.value === 'symbolVariant') payload.baseId = form.baseId
    if (editingId.value) {
      await api.put(`${endpoint}/${editingId.value}`, payload)
    } else {
      await api.post(endpoint, payload)
    }
    ElMessage.success('保存成功')
    dialogVisible.value = false
    if (dialogKind.value === 'symbolCategory' || dialogKind.value === 'symbolBase' || dialogKind.value === 'symbolVariant') {
      invalidateMathSymbolCache()
    }
    await loadAll()
  } catch (e: any) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function remove(kind: DialogKind, row: any) {
  try {
    await ElMessageBox.confirm(`确认删除「${row.name}」？`, '提示', { type: 'warning' })
    await api.delete(`${endpointOf(kind)}/${row.id}`)
    ElMessage.success('已删除')
    if (kind === 'symbolCategory' || kind === 'symbolBase' || kind === 'symbolVariant') {
      invalidateMathSymbolCache()
    }
    await loadAll()
  } catch (e: any) {
    if (e !== 'cancel' && e !== 'close') {
      ElMessage.error(e?.message || '删除失败')
    }
  }
}

onMounted(loadAll)
</script>

<template>
  <el-card v-loading="loading" class="catalog">
    <el-tabs v-model="activeTab">
      <el-tab-pane label="考试科目" name="exam">
        <div class="toolbar">
          <el-button type="primary" @click="openCreate('exam')">新增考试科目</el-button>
        </div>
        <el-table :data="examSubjects" row-key="id" border>
          <el-table-column prop="sort" label="排序" width="80" />
          <el-table-column label="名称" min-width="220">
            <template #default="{ row }">
              <span>{{ row.name }}</span>
              <span class="cell-code">{{ row.code }}</span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="160">
            <template #default="{ row }">
              <el-button link type="primary" @click="openEdit('exam', row)">编辑</el-button>
              <el-button link type="danger" @click="remove('exam', row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="科目-章节-知识点" name="subject">
        <div class="toolbar">
          <el-button type="primary" @click="openCreate('subject')">新增科目</el-button>
        </div>
        <el-table :data="subjectRows" row-key="id" :tree-props="{ children: 'children' }" border>
          <el-table-column prop="sort" label="排序" width="80" />
          <el-table-column label="名称" min-width="260">
            <template #default="{ row }">
              <span>{{ row.name }}</span>
              <span class="cell-code">{{ row.code }}</span>
            </template>
          </el-table-column>
          <el-table-column label="类型" width="100">
            <template #default="{ row }">
              <el-tag size="small" type="info">{{ row.kind === 'subject' ? '科目' : row.kind === 'chapter' ? '章节' : '知识点' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="260">
            <template #default="{ row }">
              <el-button link type="primary" @click="openEdit(row.kind, row)">编辑</el-button>
              <el-button
                v-if="row.kind === 'subject'"
                link
                type="primary"
                @click="openCreate('chapter', { subjectId: row.id })"
              >添加章节</el-button>
              <el-button
                v-if="row.kind === 'chapter'"
                link
                type="primary"
                @click="openCreate('knowledge', { chapterId: row.id })"
              >添加知识点</el-button>
              <el-button link type="danger" @click="remove(row.kind, row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="数学符号" name="symbol">
        <div class="toolbar">
          <el-select v-model="symbolSubjectId" clearable placeholder="全部科目" style="width: 200px" @change="loadSymbols">
            <el-option v-for="subject in subjects" :key="subject.id" :label="subject.name" :value="subject.id" />
          </el-select>
          <el-button type="primary" @click="openCreate('symbolCategory')">新增分类</el-button>
          <el-button type="primary" @click="openCreate('symbolBase', { subjectId: symbolSubjectId })">新增基础符号</el-button>
        </div>
        <el-table :data="symbolRows" row-key="id" :tree-props="{ children: 'children' }" border>
          <el-table-column prop="sort" label="排序" width="80" />
          <el-table-column label="符号 / 分类" min-width="300">
            <template #default="{ row }">
              <template v-if="row.kind === 'symbolCategory'">
                <span class="symbol-code">{{ row.name }}</span>
                <span class="cell-code">{{ row.code }}</span>
              </template>
              <div v-else class="symbol-cell">
                <div class="symbol-code">{{ row.code }}</div>
                <div class="symbol-tag-row">
                  <template v-if="row.kind === 'symbolBase'">
                    <el-tag class="symbol-tag symbol-tag--base" size="small" type="success">
                      <LatexText :text="row.name" />
                    </el-tag>
                    <el-tag
                      v-for="variant in row.children || []"
                      :key="variant.id"
                      class="symbol-tag symbol-tag--variant"
                      size="small"
                      type="warning"
                    >
                      <LatexText :text="variant.name" />
                    </el-tag>
                  </template>
                  <el-tag v-else class="symbol-tag symbol-tag--variant" size="small" type="warning">
                    <LatexText :text="row.name" />
                  </el-tag>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="类型" width="110">
            <template #default="{ row }">
              <el-tag
                size="small"
                :type="row.kind === 'symbolCategory' ? 'info' : row.kind === 'symbolBase' ? 'success' : 'warning'"
              >
                {{ row.kind === 'symbolCategory' ? '分类' : row.kind === 'symbolBase' ? '基础符号' : '变体' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="320">
            <template #default="{ row }">
              <el-button link type="primary" @click="openEdit(row.kind, row)">编辑</el-button>
              <el-button
                v-if="row.kind === 'symbolCategory'"
                link
                type="primary"
                @click="openCreate('symbolBase', { subjectId: symbolSubjectId, categoryId: row.id })"
              >添加基础符号</el-button>
              <el-button
                v-if="row.kind === 'symbolBase'"
                link
                type="primary"
                @click="openCreate('symbolVariant', { baseId: row.id, subjectId: row.subjectId })"
              >添加变体</el-button>
              <el-button link type="danger" @click="remove(row.kind, row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="dialogVisible" :title="titleOf()" width="520px">
      <el-form label-width="90px">
        <el-form-item v-if="dialogKind === 'chapter' || dialogKind === 'symbolBase'" label="所属科目">
          <el-select v-model="form.subjectId" filterable style="width: 100%">
            <el-option v-if="dialogKind === 'symbolBase'" label="全局（所有科目）" :value="0" />
            <el-option v-for="subject in subjects" :key="subject.id" :label="subject.name" :value="subject.id" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="dialogKind === 'symbolBase'" label="所属分类">
          <el-select v-model="form.categoryId" filterable style="width: 100%">
            <el-option
              v-for="category in symbolCategories"
              :key="category.id"
              :label="category.name"
              :value="category.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="dialogKind === 'knowledge'" label="所属章节">
          <el-select v-model="form.chapterId" filterable style="width: 100%">
            <el-option
              v-for="chapter in chapters"
              :key="chapter.id"
              :label="`${subjects.find((s) => s.id === chapter.subjectId)?.name || ''} / ${chapter.name}`"
              :value="chapter.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="dialogKind === 'symbolVariant'" label="基础符号">
          <el-input :model-value="symbols.find((item) => item.id === form.baseId)?.name || ''" disabled />
        </el-form-item>
        <el-form-item label="编码"><el-input v-model="form.code" placeholder="英文/数字/下划线" /></el-form-item>
        <el-form-item :label="dialogKind === 'symbolBase' || dialogKind === 'symbolVariant' ? 'LaTeX 名称' : '名称'">
          <el-input
            v-model="form.name"
            :placeholder="dialogKind === 'symbolBase' || dialogKind === 'symbolVariant' ? '如 $\\int_{a}^{b}$' : '中文名称'"
          />
        </el-form-item>
        <el-form-item v-if="dialogKind === 'knowledge'" label="说明">
          <el-input v-model="form.summary" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="排序"><el-input-number v-model="form.sort" :min="0" /></el-form-item>
        <el-form-item label="状态">
          <el-switch v-model="form.status" :active-value="1" :inactive-value="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.cell-code {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.symbol-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.symbol-code {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.symbol-tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.symbol-tag {
  height: auto;
  padding: 2px 8px;
  line-height: 1.6;
}

.symbol-tag :deep(.latex-text) {
  display: inline-block;
}
</style>
