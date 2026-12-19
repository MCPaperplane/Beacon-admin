<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'
import { formatMoney, formatTime } from '../utils'

const activeTab = ref('groups')
const loading = ref(false)
const plans = ref<any[]>([])
const groups = ref<any[]>([])
const members = ref<any[]>([])
const commissions = ref<any[]>([])
const commissionTotal = ref(0)
const memberTotal = ref(0)
const adminOpenidsText = ref('')
const settingsSaving = ref(false)

const memberQuery = reactive({ page: 1, pageSize: 20, groupId: undefined as number | undefined, keyword: '' })
const commissionQuery = reactive({ page: 1, pageSize: 20, inviterUserId: undefined as string | undefined, status: '', orderNo: '' })
const commissionRange = ref<any>(null)

function actualPlanPrice(plan: any) {
  return Number(plan.activityPriceFen) > 0 ? plan.activityPriceFen : plan.priceFen
}

function priceRows(existing: any[] | undefined) {
  return plans.value.map((plan: any) => {
    const hit = (existing || []).find((item: any) => item.productId === plan.id)
    return {
      productId: plan.id,
      name: plan.name,
      originPriceFen: actualPlanPrice(plan),
      priceFen: hit ? Number(hit.priceFen || 0) : 0
    }
  })
}

function defaultGroupPriceRows() {
  return plans.value.map((plan: any) => ({
    productId: plan.id,
    name: plan.name,
    originPriceFen: actualPlanPrice(plan),
    // 上架套餐默认以活动价作为推广价，下架套餐默认不配置。
    priceFen: plan.status === 1 ? actualPlanPrice(plan) : 0
  }))
}

function commissionText(row: any) {
  if (!row.commissionType) return '继承组'
  if (row.commissionType === 'fixed') return formatMoney(row.commissionFixedFen)
  return `${(Number(row.commissionRateBps || 0) / 100).toFixed(2)}%`
}

async function loadPlans() {
  try {
    plans.value = (await api.get('/api/v1/admin/membership/plans')) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载会员套餐失败')
  }
}

async function loadGroups() {
  try {
    groups.value = (await api.get('/api/v1/admin/referral/groups')) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载返佣组失败')
  }
}

async function loadMembers() {
  loading.value = true
  try {
    const params: any = { page: memberQuery.page, pageSize: memberQuery.pageSize }
    if (memberQuery.groupId) params.groupId = memberQuery.groupId
    if (memberQuery.keyword) params.keyword = memberQuery.keyword
    const data = await api.get('/api/v1/admin/referral/members', params)
    members.value = data.list || []
    memberTotal.value = data.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载返佣成员失败')
  } finally {
    loading.value = false
  }
}

async function loadCommissions() {
  loading.value = true
  try {
    const params: any = {
      page: commissionQuery.page,
      pageSize: commissionQuery.pageSize,
      status: commissionQuery.status,
      orderNo: commissionQuery.orderNo
    }
    if (commissionQuery.inviterUserId) params.inviterUserId = commissionQuery.inviterUserId
    if (commissionRange.value && commissionRange.value.length === 2) {
      params.startAt = Math.floor(Number(commissionRange.value[0]) / 1000)
      params.endAt = Math.floor(Number(commissionRange.value[1]) / 1000)
    }
    const data = await api.get('/api/v1/admin/referral/commissions', params)
    commissions.value = data.list || []
    commissionTotal.value = data.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载佣金流水失败')
  } finally {
    loading.value = false
  }
}

async function loadSettings() {
  try {
    const data = await api.get('/api/v1/admin/referral/settings')
    adminOpenidsText.value = (data.adminOpenids || []).join('\n')
  } catch (e: any) {
    ElMessage.error(e.message || '加载推广管理员配置失败')
  }
}

async function saveSettings() {
  const list = adminOpenidsText.value
    .split(/[\n,，;；\s]+/)
    .map((item) => item.trim())
    .filter(Boolean)
  settingsSaving.value = true
  try {
    await api.put('/api/v1/admin/referral/settings', { adminOpenids: list })
    ElMessage.success('配置已保存')
    await loadSettings()
  } catch (e: any) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    settingsSaving.value = false
  }
}

