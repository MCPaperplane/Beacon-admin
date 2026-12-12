<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'
import LatexText from '../components/LatexText.vue'

const TYPE_TEXT: Record<string, string> = {
  mismatch: '题目与题解不符',
  solution_error: '题解内容有误'
}
const STATUS_TEXT: Record<string, string> = {
  pending: '未解决',
  resolved: '已解决',
  ignored: '不处理'
}
const SOLUTION_TYPE_TEXT: Record<string, string> = {
  formula: '公式',
  note: '笔记',
  video: '视频'
}

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const selection = ref<any[]>([])
const query = reactive({
  page: 1,
  pageSize: 20,
  status: 'pending',
  type: '',
  questionId: undefined as number | undefined
})

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<any>(null)

const typeOptions = computed(() => Object.entries(TYPE_TEXT).map(([value, label]) => ({ value, label })))

function formatTime(value?: number): string {
  if (!value) return '-'
  return new Date(value * 1000).toLocaleString()
}

function handleText(row: any): string {
  if (row.handleTargetType === 'question') return `题目 #${row.handleTargetId}`
  if (row.handleTargetType === 'solution') return `题解 #${row.handleTargetId}`
  return '-'
}

async function load() {
  loading.value = true
  try {
    const resp = await api.get('/api/v1/admin/question-reports', {
      page: query.page,
      pageSize: query.pageSize,
      status: query.status || undefined,
      type: query.type || undefined,
      questionId: query.questionId || undefined
    })
    list.value = resp.list || []
    total.value = resp.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载题目报错失败')
  } finally {
    loading.value = false
  }
}

function reload() {
  query.page = 1
  load()
}

/** 查看对应的题目与题解，便于确认报错内容。 */
async function openQuestion(row: any) {
  detailVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    detail.value = await api.get(`/api/v1/admin/questions/${row.questionId}`)
  } catch (e: any) {
    ElMessage.error(e.message || '加载题目失败')
  } finally {
    detailLoading.value = false
  }
}

async function ignoreReports(rows: any[]) {
  if (!rows.length) return
  try {
    await ElMessageBox.confirm(`确认将选中的 ${rows.length} 条报错标记为不处理？`, '提示', { type: 'warning' })
    await api.post('/api/v1/admin/question-reports/handle', {
      ids: rows.map((row) => row.id),
      action: 'ignore'
    })
    ElMessage.success('已标记不处理')
    await load()
  } catch {
    // 取消或失败
  }
}

function onSelectionChange(rows: any[]) {
  selection.value = rows
}

onMounted(load)
</script>

<template>
  <div>
    <div class="toolbar">
      <span class="page-title">题目报错</span>
      <el-radio-group v-model="query.status" @change="reload">
        <el-radio-button value="">全部</el-radio-button>
        <el-radio-button value="pending">未解决</el-radio-button>
        <el-radio-button value="resolved">已解决</el-radio-button>
        <el-radio-button value="ignored">不处理</el-radio-button>
      </el-radio-group>
      <el-select v-model="query.type" placeholder="全部类型" clearable style="width: 180px" @change="reload">
        <el-option v-for="item in typeOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-input-number
        v-model="query.questionId"
        :min="1"
        placeholder="题目 ID"
        controls-position="right"
        style="width: 140px"
        @change="reload"
      />
      <el-button type="warning" :disabled="!selection.length" @click="ignoreReports(selection)">
        批量标记不处理
      </el-button>
      <el-button @click="load">刷新</el-button>
    </div>

    <el-table v-loading="loading" :data="list" border @selection-change="onSelectionChange">
      <el-table-column type="selection" width="44" />
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column label="题目" min-width="300">
        <template #default="{ row }">
          <div class="question-cell">
            <div class="question-cell__meta">
              #{{ row.questionId }}
              <span v-if="row.questionNo">第 {{ row.questionNo }} 题</span>
            </div>
            <div class="question-cell__stem">
              <LatexText :text="row.questionStem" />
            </div>
            <div v-if="row.solutionId" class="question-cell__solution">
              题解 #{{ row.solutionId }}{{ row.solutionTitle ? ` · ${row.solutionTitle}` : '' }}
            </div>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="报错类型" width="140">
        <template #default="{ row }">
          <el-tag :type="row.type === 'mismatch' ? 'warning' : 'danger'">{{ TYPE_TEXT[row.type] || row.type }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="报错人" width="150">
        <template #default="{ row }">
          <div>{{ row.nickname || `用户#${row.userId}` }}</div>
          <div class="muted">ID: {{ row.userId }}</div>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.status === 'resolved' ? 'success' : row.status === 'ignored' ? 'info' : 'warning'">
            {{ STATUS_TEXT[row.status] || row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="关联处理" width="120">
        <template #default="{ row }">{{ handleText(row) }}</template>
      </el-table-column>
      <el-table-column label="提交时间" width="180">
        <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="180" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openQuestion(row)">查看题目</el-button>
          <el-button v-if="row.status === 'pending'" link type="warning" @click="ignoreReports([row])">
            不处理
          </el-button>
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

    <el-dialog v-model="detailVisible" :title="`题目 #${detail?.id || ''}`" width="760px">
      <div v-loading="detailLoading" class="detail">
        <template v-if="detail">
          <div class="detail-block">
            <div class="detail-label">题干</div>
            <LatexText :text="detail.stem" />
          </div>
          <div v-if="detail.options?.length" class="detail-block">
            <div v-for="option in detail.options" :key="option.key" class="detail-option">
              <span class="detail-option__key">{{ option.key }}</span>
              <LatexText :text="option.text" />
            </div>
          </div>
          <div class="detail-block">
            <div class="detail-label">题解</div>
            <div v-for="solution in detail.solutions" :key="solution.id" class="detail-solution">
              <div class="detail-solution__head">
                #{{ solution.id }} · {{ SOLUTION_TYPE_TEXT[solution.type] || solution.type }} ·
                {{ solution.title || '（无标题）' }}
              </div>
              <div v-if="solution.answer" class="detail-solution__answer">答案：{{ solution.answer }}</div>
              <LatexText v-if="solution.content" :text="solution.content" />
            </div>
            <span v-if="!detail.solutions?.length" class="muted">暂无题解</span>
          </div>
        </template>
      </div>
    </el-dialog>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.page-title {
  font-size: 16px;
  font-weight: 600;
  margin-right: auto;
}

.question-cell__meta {
  font-size: 12px;
  color: #909399;
}

.question-cell__stem {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-height: 1.6;
}

.question-cell__solution {
  font-size: 12px;
  color: #909399;
}

.muted {
  color: #c0c4cc;
}

.pager {
  margin-top: 16px;
  justify-content: flex-end;
}

.detail {
  min-height: 120px;
}

.detail-block {
  margin-bottom: 16px;
}

.detail-label {
  font-weight: 600;
  margin-bottom: 6px;
}

.detail-option {
  display: flex;
  gap: 8px;
  margin-bottom: 4px;
}

.detail-option__key {
  font-weight: 600;
}

.detail-solution {
  border-top: 1px solid #ebeef5;
  padding: 8px 0;
}

.detail-solution__head {
  font-weight: 500;
  margin-bottom: 4px;
}

.detail-solution__answer {
  color: #606266;
  margin-bottom: 4px;
}
</style>
