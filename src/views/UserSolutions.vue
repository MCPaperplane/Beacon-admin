<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'
import LatexText from '../components/LatexText.vue'

const route = useRoute()

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const query = reactive({
  page: 1,
  pageSize: 20,
  reviewStatus: 'pending',
  questionId: undefined as number | undefined
})

const drawerVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<any>(null)
const reviewing = ref(false)

const REVIEW_TEXT: Record<string, string> = { pending: '待审核', approved: '已通过', rejected: '未通过' }
const REVIEW_TAG: Record<string, string> = { pending: 'warning', approved: 'success', rejected: 'danger' }
const SOLUTION_TYPE_TEXT: Record<string, string> = { formula: '公式', note: '笔记', video: '视频' }

const title = computed(() => (query.questionId ? `用户题解 · 题目 #${query.questionId}` : '用户题解审核'))

function textOf(map: Record<string, string>, key: string): string {
  return map[key] || key || '-'
}

function formatTime(value?: number): string {
  if (!value) return '-'
  return new Date(value * 1000).toLocaleString()
}

async function load() {
  loading.value = true
  try {
    const params: Record<string, any> = {
      page: query.page,
      pageSize: query.pageSize
    }
    if (query.reviewStatus) params.reviewStatus = query.reviewStatus
    if (query.questionId) params.questionId = query.questionId
    const resp = await api.get('/api/v1/admin/user-solutions', params)
    list.value = resp.list || []
    total.value = resp.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载用户题解失败')
  } finally {
    loading.value = false
  }
}

function changeStatus(status: string) {
  query.reviewStatus = status
  query.page = 1
  load()
}

async function openDetail(row: any) {
  drawerVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    detail.value = await api.get(`/api/v1/admin/user-solutions/${row.id}`)
  } catch (e: any) {
    ElMessage.error(e.message || '加载详情失败')
  } finally {
    detailLoading.value = false
  }
}

async function approve(row: any) {
  try {
    await ElMessageBox.confirm('确认通过该用户题解？通过后将对外展示。', '审核通过', { type: 'success' })
    reviewing.value = true
    await api.post(`/api/v1/admin/user-solutions/${row.id}/review`, { action: 'approve' })
    ElMessage.success('已通过审核')
    drawerVisible.value = false
    await load()
  } catch (e: any) {
    if (e !== 'cancel') ElMessage.error(e.message || '审核失败')
  } finally {
    reviewing.value = false
  }
}

async function reject(row: any) {
  try {
    const result = await ElMessageBox.prompt('请填写驳回理由，用户可据此修改后重新提交。', '驳回题解', {
      type: 'warning',
      inputType: 'textarea',
      inputPlaceholder: '例如：图片模糊，关键步骤缺失',
      inputValidator: (value: string) => (value && value.trim() ? true : '驳回理由不能为空')
    })
    const reason = (result.value || '').trim()
    if (!reason) {
      ElMessage.warning('驳回理由不能为空')
      return
    }
    reviewing.value = true
    await api.post(`/api/v1/admin/user-solutions/${row.id}/review`, { action: 'reject', reason })
    ElMessage.success('已驳回')
    drawerVisible.value = false
    await load()
  } catch (e: any) {
    if (e !== 'cancel') ElMessage.error(e.message || '审核失败')
  } finally {
    reviewing.value = false
  }
}

async function remove(row: any) {
  try {
    await ElMessageBox.confirm('确认删除该用户题解？绑定图片会一并清理。', '删除题解', { type: 'warning' })
    await api.delete(`/api/v1/admin/user-solutions/${row.id}`)
    ElMessage.success('已删除')
    drawerVisible.value = false
    await load()
  } catch (e: any) {
    if (e !== 'cancel') ElMessage.error(e.message || '删除失败')
  }
}

onMounted(() => {
  applyRouteQuery()
  load()
})

/** 从题库页跳转时按题目筛选；已在页面内切换题目时也要重新加载。 */
watch(
  () => route.query,
  () => {
    applyRouteQuery()
    load()
  }
)

function applyRouteQuery() {
  const questionId = Number(route.query.questionId)
  const reviewStatus = String(route.query.reviewStatus || '')
  query.questionId = questionId > 0 ? questionId : undefined
  query.reviewStatus = reviewStatus || 'pending'
  query.page = 1
}
</script>

