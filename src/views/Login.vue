<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { api, saveAuth } from '../api'

const router = useRouter()

const loginForm = reactive({ username: '', password: '' })
const loginLoading = ref(false)

async function passwordLogin() {
  if (!loginForm.username || !loginForm.password) {
    ElMessage.warning('请输入账号和密码')
    return
  }
  loginLoading.value = true
  try {
    const data = await api.post('/api/v1/admin/auth/login', loginForm)
    saveAuth(data.token, data.admin)
    ElMessage.success('登录成功')
    router.replace('/dashboard')
  } catch (e: any) {
    ElMessage.error(e.message || '登录失败')
  } finally {
    loginLoading.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <el-card class="login-card" shadow="always">
      <div class="head">
        <h2>Beacon 管理后台</h2>
        <p>请使用账号密码登录</p>
      </div>

      <el-form label-position="top" @submit.prevent>
        <el-form-item label="账号">
          <el-input v-model="loginForm.username" placeholder="管理员账号" @keyup.enter="passwordLogin" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input v-model="loginForm.password" type="password" placeholder="管理员密码" show-password @keyup.enter="passwordLogin" />
        </el-form-item>
        <el-button type="primary" :loading="loginLoading" class="full" @click="passwordLogin">登录</el-button>
      </el-form>
    </el-card>
  </div>
</template>

<style scoped>
.login-page {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #1f2d3d 0%, #2c3e50 100%);
}
.login-card {
  width: 420px;
  padding: 8px 12px;
}
.head {
  text-align: center;
}
.head h2 {
  margin: 8px 0;
}
.head p {
  color: #909399;
  margin: 0 0 24px;
}
.full {
  width: 100%;
}
</style>
