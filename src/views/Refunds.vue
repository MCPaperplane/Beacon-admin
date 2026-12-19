<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { api } from '../api'
import { formatMoney, formatTime } from '../utils'

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const query = reactive({ page: 1, pageSize: 20, userId: '', orderNo: '', refundNo: '', status: '' })

const createVisible = ref(false)
const creating = ref(false)
const createForm = reactive({ orderNo: '', amountFen: 0, reason: '' })

const reviewVisible = ref(false)
const reviewing = ref(false)
const reviewRow = ref<any>(null)
const reviewForm = reactive({ id: 0, action: 'approve', remark: '' })

const statusText: Record<number, string> = { 0: '待审核', 1: '退款中', 2: '已驳回', 3: '已退款', 4: '退款失败' }
const statusType: Record<number, string> = { 0: 'warning', 1: 'primary', 2: 'danger', 3: 'success', 4: 'danger' }

async function load() {
  loading.value = true
  try {
    const params: any = { page: query.page, pageSize: query.pageSize, orderNo: query.orderNo, refundNo: query.refundNo, status: query.status }
    if (query.userId) params.userId = query.userId
    const data = await api.get('/api/v1/admin/refunds', params)
    list.value = data.list || []
    total.value = data.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载售后工单失败')
  } finally {
    loading.value = false
  }
}

function openCreate() {
  Object.assign(createForm, { orderNo: '', amountFen: 0, reason: '' })
  createVisible.value = true
}

async function submitCreate() {
  if (!createForm.orderNo.trim()) {
    ElMessage.warning('请填写订单号')
    return
  }
  creating.value = true
  try {
    await api.post('/api/v1/admin/refunds', createForm)
    ElMessage.success('售后单已创建')
    createVisible.value = false
    await load()
  } catch (e: any) {
    ElMessage.error(e.message || '创建失败')
  } finally {
    creating.value = false
  }
}

function openReview(row: any, action: 'approve' | 'reject') {
  reviewRow.value = row
  reviewForm.id = row.id
  reviewForm.action = action
  reviewForm.remark = ''
  reviewVisible.value = true
}

async function submitReview() {
  reviewing.value = true
  try {
    await api.post(`/api/v1/admin/refunds/${reviewForm.id}/review`, { action: reviewForm.action, remark: reviewForm.remark })
    ElMessage.success('审核完成')
    reviewVisible.value = false
    await load()
  } catch (e: any) {
    ElMessage.error(e.message || '审核失败')
  } finally {
    reviewing.value = false
  }
}

onMounted(load)
</script>

<template>
  <el-card>
    <div class="toolbar">
      <el-input v-model="query.orderNo" placeholder="订单号" clearable style="width: 190px" />
      <el-input v-model="query.refundNo" placeholder="售后单号" clearable style="width: 190px" />
      <el-input v-model="query.userId" placeholder="用户ID" clearable style="width: 180px" />
      <el-select v-model="query.status" placeholder="状态" clearable style="width: 130px">
        <el-option label="待审核" value="pending" />
        <el-option label="退款中" value="processing" />
        <el-option label="已驳回" value="rejected" />
        <el-option label="已退款" value="refunded" />
        <el-option label="退款失败" value="failed" />
      </el-select>
      <el-button type="primary" @click="query.page = 1; load()">查询</el-button>
      <el-button type="success" @click="openCreate">创建售后单</el-button>
    </div>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column prop="refundNo" label="售后单号" min-width="190" show-overflow-tooltip />
      <el-table-column prop="orderNo" label="订单号" min-width="190" show-overflow-tooltip />
      <el-table-column prop="userId" label="用户ID" width="170" />
      <el-table-column label="金额" width="110">
        <template #default="{ row }">{{ formatMoney(row.amountFen) }}</template>
      </el-table-column>
      <el-table-column prop="reason" label="退款理由" min-width="160" show-overflow-tooltip />
      <el-table-column label="打开题解" width="110">
        <template #default="{ row }">
          <span>{{ row.viewedCount }} 题</span>
        </template>
      </el-table-column>
      <el-table-column label="开通日期" width="160">
        <template #default="{ row }">{{ row.openedAt ? formatTime(row.openedAt) : '-' }}</template>
      </el-table-column>
      <el-table-column label="学习总题量" width="110">
        <template #default="{ row }">{{ row.bizType === 'membership' ? row.totalLearnedCount + ' 题' : '-' }}</template>
      </el-table-column>
      <el-table-column label="本次会员学习" width="120">
        <template #default="{ row }">{{ row.bizType === 'membership' ? row.periodLearnedCount + ' 题' : '-' }}</template>
      </el-table-column>
      <el-table-column label="免审核" width="80">
        <template #default="{ row }">
          <el-tag v-if="row.autoApproved" type="success">是</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="渠道" width="130">
        <template #default="{ row }">{{ row.channel || '-' }}</template>
      </el-table-column>
      <el-table-column prop="channelRefundId" label="渠道退款单号" min-width="160" show-overflow-tooltip />
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="statusType[row.status] || 'info'">{{ statusText[row.status] || row.status }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="失败原因" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ row.failedReason || '-' }}</template>
      </el-table-column>
      <el-table-column label="创建时间" width="160">
        <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="到账时间" width="160">
        <template #default="{ row }">{{ row.completedAt ? formatTime(row.completedAt) : '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <template v-if="row.status === 0">
            <el-button link type="success" @click="openReview(row, 'approve')">通过</el-button>
            <el-button link type="danger" @click="openReview(row, 'reject')">驳回</el-button>
          </template>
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

    <el-dialog v-model="createVisible" title="创建售后单" width="480px">
      <el-form label-width="90px">
        <el-form-item label="订单号"><el-input v-model="createForm.orderNo" /></el-form-item>
        <el-form-item label="金额(分)"><el-input-number v-model="createForm.amountFen" :min="1" /></el-form-item>
        <el-form-item label="原因"><el-input v-model="createForm.reason" type="textarea" :rows="2" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">提交</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="reviewVisible" :title="reviewForm.action === 'approve' ? '通过售后' : '驳回售后'" width="460px">
      <el-form v-if="reviewRow && reviewRow.bizType === 'membership'" label-width="110px">
        <el-form-item label="用户ID">{{ reviewRow.userId }}</el-form-item>
        <el-form-item label="开通日期">{{ reviewRow.openedAt ? formatTime(reviewRow.openedAt) : '-' }}</el-form-item>
        <el-form-item label="学习总题量">{{ reviewRow.totalLearnedCount }} 题</el-form-item>
        <el-form-item label="本次会员学习">{{ reviewRow.periodLearnedCount }} 题</el-form-item>
      </el-form>
      <el-form label-width="90px">
        <el-form-item label="备注">
          <el-input v-model="reviewForm.remark" type="textarea" :rows="3" placeholder="可选" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button :type="reviewForm.action === 'approve' ? 'success' : 'danger'" :loading="reviewing" @click="submitReview">
          确认{{ reviewForm.action === 'approve' ? '通过' : '驳回' }}
        </el-button>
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