<template>
  <div>
    <div class="toolbar">
      <span class="page-title">{{ title }}</span>
      <el-radio-group :model-value="query.reviewStatus" @change="changeStatus">
        <el-radio-button value="pending">待审核</el-radio-button>
        <el-radio-button value="approved">已通过</el-radio-button>
        <el-radio-button value="rejected">未通过</el-radio-button>
        <el-radio-button value="">全部</el-radio-button>
      </el-radio-group>
      <el-button @click="load">刷新</el-button>
    </div>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column label="题目" min-width="240">
        <template #default="{ row }">
          <div class="stem-preview">
            <span v-if="row.chapterName" class="stem-no">{{ row.chapterName }}-{{ row.questionNo }}</span>
            <LatexText :text="row.questionStem" />
          </div>
        </template>
      </el-table-column>
      <el-table-column prop="title" label="题解标题" min-width="150" />
      <el-table-column label="提交用户" width="130">
        <template #default="{ row }">{{ row.authorNickname || `用户#${row.authorUserId}` }}</template>
      </el-table-column>
      <el-table-column label="审核状态" width="100">
        <template #default="{ row }">
          <el-tag :type="REVIEW_TAG[row.reviewStatus] || 'info'">{{ textOf(REVIEW_TEXT, row.reviewStatus) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="提交时间" width="170">
        <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="200" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openDetail(row)">查看</el-button>
          <template v-if="row.reviewStatus !== 'approved'">
            <el-button link type="success" @click="approve(row)">通过</el-button>
            <el-button link type="warning" @click="reject(row)">驳回</el-button>
          </template>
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

    <el-drawer v-model="drawerVisible" title="用户题解详情" size="720px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <div class="detail-head">
            <el-tag :type="REVIEW_TAG[detail.reviewStatus] || 'info'">{{ textOf(REVIEW_TEXT, detail.reviewStatus) }}</el-tag>
            <span class="detail-user">{{ detail.authorNickname || `用户#${detail.authorUserId}` }}</span>
            <span class="detail-time">提交于 {{ formatTime(detail.createdAt) }}</span>
          </div>
          <el-alert
            v-if="detail.reviewStatus === 'rejected' && detail.reviewReason"
            class="reason"
            type="error"
            :closable="false"
            :title="`驳回理由：${detail.reviewReason}`"
          />

          <el-card class="section" shadow="never">
            <template #header>题干</template>
            <div v-if="detail.chapterName" class="stem-no">{{ detail.chapterName }}-{{ detail.questionNo }}</div>
            <div class="latex-block"><LatexText :text="detail.questionStem" /></div>
            <div v-if="detail.questionOptions?.length" class="options">
              <div v-for="opt in detail.questionOptions" :key="opt.key" class="option">
                <span class="option-key">{{ opt.key }}</span>
                <LatexText :text="opt.text" />
              </div>
            </div>
            <div v-if="detail.questionImages?.length" class="image-list">
              <el-image
                v-for="(img, index) in detail.questionImages"
                :key="img"
                class="solution-image"
                :src="img"
                :preview-src-list="detail.questionImages"
                :initial-index="index"
                fit="cover"
                preview-teleported
              />
            </div>
          </el-card>

          <el-card class="section" shadow="never">
            <template #header>用户题解</template>
            <div class="solution-title">{{ detail.title }}</div>
            <div class="image-list">
              <el-image
                v-for="(img, index) in detail.images"
                :key="img"
                class="solution-image"
                :src="img"
                :preview-src-list="detail.images"
                :initial-index="index"
                fit="cover"
                preview-teleported
              />
            </div>
          </el-card>

          <el-card class="section" shadow="never">
            <template #header>官方题解（对照）</template>
            <el-empty v-if="!detail.officialSolutions?.length" description="该题暂无官方题解" :image-size="80" />
            <el-collapse v-else>
              <el-collapse-item v-for="sol in detail.officialSolutions" :key="sol.id" :name="sol.id">
                <template #title>
                  <el-tag size="small" class="solution-tag">{{ textOf(SOLUTION_TYPE_TEXT, sol.type) }}</el-tag>
                  <span>{{ sol.title || '未命名题解' }}</span>
                </template>
                <div v-if="sol.type === 'video'" class="latex-block">
                  <a :href="sol.mediaUrl" target="_blank" rel="noreferrer">打开视频</a>
                </div>
                <div v-else class="latex-block">
                  <LatexText :text="sol.content || sol.answer || ''" />
                </div>
                <div v-if="sol.assets?.length" class="image-list">
                  <el-image
                    v-for="(img, index) in sol.assets"
                    :key="img"
                    class="solution-image"
                    :src="img"
                    :preview-src-list="sol.assets"
                    :initial-index="index"
                    fit="cover"
                    preview-teleported
                  />
                </div>
              </el-collapse-item>
            </el-collapse>
          </el-card>

          <div class="drawer-actions">
            <template v-if="detail.reviewStatus !== 'approved'">
              <el-button type="success" :loading="reviewing" @click="approve(detail)">通过</el-button>
              <el-button type="warning" :loading="reviewing" @click="reject(detail)">驳回</el-button>
            </template>
            <el-button type="danger" plain @click="remove(detail)">删除</el-button>
          </div>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}

.page-title {
  font-size: 16px;
  font-weight: 600;
}

.stem-preview {
  display: flex;
  align-items: center;
  gap: 8px;
  max-height: 72px;
  overflow: hidden;
}

.stem-no {
  flex: none;
  padding: 2px 8px;
  border-radius: 4px;
  background: #f4f4f5;
  color: #909399;
  font-size: 12px;
}

.pager {
  margin-top: 16px;
}

.detail-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.detail-user {
  font-weight: 600;
}

.detail-time {
  color: #909399;
  font-size: 13px;
}

.reason {
  margin-bottom: 12px;
}

.section {
  margin-bottom: 16px;
}

.latex-block {
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-word;
}

.options {
  margin-top: 12px;
}

.option {
  display: flex;
  gap: 8px;
  padding: 6px 0;
}

.option-key {
  flex: none;
  font-weight: 600;
  color: #409eff;
}

.solution-title {
  margin-bottom: 12px;
  font-weight: 600;
}

.image-list {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 10px;
}

.solution-image {
  width: 140px;
  height: 140px;
  border-radius: 6px;
  background: #f5f7fa;
}

.solution-tag {
  margin-right: 8px;
}

.drawer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 8px;
}
</style>