function reload() {
  if (activeTab.value === 'groups') void loadGroups()
  else if (activeTab.value === 'members') void loadMembers()
  else if (activeTab.value === 'settings') void loadSettings()
  else void loadCommissions()
}

onMounted(async () => {
  await loadPlans()
  await Promise.all([loadGroups(), loadMembers(), loadCommissions(), loadSettings()])
})

/* ---------- 返佣组 ---------- */
const groupDialog = ref(false)
const groupEditingId = ref<number | null>(null)
const groupSaving = ref(false)
const groupForm = reactive<any>({})

function openGroupCreate() {
  groupEditingId.value = null
  Object.assign(groupForm, {
    code: '',
    name: '',
    commissionType: 'rate',
    ratePercent: 15,
    fixedFen: 0,
    status: 1,
    remark: '',
    prices: defaultGroupPriceRows()
  })
  groupDialog.value = true
}

function openGroupEdit(row: any) {
  groupEditingId.value = row.id
  Object.assign(groupForm, {
    code: row.code,
    name: row.name,
    commissionType: row.commissionType || 'rate',
    ratePercent: Number(row.commissionRateBps || 0) / 100,
    fixedFen: Number(row.commissionFixedFen || 0),
    status: row.status,
    remark: row.remark || '',
    prices: priceRows(row.prices)
  })
  groupDialog.value = true
}

async function saveGroup() {
  if (!groupForm.code || !groupForm.name) {
    ElMessage.warning('请填写编码与名称')
    return
  }
  const payload = {
    code: String(groupForm.code).trim().toUpperCase(),
    name: String(groupForm.name).trim(),
    commissionType: groupForm.commissionType,
    commissionRateBps: Math.round(Number(groupForm.ratePercent || 0) * 100),
    commissionFixedFen: Math.round(Number(groupForm.fixedFen || 0)),
    status: groupForm.status,
    remark: groupForm.remark,
    prices: (groupForm.prices || []).map((item: any) => ({ productId: item.productId, priceFen: Math.round(Number(item.priceFen || 0)) }))
  }
  groupSaving.value = true
  try {
    if (groupEditingId.value) await api.put(`/api/v1/admin/referral/groups/${groupEditingId.value}`, payload)
    else await api.post('/api/v1/admin/referral/groups', payload)
    ElMessage.success('保存成功')
    groupDialog.value = false
    await loadGroups()
  } catch (e: any) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    groupSaving.value = false
  }
}

async function removeGroup(row: any) {
  try {
    await ElMessageBox.confirm(`确认删除返佣组「${row.name}」？`, '提示', { type: 'warning' })
    await api.delete(`/api/v1/admin/referral/groups/${row.id}`)
    ElMessage.success('已删除')
    await loadGroups()
  } catch (e: any) {
    if (e && e.message) ElMessage.error(e.message)
  }
}

/* ---------- 成员 ---------- */
const memberDialog = ref(false)
const memberEditingId = ref<number | null>(null)
const memberSaving = ref(false)
const memberForm = reactive<any>({})

function openMemberCreate() {
  memberEditingId.value = null
  Object.assign(memberForm, {
    userId: '',
    groupId: groups.value[0]?.id || 0,
    commissionType: '',
    ratePercent: 0,
    fixedFen: 0,
    status: 1,
    remark: '',
    prices: priceRows(undefined)
  })
  memberDialog.value = true
}

function openMemberEdit(row: any) {
  memberEditingId.value = row.id
  Object.assign(memberForm, {
    userId: row.userId,
    groupId: row.groupId || 0,
    commissionType: row.commissionType || '',
    ratePercent: Number(row.commissionRateBps || 0) / 100,
    fixedFen: Number(row.commissionFixedFen || 0),
    status: row.status,
    remark: row.remark || '',
    prices: priceRows(row.prices)
  })
  memberDialog.value = true
}

