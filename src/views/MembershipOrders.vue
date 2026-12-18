<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'
import { formatMoney, formatTime } from '../utils'

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const query = reactive({ page: 1, pageSize: 20, userId: undefined, orderNo: '', status: '' })

const statusMap: Record<string, string> = {
  created: '待支付',
  paid: '已支付',
  closed: '已关闭',
  refunded: '已退款'
}
const statusType: Record<string, string> = {
  created: 'warning',
  paid: 'success',
  closed: 'info',
  refunded: 'danger'
}
const orderTypeMap: Record<string, string> = {
  purchase: '新购',
  renewal: '续费',
  upgrade: '升级'
}

async function load() {
  loading.value = true
  try {
    const params: any = { page: query.page, pageSize: query.pageSize, orderNo: query.orderNo, status: query.status }
    if (query.userId) params.userId = query.userId
    const data = await api.get('/api/v1/admin/membership/orders', params)
    list.value = data.list || []
    total.value = data.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载会员订单失败')
  } finally {
    loading.value = false
  }
}

async function closeOrder(row: any) {
  try {
    await ElMessageBox.confirm(`确认关闭订单 ${row.orderNo}？`, '提示', { type: 'warning' })
    await api.post(`/api/v1/admin/membership/orders/${row.orderNo}/close`)
    ElMessage.success('订单已关闭')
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
      <el-input v-model="query.orderNo" placeholder="订单号" clearable style="width: 200px" />
      <el-input v-model.number="query.userId" placeholder="用户ID" clearable style="width: 140px" />
      <el-select v-model="query.status" placeholder="状态" clearable style="width: 140px">
        <el-option label="待支付" value="created" />
        <el-option label="已支付" value="paid" />
        <el-option label="已关闭" value="closed" />
        <el-option label="已退款" value="refunded" />
      </el-select>
      <el-button type="primary" @click="query.page = 1; load()">查询</el-button>
    </div>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column prop="orderNo" label="订单号" min-width="200" show-overflow-tooltip />
      <el-table-column prop="userId" label="用户ID" width="90" />
      <el-table-column prop="planName" label="套餐" min-width="120" />
      <el-table-column label="类型" width="90">
        <template #default="{ row }">{{ row.orderTypeText || orderTypeMap[row.orderType] || '新购' }}</template>
      </el-table-column>
      <el-table-column prop="sourceOrderNo" label="原订单号" min-width="200" show-overflow-tooltip />
      <el-table-column prop="durationDays" label="时长(天)" width="100" />
      <el-table-column label="金额" width="110">
        <template #default="{ row }">{{ formatMoney(row.amountFen) }}</template>
      </el-table-column>
      <el-table-column prop="channelCode" label="渠道" width="110" />
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="statusType[row.status] || 'info'">{{ statusMap[row.status] || row.status }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="支付时间" width="160">
        <template #default="{ row }">{{ formatTime(row.paidAt) }}</template>
      </el-table-column>
      <el-table-column label="创建时间" width="160">
        <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="110" fixed="right">
        <template #default="{ row }">
          <el-button v-if="row.status === 'created'" link type="danger" @click="closeOrder(row)">关闭订单</el-button>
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
