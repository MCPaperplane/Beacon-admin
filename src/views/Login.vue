<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import QRCode from 'qrcode'
import { api, saveAuth } from '../api'

const route = useRoute()
const router = useRouter()

const qrImage = ref('')
const qrLoading = ref(false)
const mock = ref(false)
const unionid = ref('')
const mockLoading = ref(false)

const loginForm = reactive({ username: '', password: '' })
const loginLoading = ref(false)

async function finishLogin(token: string, expireAt?: string) {
  saveAuth(token)
  try {
    const profile = await api.get('/api/v1/admin/profile')
    saveAuth(token, profile)
  } catch {
    // 资料拉取失败不阻塞登录，进入后台后可重试。
  }
  ElMessage.success('登录成功')
  router.replace('/dashboard')
  void expireAt
}

async function loadQR() {
  qrLoading.value = true
  try {
    const data = await api.get('/api/v1/admin/auth/wechat/qr')
    mock.value = !!data.mock
    if (data.authorizeUrl) {
      qrImage.value = await QRCode.toDataURL(data.authorizeUrl, { width: 220, margin: 1 })
    } else {
      qrImage.value = ''
    }
  } catch (e: any) {
    ElMessage.error(e.message || '获取扫码登录地址失败')
  } finally {
    qrLoading.value = false
  }
}

async function mockLogin() {
  if (!unionid.value.trim()) {
    ElMessage.warning('请输入 unionid')
    return
  }
  mockLoading.value = true
  try {
    const data = await api.post('/api/v1/admin/auth/wechat/mock', { unionid: unionid.value.trim() })
    saveAuth(data.token, data.admin)
    ElMessage.success('登录成功')
    router.replace('/dashboard')
  } catch (e: any) {
    ElMessage.error(e.message || '登录失败')
  } finally {
    mockLoading.value = false
  }
}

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

onMounted(async () => {
  const { token, error } = route.query
  if (typeof error === 'string' && error) {
    ElMessage.error(error)
  }
  if (typeof token === 'string' && token) {
    await finishLogin(token, typeof route.query.expireAt === 'string' ? route.query.expireAt : undefined)
    return
  }
  await loadQR()
})
</script>

<template>
  <div class="login-page">
    <el-card class="login-card" shadow="always">
      <div class="head">
        <h2>Beacon 管理后台</h2>
        <p>请使用微信扫码登录</p>
      </div>

      <div class="qr-wrap">
        <div v-if="qrLoading" class="qr-tip">二维码加载中…</div>
        <img v-else-if="qrImage" :src="qrImage" alt="微信扫码登录" class="qr" />
        <div v-else class="qr-tip">未配置微信扫码登录，请使用账号密码</div>
      </div>

      <el-divider>其他方式</el-divider>

      <el-form v-if="mock" label-position="top" @submit.prevent>
        <el-form-item label="本地调试 unionid（需在后端白名单内）">
          <el-input v-model="unionid" placeholder="请输入 unionid" @keyup.enter="mockLogin" />
        </el-form-item>
        <el-button type="success" :loading="mockLoading" class="full" @click="mockLogin">模拟微信登录</el-button>
      </el-form>

      <el-form label-position="top" class="pwd-form" @submit.prevent>
        <el-form-item label="账号">
          <el-input v-model="loginForm.username" placeholder="管理员账号" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input v-model="loginForm.password" type="password" placeholder="密码" show-password @keyup.enter="passwordLogin" />
        </el-form-item>
        <el-button type="primary" :loading="loginLoading" class="full" @click="passwordLogin">账号密码登录</el-button>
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
  margin: 0 0 16px;
}
.qr-wrap {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 220px;
}
.qr {
  width: 220px;
  height: 220px;
}
.qr-tip {
  color: #909399;
  text-align: center;
}
.full {
  width: 100%;
}
.pwd-form {
  margin-top: 4px;
}
</style>
