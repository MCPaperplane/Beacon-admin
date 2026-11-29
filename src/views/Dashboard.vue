<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { api } from '../api'
import { formatMoney } from '../utils'

const data = ref<any>({})
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    data.value = await api.get('/api/v1/admin/dashboard')
  } catch (e: any) {
    ElMessage.error(e.message || '加载看板失败')
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-loading="loading">
    <el-row :gutter="16">
      <el-col :span="6">
        <el-card shadow="hover"><div class="label">总用户数</div><div class="value">{{ data.totalUsers || 0 }}</div></el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover"><div class="label">会员数</div><div class="value">{{ data.memberCount || 0 }}</div></el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover"><div class="label">今日新增用户</div><div class="value">{{ data.todayNewUsers || 0 }}</div></el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover"><div class="label">待处理售后</div><div class="value">{{ data.pendingRefunds || 0 }}</div></el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" class="second">
      <el-col :span="6">
        <el-card shadow="hover"><div class="label">今日支付订单</div><div class="value">{{ data.todayPaidOrders || 0 }}</div></el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover"><div class="label">今日支付金额</div><div class="value">{{ formatMoney(data.todayPaidAmountFen) }}</div></el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover"><div class="label">累计支付金额</div><div class="value">{{ formatMoney(data.totalPaidAmountFen) }}</div></el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover"><div class="label">今日会员订单</div><div class="value">{{ data.todayMembershipOrders || 0 }}</div></el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.label {
  color: #909399;
  font-size: 13px;
}
.value {
  font-size: 26px;
  font-weight: 600;
  margin-top: 8px;
}
.second {
  margin-top: 16px;
}
</style>
