<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'

const activeTab = ref('groups')

const groups = ref<any[]>([])
const tags = ref<any[]>([])
const knowledgePoints = ref<any[]>([])
const tagFilterGroup = ref<number | ''>('')
const loading = ref(false)

async function loadGroups() {
  try {
    groups.value = (await api.get('/api/v1/admin/tag-groups')) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载标签组失败')
  }
}

async function loadTags() {
  try {
    tags.value = (await api.get('/api/v1/admin/tags', tagFilterGroup.value ? { groupId: tagFilterGroup.value } : {})) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载标签失败')
  }
}

async function loadKnowledge() {
  try {
    knowledgePoints.value = (await api.get('/api/v1/admin/knowledge-points')) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载知识点失败')
  }
}

async function loadAll() {
  loading.value = true
  await Promise.all([loadGroups(), loadTags(), loadKnowledge()])
  loading.value = false
}

// 通用弹窗
const dialogVisible = ref(false)
const dialogType = ref<'group' | 'tag' | 'kp'>('group')
const editingId = ref<number | null>(null)
const saving = ref(false)
const form = reactive<any>({})

function openCreate(type: 'group' | 'tag' | 'kp') {
  dialogType.value = type
  editingId.value = null
  Object.keys(form).forEach((k) => delete form[k])
  if (type === 'group') Object.assign(form, { code: '', name: '', selection: 'multiple', sort: 0, status: 1 })
  if (type === 'tag') Object.assign(form, { groupId: groups.value[0]?.id || 0, parentId: 0, code: '', name: '', sort: 0, status: 1 })
  if (type === 'kp') Object.assign(form, { name: '', summary: '', sort: 0, status: 1 })
  dialogVisible.value = true
}

function openEdit(type: 'group' | 'tag' | 'kp', row: any) {
  dialogType.value = type
  editingId.value = row.id
  Object.keys(form).forEach((k) => delete form[k])
  Object.assign(form, JSON.parse(JSON.stringify(row)))
  dialogVisible.value = true
}

function titleOf() {
  const name = dialogType.value === 'group' ? '标签组' : dialogType.value === 'tag' ? '标签' : '知识点'
  return `${editingId.value ? '编辑' : '新增'}${name}`
}

async function save() {
  saving.value = true
  try {
    if (dialogType.value === 'group') {
      if (editingId.value) await api.put(`/api/v1/admin/tag-groups/${editingId.value}`, form)
      else await api.post('/api/v1/admin/tag-groups', form)
    } else if (dialogType.value === 'tag') {
      if (editingId.value) await api.put(`/api/v1/admin/tags/${editingId.value}`, form)
      else await api.post('/api/v1/admin/tags', form)
    } else {
      if (editingId.value) await api.put(`/api/v1/admin/knowledge-points/${editingId.value}`, form)
      else await api.post('/api/v1/admin/knowledge-points', form)
    }
    ElMessage.success('保存成功')
    dialogVisible.value = false
    await loadAll()
  } catch (e: any) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function remove(type: 'group' | 'tag' | 'kp', row: any) {
  const path = type === 'group' ? 'tag-groups' : type === 'tag' ? 'tags' : 'knowledge-points'
  try {
    await ElMessageBox.confirm(`确认删除「${row.name}」？`, '提示', { type: 'warning' })
    await api.delete(`/api/v1/admin/${path}/${row.id}`)
    ElMessage.success('已删除')
    await loadAll()
  } catch {
    // 取消或失败
  }
}

onMounted(loadAll)
</script>

<template>
  <el-card v-loading="loading">
    <el-tabs v-model="activeTab">
      <el-tab-pane label="标签组" name="groups">
        <div class="toolbar">
          <el-button type="success" @click="openCreate('group')">新增标签组</el-button>
        </div>
        <el-table :data="groups" border>
          <el-table-column prop="id" label="ID" width="70" />
          <el-table-column prop="code" label="编码" width="140" />
          <el-table-column prop="name" label="名称" min-width="120" />
          <el-table-column prop="selection" label="选择方式" width="110" />
          <el-table-column prop="sort" label="排序" width="80" />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="150">
            <template #default="{ row }">
              <el-button link type="primary" @click="openEdit('group', row)">编辑</el-button>
              <el-button link type="danger" @click="remove('group', row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="标签" name="tags">
        <div class="toolbar">
          <el-select v-model="tagFilterGroup" placeholder="全部标签组" clearable style="width: 200px" @change="loadTags">
            <el-option v-for="g in groups" :key="g.id" :label="g.name" :value="g.id" />
          </el-select>
          <el-button type="success" @click="openCreate('tag')">新增标签</el-button>
        </div>
        <el-table :data="tags" border>
          <el-table-column prop="id" label="ID" width="70" />
          <el-table-column prop="groupId" label="标签组" width="90" />
          <el-table-column prop="parentId" label="父标签" width="90" />
          <el-table-column prop="code" label="编码" width="140" />
          <el-table-column prop="name" label="名称" min-width="140" />
          <el-table-column prop="sort" label="排序" width="80" />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="150">
            <template #default="{ row }">
              <el-button link type="primary" @click="openEdit('tag', row)">编辑</el-button>
              <el-button link type="danger" @click="remove('tag', row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="知识点" name="kp">
        <div class="toolbar">
          <el-button type="success" @click="openCreate('kp')">新增知识点</el-button>
        </div>
        <el-table :data="knowledgePoints" border>
          <el-table-column prop="id" label="ID" width="70" />
          <el-table-column prop="name" label="名称" min-width="140" />
          <el-table-column prop="summary" label="摘要" min-width="240" show-overflow-tooltip />
          <el-table-column prop="sort" label="排序" width="80" />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="150">
            <template #default="{ row }">
              <el-button link type="primary" @click="openEdit('kp', row)">编辑</el-button>
              <el-button link type="danger" @click="remove('kp', row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="dialogVisible" :title="titleOf()" width="520px">
      <el-form label-width="90px">
        <template v-if="dialogType === 'group'">
          <el-form-item label="编码"><el-input v-model="form.code" /></el-form-item>
          <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
          <el-form-item label="选择方式">
            <el-select v-model="form.selection">
              <el-option label="单选" value="single" />
              <el-option label="多选" value="multiple" />
            </el-select>
          </el-form-item>
        </template>

        <template v-if="dialogType === 'tag'">
          <el-form-item label="标签组">
            <el-select v-model="form.groupId">
              <el-option v-for="g in groups" :key="g.id" :label="g.name" :value="g.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="父标签ID"><el-input-number v-model="form.parentId" :min="0" /></el-form-item>
          <el-form-item label="编码"><el-input v-model="form.code" /></el-form-item>
          <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
        </template>

        <template v-if="dialogType === 'kp'">
          <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
          <el-form-item label="摘要"><el-input v-model="form.summary" type="textarea" :rows="2" /></el-form-item>
        </template>

        <el-form-item v-if="dialogType !== 'kp'" label="排序"><el-input-number v-model="form.sort" :min="0" /></el-form-item>
        <el-form-item v-if="dialogType === 'kp'" label="排序"><el-input-number v-model="form.sort" :min="0" /></el-form-item>
        <el-form-item label="状态">
          <el-switch v-model="form.status" :active-value="1" :inactive-value="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<style scoped>
.toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}
</style>
