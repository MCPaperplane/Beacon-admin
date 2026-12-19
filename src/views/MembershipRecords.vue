<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'
import { formatTime } from '../utils'

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const query = reactive({ page: 1, pageSize: 20, userId: '', sourceType: '', channel: '' })

const grantVisible = ref(false)
const granting = ref(false)
const grantForm = reactive({ userId: '', durationDays: 30, title: '后台赠送', channelCode: '', remark: '' })

async function load() {
  loading.value = true
  try {
    const params: any = { page: query.page, pageSize: query.pageSize, sourceType: query.sourceType, channel: query.channel }
    if (query.userId) params.userId = query.userId
    const data = await api.get('/api/v1/admin/membership/records', params)
    list.value = data.list || []
    total.value = data.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载会员明细失败')
  } finally {
    loading.value = false
  }
}

function openGrant() {
  Object.assign(grantForm, { userId: '', durationDays: 30, title: '后台赠送', channelCode: '', remark: '' })
  grantVisible.value = true
}

async function submitGrant() {
  const userId = String(grantForm.userId || '').trim()
  if (!userId) {
    ElMessage.warning('请填写用户ID')
    return
  }
  granting.value = true
  try {
    await api.post('/api/v1/admin/membership/records/grant', { ...grantForm, userId })
    ElMessage.success('赠送成功')
    grantVisible.value = false
    await load()
  } catch (e: any) {
    ElMessage.error(e.message || '赠送失败')
  } finally {
    granting.value = false
  }
}

async function revoke(row: any) {
  try {
    await ElMessageBox.confirm(`确认撤销用户 ${row.userId} 的这条会员流水？`, '提示', { type: 'warning' })
    await api.post(`/api/v1/admin/membership/records/${row.id}/revoke`, {})
    ElMessage.success('已撤销')
    await load()
  } catch {
    // 取消或失败
  }
}

onMounted(load)
</script>

<template>
  <el-card>
    <div class="toolbar">
      <el-input v-model="query.userId" placeholder="用户ID" clearable style="width: 180px" />
      <el-input v-model="query.sourceType" placeholder="来源类型" clearable style="width: 160px" />
      <el-input v-model="query.channel" placeholder="渠道" clearable style="width: 140px" />
      <el-button type="primary" @click="query.page = 1; load()">查询</el-button>
      <el-button type="success" @click="openGrant">赠送会员</el-button>
    </div>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column prop="userId" label="用户ID" width="170" />
      <el-table-column prop="sourceType" label="来源" width="120" />
      <el-table-column prop="title" label="标题" min-width="140" />
      <el-table-column prop="durationDays" label="时长(天)" width="100" />
      <el-table-column label="生效后到期" width="160">
        <template #default="{ row }">{{ formatTime(row.afterExpireAt) }}</template>
      </el-table-column>
      <el-table-column prop="channelCode" label="渠道" width="110" />
      <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip />
      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="row.revoked ? 'danger' : 'success'">{{ row.revoked ? '已撤销' : '正常' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="创建时间" width="160">
        <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="100" fixed="right">
        <template #default="{ row }">
          <el-button v-if="!row.revoked" link type="danger" @click="revoke(row)">撤销</el-button>
          <span v-else>-</span>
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

    <el-dialog v-model="grantVisible" title="赠送会员" width="480px">
      <el-form label-width="100px">
        <el-form-item label="用户ID"><el-input v-model="grantForm.userId" placeholder="请输入用户ID" /></el-form-item>
        <el-form-item label="时长(天)"><el-input-number v-model="grantForm.durationDays" :min="1" /></el-form-item>
        <el-form-item label="标题"><el-input v-model="grantForm.title" /></el-form-item>
        <el-form-item label="渠道编码"><el-input v-model="grantForm.channelCode" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="grantForm.remark" type="textarea" :rows="2" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="grantVisible = false">取消</el-button>
        <el-button type="primary" :loading="granting" @click="submitGrant">确认赠送</el-button>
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
</style>
