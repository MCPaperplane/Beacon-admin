<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { api } from '../api'

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const query = reactive({
  page: 1,
  pageSize: 20
})

function formatTime(value?: number): string {
  if (!value) return '-'
  return new Date(value * 1000).toLocaleString()
}

async function load() {
  loading.value = true
  try {
    const resp = await api.get('/api/v1/admin/feedbacks', {
      page: query.page,
      pageSize: query.pageSize
    })
    list.value = resp.list || []
    total.value = resp.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载意见反馈失败')
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <div class="toolbar">
      <span class="page-title">用户反馈</span>
      <el-button @click="load">刷新</el-button>
    </div>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column prop="id" label="ID" width="80" />
      <el-table-column label="用户" width="200">
        <template #default="{ row }">
          <div class="user-cell">
            <el-avatar :size="32" :src="row.avatar">
              {{ (row.nickname || '用').slice(0, 1) }}
            </el-avatar>
            <div class="user-meta">
              <div class="nickname">{{ row.nickname || `用户#${row.userId}` }}</div>
              <div class="user-id">ID: {{ row.userId }}</div>
            </div>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="反馈内容" min-width="320">
        <template #default="{ row }">
          <div class="content">{{ row.content }}</div>
        </template>
      </el-table-column>
      <el-table-column label="图片" width="220">
        <template #default="{ row }">
          <div v-if="row.images?.length" class="image-list">
            <el-image
              v-for="(img, index) in row.images"
              :key="img"
              class="thumb"
              :src="img"
              :preview-src-list="row.images"
              :initial-index="index"
              fit="cover"
              preview-teleported
            />
          </div>
          <span v-else class="muted">-</span>
        </template>
      </el-table-column>
      <el-table-column label="提交时间" width="180">
        <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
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
  margin-right: auto;
}

.user-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.nickname {
  font-weight: 500;
}

.user-id {
  font-size: 12px;
  color: #909399;
}

.content {
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.6;
}

.image-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.thumb {
  width: 56px;
  height: 56px;
  border-radius: 4px;
  cursor: zoom-in;
}

.muted {
  color: #c0c4cc;
}

.pager {
  margin-top: 16px;
  justify-content: flex-end;
}
</style>
