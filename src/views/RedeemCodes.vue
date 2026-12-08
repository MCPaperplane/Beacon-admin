<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'
import { formatTime } from '../utils'

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const plans = ref<any[]>([])
const query = reactive({ page: 1, pageSize: 20, batchNo: '', code: '', status: '', productId: undefined as number | undefined })

const createVisible = ref(false)
const creating = ref(false)
const createForm = reactive({ productId: undefined as number | undefined, count: 10, expiresAt: undefined as any, remark: '' })
const createdBatch = ref<any>(null)

const STATUS_TEXT: Record<string, string> = { unused: '未使用', used: '已使用', void: '已作废' }
const STATUS_TAG: Record<string, string> = { unused: 'success', used: 'info', void: 'danger' }

function statusText(status: string) {
  return STATUS_TEXT[status] || status
}

function statusTag(status: string) {
  return STATUS_TAG[status] || 'info'
}

function planLabel(plan: any) {
  return `${plan.name}（${plan.durationDays} 天${plan.status === 1 ? '' : '，已下架'}）`
}

async function loadPlans() {
  try {
    plans.value = (await api.get('/api/v1/admin/membership/plans')) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载会员套餐失败')
  }
}

async function load() {
  loading.value = true
  try {
    const data = await api.get('/api/v1/admin/membership/redeem-codes', {
      page: query.page,
      pageSize: query.pageSize,
      batchNo: query.batchNo || undefined,
      code: query.code || undefined,
      status: query.status || undefined,
      productId: query.productId || undefined
    })
    list.value = data.list || []
    total.value = data.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载兑换码失败')
  } finally {
    loading.value = false
  }
}

function openCreate() {
  createForm.productId = plans.value[0]?.id
  createForm.count = 10
  createForm.expiresAt = undefined
  createForm.remark = ''
  createdBatch.value = null
  createVisible.value = true
}

async function submitCreate() {
  if (!createForm.productId) {
    ElMessage.warning('请选择会员套餐')
    return
  }
  if (!createForm.count || createForm.count <= 0) {
    ElMessage.warning('请填写生成数量')
    return
  }
  creating.value = true
  try {
    const expiresAt = createForm.expiresAt ? Math.floor(new Date(createForm.expiresAt).getTime() / 1000) : 0
    createdBatch.value = await api.post('/api/v1/admin/membership/redeem-codes', {
      productId: createForm.productId,
      count: createForm.count,
      expiresAt,
      remark: createForm.remark
    })
    ElMessage.success('兑换码已生成')
    await load()
  } catch (e: any) {
    ElMessage.error(e.message || '生成失败')
  } finally {
    creating.value = false
  }
}

async function copyBatch() {
  const codes = (createdBatch.value?.codes || []).map((item: any) => item.code)
  if (!codes.length) return
  try {
    await navigator.clipboard.writeText(codes.join('\n'))
    ElMessage.success(`已复制 ${codes.length} 个兑换码`)
  } catch {
    ElMessage.warning('复制失败，请手动选择')
  }
}

async function voidCode(row: any) {
  try {
    await ElMessageBox.confirm(`确认作废兑换码 ${row.code}？`, '提示', { type: 'warning' })
    await api.post(`/api/v1/admin/membership/redeem-codes/${row.id}/void`)
    ElMessage.success('已作废')
    await load()
  } catch (e: any) {
    if (e !== 'cancel') ElMessage.error(e.message || '操作失败')
  }
}

function search() {
  query.page = 1
  load()
}

function resetQuery() {
  query.batchNo = ''
  query.code = ''
  query.status = ''
  query.productId = undefined
  query.page = 1
  load()
}

onMounted(async () => {
  await loadPlans()
  await load()
})
</script>

<template>
  <div>
    <el-card shadow="never">
      <div class="toolbar">
        <el-input v-model="query.batchNo" placeholder="批次号" clearable style="width: 200px" />
        <el-input v-model="query.code" placeholder="兑换码" clearable style="width: 180px" />
        <el-select v-model="query.status" placeholder="状态" clearable style="width: 130px">
          <el-option label="未使用" value="unused" />
          <el-option label="已使用" value="used" />
          <el-option label="已作废" value="void" />
        </el-select>
        <el-select v-model="query.productId" placeholder="套餐" clearable filterable style="width: 220px">
          <el-option v-for="plan in plans" :key="plan.id" :label="planLabel(plan)" :value="plan.id" />
        </el-select>
        <el-button type="primary" @click="search">查询</el-button>
        <el-button @click="resetQuery">重置</el-button>
        <el-button type="success" @click="openCreate">批量生成</el-button>
      </div>

      <el-table v-loading="loading" :data="list" stripe>
        <el-table-column prop="code" label="兑换码" width="150" />
        <el-table-column label="套餐" min-width="180">
          <template #default="{ row }">{{ row.planName }}（{{ row.durationDays }} 天）</template>
        </el-table-column>
        <el-table-column prop="batchNo" label="批次号" width="190" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag :type="statusTag(row.status)">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="usedByUserId" label="兑换用户" width="120">
          <template #default="{ row }">{{ row.usedByUserId || '-' }}</template>
        </el-table-column>
        <el-table-column label="兑换时间" width="170">
          <template #default="{ row }">{{ row.usedAt ? formatTime(row.usedAt) : '-' }}</template>
        </el-table-column>
        <el-table-column label="有效期至" width="170">
          <template #default="{ row }">{{ row.expiresAt ? formatTime(row.expiresAt) : '长期有效' }}</template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip />
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'unused'" link type="danger" @click="voidCode(row)">作废</el-button>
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
        @current-change="load"
        @size-change="search"
      />
    </el-card>

    <el-dialog v-model="createVisible" title="批量生成兑换码" width="560px">
      <el-form label-width="100px">
        <el-form-item label="会员套餐">
          <el-select v-model="createForm.productId" filterable style="width: 100%">
            <el-option v-for="plan in plans" :key="plan.id" :label="planLabel(plan)" :value="plan.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="生成数量">
          <el-input-number v-model="createForm.count" :min="1" :max="200" />
          <span class="hint">单次最多 200 个</span>
        </el-form-item>
        <el-form-item label="有效期至">
          <el-date-picker v-model="createForm.expiresAt" type="datetime" placeholder="留空表示长期有效" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="createForm.remark" placeholder="用途说明，如线下活动" />
        </el-form-item>
      </el-form>

      <div v-if="createdBatch" class="batch-result">
        <div class="batch-result__head">
          <span>批次 {{ createdBatch.batchNo }} · 共 {{ createdBatch.count }} 个</span>
          <el-button link type="primary" @click="copyBatch">复制全部</el-button>
        </div>
        <div class="batch-result__codes">
          <el-tag v-for="item in createdBatch.codes" :key="item.id" class="code-tag">{{ item.code }}</el-tag>
        </div>
      </div>

      <template #footer>
        <el-button @click="createVisible = false">关闭</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">生成</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}
.pager {
  margin-top: 16px;
  justify-content: flex-end;
}
.hint {
  margin-left: 10px;
  color: #909399;
  font-size: 12px;
}
.batch-result {
  margin-top: 10px;
  padding: 12px;
  background: #f7f9fc;
  border-radius: 6px;
}
.batch-result__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
  font-size: 13px;
  color: #606266;
}
.batch-result__codes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-height: 180px;
  overflow: auto;
}
.code-tag {
  font-family: Menlo, monospace;
}
</style>
