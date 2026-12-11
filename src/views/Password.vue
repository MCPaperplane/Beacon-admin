<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { api, clearAuth } from '../api'

const router = useRouter()
const formRef = ref<FormInstance>()
const loading = ref(false)
const form = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: ''
})

const rules: FormRules = {
  oldPassword: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 8, max: 64, message: '新密码长度为 8-64 位', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule: any, value: string, callback: (error?: Error) => void) => {
        if (value !== form.newPassword) {
          callback(new Error('两次输入的新密码不一致'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
}

async function submit() {
  if (!formRef.value) {
    return
  }
  try {
    await formRef.value.validate()
  } catch {
    return
  }
  if (form.oldPassword === form.newPassword) {
    ElMessage.warning('新密码不能与原密码相同')
    return
  }
  loading.value = true
  try {
    await api.put('/api/v1/admin/password', {
      oldPassword: form.oldPassword,
      newPassword: form.newPassword
    })
    clearAuth()
    ElMessage.success('密码已修改，请使用新密码重新登录')
    router.replace('/login')
  } catch (e: any) {
    ElMessage.error(e.message || '修改密码失败')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <el-card class="password-card" shadow="never">
    <template #header>
      <div class="head">
        <span class="head__title">修改密码</span>
        <span class="head__tip">修改成功后所有已登录设备会立即失效，需要使用新密码重新登录</span>
      </div>
    </template>

    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px" @submit.prevent>
      <el-form-item label="原密码" prop="oldPassword">
        <el-input v-model="form.oldPassword" type="password" show-password placeholder="请输入原密码" />
      </el-form-item>
      <el-form-item label="新密码" prop="newPassword">
        <el-input v-model="form.newPassword" type="password" show-password placeholder="8-64 位" />
      </el-form-item>
      <el-form-item label="确认新密码" prop="confirmPassword">
        <el-input v-model="form.confirmPassword" type="password" show-password placeholder="再次输入新密码" @keyup.enter="submit" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="submit">确认修改</el-button>
      </el-form-item>
    </el-form>
  </el-card>
</template>

<style scoped>
.password-card {
  max-width: 560px;
}
.head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.head__title {
  font-weight: 600;
}
.head__tip {
  color: #909399;
  font-size: 12px;
}
</style>
