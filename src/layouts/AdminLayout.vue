<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { api, clearAuth, getAdminProfile } from '../api'

const route = useRoute()
const router = useRouter()
const profile = ref(getAdminProfile() || {})
const activeMenu = computed(() => route.path)

function logout() {
  clearAuth()
  ElMessage.success('已退出登录')
  router.push('/login')
}
</script>

<template>
  <el-container class="layout">
    <el-aside width="220px" class="aside">
      <div class="brand">Beacon 管理后台</div>
      <el-menu :default-active="activeMenu" router class="menu" background-color="#1f2d3d" text-color="#c0c4cc" active-text-color="#409eff">
        <el-menu-item index="/dashboard">数据看板</el-menu-item>
        <el-menu-item index="/users">用户管理</el-menu-item>
        <el-menu-item index="/questions">题库管理</el-menu-item>
        <el-menu-item index="/question-reports">题目报错</el-menu-item>
        <el-sub-menu index="review">
          <template #title>审核</template>
          <el-menu-item index="/user-questions">用户题目</el-menu-item>
          <el-menu-item index="/user-solutions">用户题解</el-menu-item>
          <el-menu-item index="/feedbacks">用户反馈</el-menu-item>
        </el-sub-menu>
        <el-menu-item index="/tags">标签配置</el-menu-item>
        <el-sub-menu index="membership">
          <template #title>会员管理</template>
          <el-menu-item index="/membership/plans">会员配置</el-menu-item>
          <el-menu-item index="/membership/orders">会员订单</el-menu-item>
          <el-menu-item index="/membership/records">会员明细</el-menu-item>
          <el-menu-item index="/membership/referral">邀请返佣</el-menu-item>
          <el-menu-item index="/membership/redeem-codes">会员兑换码</el-menu-item>
          <el-menu-item index="/membership/promotion">推广送会员</el-menu-item>
        </el-sub-menu>
        <el-menu-item index="/refunds">售后工单</el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="header">
        <span class="title">{{ route.meta.title || '' }}</span>
        <div class="right">
          <span class="name">{{ profile.displayName || profile.username || '管理员' }}</span>
          <el-button link type="primary" @click="router.push('/password')">修改密码</el-button>
          <el-button link type="primary" @click="logout">退出登录</el-button>
        </div>
      </el-header>
      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.layout {
  height: 100%;
}
.aside {
  background: #1f2d3d;
}
.brand {
  height: 60px;
  line-height: 60px;
  text-align: center;
  color: #fff;
  font-weight: 600;
  font-size: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.menu {
  border-right: none;
}
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #fff;
  border-bottom: 1px solid #ebeef5;
}
.title {
  font-size: 16px;
  font-weight: 600;
}
.right {
  display: flex;
  align-items: center;
  gap: 12px;
}
.name {
  color: #606266;
}
.main {
  padding: 20px;
}
</style>
