<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'
import LatexText from '../components/LatexText.vue'

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const query = reactive({
  page: 1,
  pageSize: 20,
  reviewStatus: 'pending',
  keyword: ''
})

const drawerVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<any>(null)
const reviewing = ref(false)

const REVIEW_TEXT: Record<string, string> = { pending: '待审核', approved: '已通过', rejected: '未通过' }
const REVIEW_TAG: Record<string, string> = { pending: 'warning', approved: 'success', rejected: 'danger' }
const STATUS_TEXT: Record<string, string> = { draft: '草稿', published: '已发布', disabled: '已下架' }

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
    const params: Record<string, any> = { page: query.page, pageSize: query.pageSize }
    if (query.reviewStatus) params.reviewStatus = query.reviewStatus
    if (query.keyword.trim()) params.keyword = query.keyword.trim()
    const resp = await api.get('/api/v1/admin/user-questions', params)
    list.value = resp.list || []
    total.value = resp.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载用户题目失败')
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
    detail.value = await api.get(`/api/v1/admin/user-questions/${row.id}`)
  } catch (e: any) {
    ElMessage.error(e.message || '加载详情失败')
  } finally {
    detailLoading.value = false
  }
}

async function approve(row: any) {
  try {
    await ElMessageBox.confirm('确认通过该用户题目？通过后将公开并发布到题库。', '审核通过', { type: 'success' })
    reviewing.value = true
    await api.post(`/api/v1/admin/user-questions/${row.id}/review`, { action: 'approve' })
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
    const result = await ElMessageBox.prompt('请填写驳回理由，用户可据此了解未通过原因。', '驳回题目', {
      type: 'warning',
      inputType: 'textarea',
      inputPlaceholder: '例如：图片模糊，题干与图片不一致',
      inputValidator: (value: string) => (value && value.trim() ? true : '驳回理由不能为空')
    })
    const reason = (result.value || '').trim()
    if (!reason) {
      ElMessage.warning('驳回理由不能为空')
      return
    }
    reviewing.value = true
    await api.post(`/api/v1/admin/user-questions/${row.id}/review`, { action: 'reject', reason })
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
    await ElMessageBox.confirm('确认删除该用户题目？关联题解与图片会一并清理。', '删除题目', { type: 'warning' })
    await api.delete(`/api/v1/admin/user-questions/${row.id}`)
    ElMessage.success('已删除')
    drawerVisible.value = false
    await load()
  } catch (e: any) {
    if (e !== 'cancel') ElMessage.error(e.message || '删除失败')
  }
}

onMounted(load)
</script>

<template>
  <div>
    <div class="toolbar">
      <span class="page-title">用户题目审核</span>
      <el-input
        v-model="query.keyword"
        placeholder="题干关键词"
        clearable
        style="width: 220px"
        @keyup.enter="query.page = 1; load()"
      />
      <el-radio-group :model-value="query.reviewStatus" @change="changeStatus">
        <el-radio-button value="pending">待审核</el-radio-button>
        <el-radio-button value="approved">已通过</el-radio-button>
        <el-radio-button value="rejected">未通过</el-radio-button>
        <el-radio-button value="">全部</el-radio-button>
      </el-radio-group>
      <el-button type="primary" @click="query.page = 1; load()">查询</el-button>
      <el-button @click="load">刷新</el-button>
    </div>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column label="题目" min-width="260">
        <template #default="{ row }">
          <div class="stem-preview">
            <span v-if="row.chapterName" class="stem-no">{{ row.chapterName }}-{{ row.questionNo }}</span>
            <LatexText :text="row.stem" />
          </div>
        </template>
      </el-table-column>
      <el-table-column label="上传用户" width="150">
        <template #default="{ row }">{{ row.uploaderNickname || `用户#${row.uploaderUserId}` }}</template>
      </el-table-column>
      <el-table-column label="联系方式" width="130">
        <template #default="{ row }">{{ row.contact || '-' }}</template>
      </el-table-column>
      <el-table-column label="审核状态" width="100">
        <template #default="{ row }">
          <el-tag :type="REVIEW_TAG[row.reviewStatus] || 'info'">{{ textOf(REVIEW_TEXT, row.reviewStatus) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100">
        <template #default="{ row }">{{ textOf(STATUS_TEXT, row.status) }}</template>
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

    <el-drawer v-model="drawerVisible" title="用户题目详情" size="720px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <div class="detail-head">
            <el-tag :type="REVIEW_TAG[detail.reviewStatus] || 'info'">{{ textOf(REVIEW_TEXT, detail.reviewStatus) }}</el-tag>
            <span class="detail-user">{{ detail.uploaderNickname || `用户#${detail.uploaderUserId}` }}</span>
            <span v-if="detail.contact" class="detail-time">联系方式：{{ detail.contact }}</span>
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
            <div class="latex-block"><LatexText :text="detail.stem" /></div>
            <div v-if="detail.options?.length" class="options">
              <div v-for="opt in detail.options" :key="opt.key" class="option">
                <span class="option-key">{{ opt.key }}</span>
                <LatexText :text="opt.text" />
              </div>
            </div>
            <div v-if="detail.images?.length" class="image-list">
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

          <el-card v-if="detail.tags?.length" class="section" shadow="never">
            <template #header>标签</template>
            <el-tag v-for="tag in detail.tags" :key="tag" size="small" class="solution-tag">{{ tag }}</el-tag>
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
  gap: 12px;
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
