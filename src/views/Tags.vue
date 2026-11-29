<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'

const groups = ref<any[]>([])
const tags = ref<any[]>([])
const selectedGroupId = ref<number>(0)
const loading = ref(false)

const selectedGroup = computed(() => groups.value.find((g) => g.id === selectedGroupId.value) || null)
const currentTags = computed(() => tags.value.filter((tag) => tag.groupId === selectedGroupId.value))
const tagTree = computed(() => buildTree(currentTags.value))

/** 把同组标签按 parentId 组装成树，供表格展开下级。 */
function buildTree(list: any[]): any[] {
  const nodes = list.map((tag) => ({ ...tag, children: [] as any[] }))
  const byId = new Map<number, any>(nodes.map((node) => [node.id, node]))
  const roots: any[] = []
  nodes.forEach((node) => {
    const parent = node.parentId ? byId.get(node.parentId) : undefined
    if (parent && parent.id !== node.id) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  })
  const prune = (rows: any[]) => {
    rows.forEach((row) => {
      prune(row.children)
      if (!row.children.length) delete row.children
    })
  }
  prune(roots)
  return roots
}

function countOf(groupId: number): number {
  return tags.value.filter((tag) => tag.groupId === groupId).length
}

function selectionText(value: string): string {
  return value === 'single' ? '单选' : '多选'
}

async function loadAll() {
  loading.value = true
  try {
    const [groupResp, tagResp] = await Promise.all([
      api.get('/api/v1/admin/tag-groups'),
      api.get('/api/v1/admin/tags')
    ])
    groups.value = groupResp || []
    tags.value = tagResp || []
    if (!groups.value.some((g) => g.id === selectedGroupId.value)) {
      selectedGroupId.value = groups.value[0]?.id || 0
    }
  } catch (e: any) {
    ElMessage.error(e.message || '加载标签数据失败')
  } finally {
    loading.value = false
  }
}

function selectGroup(id: number) {
  selectedGroupId.value = id
}

// 通用弹窗
const dialogVisible = ref(false)
const dialogType = ref<'group' | 'tag'>('group')
const editingId = ref<number | null>(null)
const saving = ref(false)
const form = reactive<any>({})

/** 父标签候选：同组内、排除自身，0 表示顶级。 */
const parentOptions = computed(() =>
  tags.value.filter((tag) => tag.groupId === form.groupId && tag.id !== editingId.value)
)

function openCreate(type: 'group' | 'tag', parentId = 0) {
  dialogType.value = type
  editingId.value = null
  Object.keys(form).forEach((k) => delete form[k])
  if (type === 'group') Object.assign(form, { code: '', name: '', selection: 'multiple', sort: 0, status: 1 })
  if (type === 'tag') Object.assign(form, { groupId: selectedGroupId.value, parentId, code: '', name: '', sort: 0, status: 1 })
  dialogVisible.value = true
}

function openAddChild(row: any) {
  openCreate('tag', row.id)
}

function openEdit(type: 'group' | 'tag', row: any) {
  dialogType.value = type
  editingId.value = row.id
  Object.keys(form).forEach((k) => delete form[k])
  Object.assign(form, JSON.parse(JSON.stringify(row)))
  dialogVisible.value = true
}

function titleOf() {
  const name = dialogType.value === 'group' ? '标签组' : '标签'
  return `${editingId.value ? '编辑' : '新增'}${name}`
}

