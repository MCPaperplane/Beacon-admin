<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { api } from '../api'
import { formatTime } from '../utils'

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const query = reactive({ page: 1, pageSize: 20, keyword: '' })

async function load() {
  loading.value = true
  try {
    const data = await api.get('/api/v1/admin/users', query)
    list.value = data.list || []
    total.value = data.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载用户失败')
  } finally {
    loading.value = false
  }
}

async function toggleStatus(row: any, enabled: boolean) {
  const status = enabled ? 1 : 0
  try {
    await api.put(`/api/v1/admin/users/${row.id}/status`, { status })
    row.status = status
    ElMessage.success('状态已更新')
  } catch (e: any) {
    ElMessage.error(e.message || '更新失败')
    await load()
  }
}

onMounted(load)
</script>

<template>
  <el-card>
    <div class="toolbar">
      <el-input v-model="query.keyword" placeholder="昵称 / openid" clearable style="width: 240px" @keyup.enter="query.page = 1; load()" />
      <el-button type="primary" @click="query.page = 1; load()">查询</el-button>
    </div>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column prop="id" label="ID" width="180" />
      <el-table-column prop="nickname" label="昵称" min-width="120" />
      <el-table-column prop="openid" label="OpenID" min-width="200" show-overflow-tooltip />
      <el-table-column label="会员" width="100">
        <template #default="{ row }">
          <el-tag v-if="row.isMember" type="success">会员</el-tag>
          <el-tag v-else type="info">普通</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="会员到期" width="160">
        <template #default="{ row }">{{ formatTime(row.memberExpireAt) }}</template>
      </el-table-column>
      <el-table-column label="最近登录" width="160">
        <template #default="{ row }">{{ formatTime(row.lastLoginAt) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="120">
        <template #default="{ row }">
          <el-switch :model-value="row.status === 1" @change="(v: any) => toggleStatus(row, !!v)" />
        </template>
      </el-table-column>
      <el-table-column label="注册时间" width="160">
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
  </el-card>
</template>

<style scoped>
.toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}
.pager {
  margin-top: 16px;
  justify-content: flex-end;
}
</style>