async function saveMember() {
  const userId = String(memberForm.userId || '').trim()
  if (!memberEditingId.value && !userId) {
    ElMessage.warning('请填写用户 ID')
    return
  }
  const inherit = !memberForm.commissionType
  const payload: any = {
    groupId: Number(memberForm.groupId || 0),
    commissionType: memberForm.commissionType || '',
    commissionRateBps: inherit ? 0 : Math.round(Number(memberForm.ratePercent || 0) * 100),
    commissionFixedFen: inherit ? 0 : Math.round(Number(memberForm.fixedFen || 0)),
    status: memberForm.status,
    remark: memberForm.remark,
    prices: (memberForm.prices || []).map((item: any) => ({ productId: item.productId, priceFen: Math.round(Number(item.priceFen || 0)) }))
  }
  if (!memberEditingId.value) payload.userId = userId
  memberSaving.value = true
  try {
    if (memberEditingId.value) await api.put(`/api/v1/admin/referral/members/${memberEditingId.value}`, payload)
    else await api.post('/api/v1/admin/referral/members', payload)
    ElMessage.success('保存成功')
    memberDialog.value = false
    await loadMembers()
  } catch (e: any) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    memberSaving.value = false
  }
}

async function removeMember(row: any) {
  try {
    await ElMessageBox.confirm(`确认移除用户 ${row.userId} 的返佣配置？`, '提示', { type: 'warning' })
    await api.delete(`/api/v1/admin/referral/members/${row.id}`)
    ElMessage.success('已移除')
    await loadMembers()
  } catch (e: any) {
    if (e && e.message) ElMessage.error(e.message)
  }
}

async function settleMember(row: any) {
  try {
    const result: any = await ElMessageBox.prompt(
      `将用户 ${row.userId} 的待结算佣金 ${formatMoney(row.pendingFen)} 标记为已结算，请填写打款备注（可空）。`,
      '确认结算',
      { confirmButtonText: '确认结算', cancelButtonText: '取消', inputPlaceholder: '打款备注（可空）' }
    )
    await api.post(`/api/v1/admin/referral/members/${row.id}/settle`, { remark: result.value || '' })
    ElMessage.success('已标记结算')
    await loadMembers()
    await loadCommissions()
  } catch (e: any) {
    if (e && e.message) ElMessage.error(e.message)
  }
}

</script>