async function save() {
  saving.value = true
  try {
    if (dialogType.value === 'group') {
      if (editingId.value) await api.put(`/api/v1/admin/tag-groups/${editingId.value}`, form)
      else await api.post('/api/v1/admin/tag-groups', form)
    } else {
      if (editingId.value) await api.put(`/api/v1/admin/tags/${editingId.value}`, form)
      else await api.post('/api/v1/admin/tags', form)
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

async function remove(type: 'group' | 'tag', row: any) {
  const path = type === 'group' ? 'tag-groups' : 'tags'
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
  <el-card v-loading="loading" class="catalog">
    <div class="catalog__body">
      <aside class="catalog__side">
        <div class="catalog__side-head">
          <span class="catalog__side-title">标签组</span>
          <el-button size="small" type="primary" plain @click="openCreate('group')">新增</el-button>
        </div>
        <div v-if="groups.length" class="group-list">
          <div
            v-for="group in groups"
            :key="group.id"
            class="group-item"
            :class="{ 'group-item--active': group.id === selectedGroupId }"
            @click="selectGroup(group.id)"
          >
            <div class="group-item__main">
              <div class="group-item__name">{{ group.name }}</div>
              <div class="group-item__meta">#{{ group.id }} · 标签 {{ countOf(group.id) }} 个 · {{ group.code }}</div>
            </div>
            <div class="group-item__ops">
              <span class="op-btn" title="编辑" @click.stop="openEdit('group', group)">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </span>
              <span class="op-btn op-btn--danger" title="删除" @click.stop="remove('group', group)">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 6h18" />
                  <path d="M8 6V4h8v2" />
                  <path d="M19 6l-1 14H6L5 6" />
                  <path d="M10 11v6" />
                  <path d="M14 11v6" />
                </svg>
              </span>
            </div>
          </div>
        </div>
        <el-empty v-else description="暂无标签组" :image-size="80" />
      </aside>

      <section class="catalog__main">
        <template v-if="selectedGroup">
          <div class="catalog__main-head">
            <div>
              <div class="catalog__crumbs">标签组：{{ selectedGroup.name }}</div>
              <div class="catalog__sub">
                编码 {{ selectedGroup.code }} · {{ selectionText(selectedGroup.selection) }} · 标签 {{ currentTags.length }} 个
              </div>
            </div>
            <div class="catalog__actions">
              <el-button type="primary" @click="openCreate('tag')">新增标签</el-button>
            </div>
          </div>

          <el-table :data="tagTree" row-key="id" :tree-props="{ children: 'children' }" default-expand-all border>
            <el-table-column prop="sort" label="排序" width="80" />
            <el-table-column label="标签名称" min-width="220">
              <template #default="{ row }">
                <span>{{ row.name }}</span>
                <span class="cell-code">{{ row.code }}</span>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="230" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="openEdit('tag', row)">编辑</el-button>
                <el-button link type="primary" @click="openAddChild(row)">添加子标签</el-button>
                <el-button link type="danger" @click="remove('tag', row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="catalog__footer">共 {{ currentTags.length }} 个标签</div>
        </template>
        <el-empty v-else description="请先创建标签组" />
      </section>
    </div>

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
          <el-form-item label="父标签">
            <el-select v-model="form.parentId" placeholder="无（顶级标签）" style="width: 100%">
              <el-option label="无（顶级标签）" :value="0" />
              <el-option v-for="t in parentOptions" :key="t.id" :label="t.name" :value="t.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="编码"><el-input v-model="form.code" /></el-form-item>
          <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
        </template>

        <el-form-item label="排序"><el-input-number v-model="form.sort" :min="0" /></el-form-item>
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
.catalog__body {
  display: flex;
  gap: 16px;
  align-items: stretch;
  min-height: 520px;
}

.catalog__side {
  width: 240px;
  flex: none;
  border-right: 1px solid var(--el-border-color-lighter);
  padding-right: 16px;
}

.catalog__side-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.catalog__side-title {
  font-size: 14px;
  font-weight: 600;
}

.group-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.group-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 6px;
  cursor: pointer;
  border: 1px solid transparent;
  transition: background-color 0.2s, border-color 0.2s;
}

.group-item:hover {
  background: var(--el-fill-color-light);
}

.group-item--active {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-7);
}

.group-item__main {
  min-width: 0;
}

.group-item__name {
  font-size: 14px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-item__meta {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.group-item__ops {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.op-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 4px;
  color: var(--el-text-color-secondary);
  transition: color 0.2s, background-color 0.2s;
}

.op-btn:hover {
  background: var(--el-fill-color);
  color: var(--el-color-primary);
}

.op-btn--danger {
  color: var(--el-color-danger);
}

.op-btn--danger:hover {
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
}

.catalog__main {
  flex: 1;
  min-width: 0;
}

.catalog__main-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.catalog__crumbs {
  font-size: 15px;
  font-weight: 600;
}

.catalog__sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.catalog__actions {
  display: flex;
  gap: 8px;
  flex: none;
}

.cell-code {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.catalog__footer {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: right;
}
</style>
