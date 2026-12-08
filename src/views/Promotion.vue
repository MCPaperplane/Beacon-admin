<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { api } from '../api'
import { formatTime } from '../utils'

const loading = ref(false)
const saving = ref(false)
const plans = ref<any[]>([])
const setting = reactive({ enabled: true, rewardProductId: undefined as number | undefined, maxRewards: 3 })
const rewardInfo = ref({ planName: '', days: 0 })

const rewardLoading = ref(false)
const rewards = ref<any[]>([])
const rewardTotal = ref(0)
const query = reactive({ page: 1, pageSize: 20, inviterUserId: undefined as number | undefined })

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

async function loadSetting() {
  try {
    const data = await api.get('/api/v1/admin/promotion/settings')
    setting.enabled = Boolean(data.enabled)
    setting.rewardProductId = data.rewardProductId || undefined
    setting.maxRewards = data.maxRewards || 3
    rewardInfo.value = { planName: data.rewardPlanName || '', days: data.rewardDays || 0 }
  } catch (e: any) {
    ElMessage.error(e.message || '加载推广配置失败')
  }
}

async function saveSetting() {
  if (!setting.maxRewards || setting.maxRewards <= 0) {
    ElMessage.warning('请填写最大奖励次数')
    return
  }
  saving.value = true
  try {
    await api.put('/api/v1/admin/promotion/settings', {
      enabled: setting.enabled,
      rewardProductId: setting.rewardProductId || 0,
      maxRewards: setting.maxRewards
    })
    ElMessage.success('配置已保存')
    await loadSetting()
  } catch (e: any) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function loadRewards() {
  rewardLoading.value = true
  try {
    const data = await api.get('/api/v1/admin/promotion/rewards', {
      page: query.page,
      pageSize: query.pageSize,
      inviterUserId: query.inviterUserId || undefined
    })
    rewards.value = data.list || []
    rewardTotal.value = data.total || 0
  } catch (e: any) {
    ElMessage.error(e.message || '加载奖励记录失败')
  } finally {
    rewardLoading.value = false
  }
}

function searchRewards() {
  query.page = 1
  loadRewards()
}

onMounted(async () => {
  await Promise.all([loadPlans(), loadSetting()])
  await loadRewards()
})
</script>

<template>
  <div>
    <el-card shadow="never" class="block">
      <template #header>
        <div class="card-head">
          <span>推广送会员配置</span>
          <span class="muted">与邀请返佣相互独立，奖励以兑换码形式自动发放并立即兑换</span>
        </div>
      </template>
      <el-form label-width="140px" style="max-width: 620px">
        <el-form-item label="开启活动">
          <el-switch v-model="setting.enabled" />
        </el-form-item>
        <el-form-item label="奖励会员套餐">
          <el-select v-model="setting.rewardProductId" clearable filterable placeholder="选择奖励套餐" style="width: 100%">
            <el-option v-for="plan in plans" :key="plan.id" :label="planLabel(plan)" :value="plan.id" />
          </el-select>
          <div class="hint">可选下架套餐，便于单独设置奖励专用套餐；未选择时按 7 天发放。</div>
        </el-form-item>
        <el-form-item label="每人最多奖励次数">
          <el-input-number v-model="setting.maxRewards" :min="1" :max="100" />
          <span class="hint">默认 3 次；奖励天数由所选套餐决定。</span>
        </el-form-item>
        <el-form-item label="当前奖励规则">
          <span class="reward-info">
            {{ rewardInfo.planName || '默认奖励会员' }} · {{ rewardInfo.days || 7 }} 天 / 次，最多
            {{ setting.maxRewards }} 次
          </span>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="saving" @click="saveSetting">保存配置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="block">
      <template #header>
        <div class="card-head">
          <span>奖励发放记录</span>
          <div class="toolbar">
            <el-input-number v-model="query.inviterUserId" :min="0" placeholder="推广人用户 ID" controls-position="right" style="width: 180px" />
            <el-button type="primary" @click="searchRewards">查询</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="rewardLoading" :data="rewards" stripe>
        <el-table-column prop="inviterUserId" label="推广人" width="110" />
        <el-table-column prop="inviteeUserId" label="被邀请人" width="110" />
        <el-table-column prop="orderNo" label="会员订单号" width="190" />
        <el-table-column prop="code" label="奖励兑换码" width="150" />
        <el-table-column label="奖励" min-width="160">
          <template #default="{ row }">{{ row.planName }}（{{ row.durationDays }} 天）</template>
        </el-table-column>
        <el-table-column label="发放时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
      </el-table>

      <el-pagination
        class="pager"
        layout="total, prev, pager, next, sizes"
        :total="rewardTotal"
        v-model:current-page="query.page"
        v-model:page-size="query.pageSize"
        @current-change="loadRewards"
        @size-change="searchRewards"
      />
    </el-card>
  </div>
</template>

<style scoped>
.block {
  margin-bottom: 16px;
}
.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.muted {
  color: #909399;
  font-size: 12px;
  font-weight: 400;
}
.hint {
  margin-left: 10px;
  color: #909399;
  font-size: 12px;
}
.reward-info {
  color: #c2703d;
}
.toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
}
.pager {
  margin-top: 16px;
  justify-content: flex-end;
}
</style>