<template>
  <el-card v-loading="loading">
    <el-tabs v-model="activeTab" @tab-change="reload">
      <el-tab-pane label="返佣组" name="groups">
        <div class="toolbar">
          <el-button type="success" @click="openGroupCreate">新增返佣组</el-button>
          <span class="hint">组内成员默认继承组佣金与套餐优惠价，可对个人单独覆盖。新建时默认按上架套餐活动价配置推广价、15% 配置佣金。</span>
        </div>
        <el-table :data="groups" border>
          <el-table-column prop="id" label="ID" width="70" />
          <el-table-column prop="name" label="名称" min-width="140" />
          <el-table-column prop="code" label="编码" width="140" />
          <el-table-column label="默认佣金" width="120">
            <template #default="{ row }">{{ commissionText(row) }}</template>
          </el-table-column>
          <el-table-column prop="memberCount" label="成员数" width="90" />
          <el-table-column label="专属套餐价" width="120">
            <template #default="{ row }">
              {{ (row.prices || []).filter((item: any) => item.priceFen > 0).length }} 个
            </template>
          </el-table-column>
          <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="创建时间" width="160">
            <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="150" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openGroupEdit(row)">编辑</el-button>
              <el-button link type="danger" @click="removeGroup(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="成员" name="members">
        <div class="toolbar">
          <el-select v-model="memberQuery.groupId" placeholder="全部返佣组" clearable style="width: 180px">
            <el-option v-for="group in groups" :key="group.id" :label="group.name" :value="group.id" />
          </el-select>
          <el-input v-model="memberQuery.keyword" placeholder="用户ID / 昵称 / 手机号" clearable style="width: 220px" />
          <el-button type="primary" @click="memberQuery.page = 1; loadMembers()">查询</el-button>
          <el-button type="success" @click="openMemberCreate">添加成员</el-button>
        </div>
        <el-table :data="members" border>
          <el-table-column prop="userId" label="用户ID" width="170" />
          <el-table-column prop="nickname" label="昵称" min-width="120" />
          <el-table-column prop="phone" label="手机号" width="130" />
          <el-table-column prop="groupName" label="所属组" width="120" />
          <el-table-column label="个人佣金" width="110">
            <template #default="{ row }">{{ commissionText(row) }}</template>
          </el-table-column>
          <el-table-column prop="code" label="邀请码" width="120" />
          <el-table-column label="待结算" width="110">
            <template #default="{ row }">
              <span :class="{ negative: row.pendingFen < 0 }">{{ formatMoney(row.pendingFen) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="已结算" width="110">
            <template #default="{ row }">{{ formatMoney(row.settledFen) }}</template>
          </el-table-column>
          <el-table-column prop="inviteeCount" label="邀请人数" width="90" />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="200" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openMemberEdit(row)">编辑</el-button>
              <el-button link type="success" @click="settleMember(row)">结算</el-button>
              <el-button link type="danger" @click="removeMember(row)">移除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination
          class="pager"
          layout="total, prev, pager, next, sizes"
          :total="memberTotal"
          v-model:current-page="memberQuery.page"
          v-model:page-size="memberQuery.pageSize"
          @current-change="loadMembers"
          @size-change="loadMembers"
        />
      </el-tab-pane>

      <el-tab-pane label="推广管理员" name="settings">
        <div class="toolbar">
          <span class="hint">配置小程序端推广管理员 openid，每行一个；管理员可在“我的-邀请返佣-邀请推广”中查看推广组并生成邀请二维码。</span>
        </div>
        <el-input
          v-model="adminOpenidsText"
          type="textarea"
          :rows="8"
          placeholder="每行填写一个 openid"
          style="max-width: 640px"
        />
        <div class="toolbar" style="margin-top: 16px">
          <el-button type="primary" :loading="settingsSaving" @click="saveSettings">保存配置</el-button>
        </div>
      </el-tab-pane>

      <el-tab-pane label="佣金流水" name="commissions">
        <div class="toolbar">
          <el-input v-model="commissionQuery.inviterUserId" placeholder="邀请人用户ID" clearable style="width: 180px" />
          <el-select v-model="commissionQuery.status" placeholder="全部状态" clearable style="width: 140px">
            <el-option label="待结算" value="pending" />
            <el-option label="已结算" value="settled" />
            <el-option label="已冲正" value="reversed" />
          </el-select>
          <el-input v-model="commissionQuery.orderNo" placeholder="订单号" clearable style="width: 200px" />
          <el-date-picker
            v-model="commissionRange"
            type="daterange"
            value-format="x"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 260px"
          />
          <el-button type="primary" @click="commissionQuery.page = 1; loadCommissions()">查询</el-button>
        </div>
        <el-table :data="commissions" border>
          <el-table-column prop="orderNo" label="订单号" width="210" />
          <el-table-column label="类型" width="90">
            <template #default="{ row }">
              <el-tag :type="row.type === 'reversal' ? 'warning' : 'success'">{{ row.type === 'reversal' ? '冲正' : '佣金' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="inviterUserId" label="邀请人" width="170" />
          <el-table-column prop="inviteeUserId" label="被邀请人" width="170" />
          <el-table-column prop="inviteCode" label="邀请码" width="110" />
          <el-table-column label="订单实付" width="110">
            <template #default="{ row }">{{ formatMoney(row.baseAmountFen) }}</template>
          </el-table-column>
          <el-table-column label="佣金" width="110">
            <template #default="{ row }">
              <span :class="{ negative: row.amountFen < 0 }">{{ formatMoney(row.amountFen) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="row.status === 'settled' ? 'success' : row.status === 'reversed' ? 'info' : 'warning'">
                {{ row.status === 'settled' ? '已结算' : row.status === 'reversed' ? '已冲正' : '待结算' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip />
          <el-table-column label="结算时间" width="160">
            <template #default="{ row }">{{ formatTime(row.settledAt) }}</template>
          </el-table-column>
          <el-table-column label="创建时间" width="160">
            <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
          </el-table-column>
        </el-table>
        <el-pagination
          class="pager"
          layout="total, prev, pager, next, sizes"
          :total="commissionTotal"
          v-model:current-page="commissionQuery.page"
          v-model:page-size="commissionQuery.pageSize"
          @current-change="loadCommissions"
          @size-change="loadCommissions"
        />
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="groupDialog" :title="groupEditingId ? '编辑返佣组' : '新增返佣组'" width="640px">
      <el-form label-width="110px">
        <el-form-item label="编码"><el-input v-model="groupForm.code" placeholder="如 team_a" /></el-form-item>
        <el-form-item label="名称"><el-input v-model="groupForm.name" /></el-form-item>
        <el-form-item label="佣金方式">
          <el-select v-model="groupForm.commissionType" style="width: 160px">
            <el-option label="按比例" value="rate" />
            <el-option label="固定金额" value="fixed" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="groupForm.commissionType === 'rate'" label="佣金比例(%)">
          <el-input-number v-model="groupForm.ratePercent" :min="0" :max="100" :precision="2" :step="0.5" />
        </el-form-item>
        <el-form-item v-else label="固定佣金(分)">
          <el-input-number v-model="groupForm.fixedFen" :min="0" />
        </el-form-item>
        <el-form-item label="套餐优惠价">
          <div class="price-list">
            <div v-for="item in groupForm.prices" :key="item.productId" class="price-row">
              <span class="price-name">{{ item.name }}</span>
              <span class="price-origin">原价 {{ formatMoney(item.originPriceFen) }}</span>
              <el-input-number v-model="item.priceFen" :min="0" size="small" />
              <span class="price-unit">分（0=不设置）</span>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="备注"><el-input v-model="groupForm.remark" /></el-form-item>
        <el-form-item label="状态">
          <el-switch v-model="groupForm.status" :active-value="1" :inactive-value="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="groupDialog = false">取消</el-button>
        <el-button type="primary" :loading="groupSaving" @click="saveGroup">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="memberDialog" :title="memberEditingId ? '编辑返佣成员' : '添加返佣成员'" width="640px">
      <el-form label-width="110px">
        <el-form-item label="用户ID">
          <el-input v-model="memberForm.userId" placeholder="请输入用户ID" :disabled="!!memberEditingId" />
        </el-form-item>
        <el-form-item label="所属组">
          <el-select v-model="memberForm.groupId" style="width: 220px">
            <el-option label="不分组" :value="0" />
            <el-option v-for="group in groups" :key="group.id" :label="group.name" :value="group.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="个人佣金">
          <el-select v-model="memberForm.commissionType" style="width: 160px">
            <el-option label="继承组" value="" />
            <el-option label="按比例" value="rate" />
            <el-option label="固定金额" value="fixed" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="memberForm.commissionType === 'rate'" label="佣金比例(%)">
          <el-input-number v-model="memberForm.ratePercent" :min="0" :max="100" :precision="2" :step="0.5" />
        </el-form-item>
        <el-form-item v-if="memberForm.commissionType === 'fixed'" label="固定佣金(分)">
          <el-input-number v-model="memberForm.fixedFen" :min="0" />
        </el-form-item>
        <el-form-item label="套餐优惠价">
          <div class="price-list">
            <div v-for="item in memberForm.prices" :key="item.productId" class="price-row">
              <span class="price-name">{{ item.name }}</span>
              <span class="price-origin">原价 {{ formatMoney(item.originPriceFen) }}</span>
              <el-input-number v-model="item.priceFen" :min="0" size="small" />
              <span class="price-unit">分（0=继承组）</span>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="备注"><el-input v-model="memberForm.remark" /></el-form-item>
        <el-form-item label="状态">
          <el-switch v-model="memberForm.status" :active-value="1" :inactive-value="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="memberDialog = false">取消</el-button>
        <el-button type="primary" :loading="memberSaving" @click="saveMember">保存</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}
.hint {
  color: #909399;
  font-size: 12px;
}
.pager {
  margin-top: 16px;
  justify-content: flex-end;
}
.price-list {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.price-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.price-name {
  width: 110px;
  color: #303133;
}
.price-origin {
  width: 130px;
  color: #909399;
  font-size: 12px;
}
.price-unit {
  color: #909399;
  font-size: 12px;
}
.negative {
  color: #f56c6c;
}
</style>
