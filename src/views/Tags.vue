<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'

const groups = ref<any[]>([])
const tags = ref<any[]>([])
const selectedGroupId = ref<number>(0)
const selectedTagId = ref<number>(0)
const loading = ref(false)

const selectedGroup = computed(() => groups.value.find((g) => g.id === selectedGroupId.value) || null)
const tagById = computed(() => new Map<number, any>(tags.value.map((tag) => [tag.id, tag])))
const selectedTag = computed(() => tagById.value.get(selectedTagId.value) || null)
const isTagMode = computed(() => !!selectedTag.value)

const currentTags = computed(() => {
  if (selectedTagId.value) {
    const groupIDs = descendantGroupIDs(selectedTagId.value)
    return tags.value.filter((tag) => groupIDs.has(tag.groupId))
  }
  return tags.value.filter((tag) => tag.groupId === selectedGroupId.value)
})
const tagTree = computed(() => buildTree(currentTags.value))

/** 标签节点视图按标签组顺序平铺，避免跨组时层级错乱。 */
const groupOrder = computed(() => new Map(bySort(groups.value).map((group, index) => [group.id, index])))
const aggregateRows = computed(() =>
  [...currentTags.value].sort((a, b) => {
    const ga = groupOrder.value.get(a.groupId) ?? 0
    const gb = groupOrder.value.get(b.groupId) ?? 0
    return ga - gb || (a.sort || 0) - (b.sort || 0) || a.id - b.id
  })
)
const aggregateGroupCount = computed(() => new Set(currentTags.value.map((tag) => tag.groupId)).size)

/** 标签组的所属标签名；顶级组显示「顶级」。 */
function parentNameOf(group: any): string {
  if (!group?.parentTagId) return '顶级'
  return tagById.value.get(group.parentTagId)?.name || `#${group.parentTagId}`
}

/** 标签选择项带上级路径，避免不同科目下的同名子组无法区分。 */
const parentTagOptions = computed(() =>
  tags.value.map((tag) => {
    const group = groups.value.find((g) => g.id === tag.groupId)
    return { id: tag.id, label: group ? `${parentNameOf(group)} / ${group.name} / ${tag.name}` : tag.name }
  })
)

interface TreeNode {
  key: string
  type: 'group' | 'tag'
  id: number
  name: string
  meta?: string
  raw: any
  children?: TreeNode[]
}

function bySort(list: any[]): any[] {
  return [...list].sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id)
}

/** 混合树：仅顶级标签组作为根节点，标签下再挂子标签组，逐层嵌套。 */
const groupTree = computed<TreeNode[]>(() => {
  const tagsByGroup = new Map<number, any[]>()
  for (const tag of tags.value) {
    const list = tagsByGroup.get(tag.groupId) || []
    list.push(tag)
    tagsByGroup.set(tag.groupId, list)
  }
  const groupsByParentTag = new Map<number, any[]>()
  for (const group of groups.value) {
    if (!group.parentTagId) continue
    const list = groupsByParentTag.get(group.parentTagId) || []
    list.push(group)
    groupsByParentTag.set(group.parentTagId, list)
  }

  const groupNode = (group: any): TreeNode => ({
    key: `g-${group.id}`,
    type: 'group',
    id: group.id,
    name: group.name,
    meta: `标签 ${countOf(group.id)} 个`,
    raw: group,
    children: bySort(tagsByGroup.get(group.id) || []).map(tagNode)
  })

  const tagNode = (tag: any): TreeNode => {
    const childGroups = bySort(groupsByParentTag.get(tag.id) || [])
    return {
      key: `t-${tag.id}`,
      type: 'tag',
      id: tag.id,
      name: tag.name,
      meta: childGroups.length ? `${childGroups.length} 个子组` : undefined,
      raw: tag,
      children: childGroups.map(groupNode)
    }
  }

  return bySort(groups.value.filter((group) => !group.parentTagId)).map(groupNode)
})

/** 展开当前选中节点所在的整条路径，未选中的分支保持收起。 */
const expandedKeys = computed(() =>
  selectedTagId.value ? tagPathKeys(selectedTagId.value) : groupPathKeys(selectedGroupId.value)
)

function groupPathKeys(groupID: number): string[] {
  const keys: string[] = []
  let group = groups.value.find((g) => g.id === groupID)
  let guard = 0
  while (group && guard++ < 50) {
    keys.push(`g-${group.id}`)
    if (!group.parentTagId) break
    const parentTag = tagById.value.get(group.parentTagId)
    if (!parentTag) break
    keys.push(`t-${parentTag.id}`)
    group = groups.value.find((g) => g.id === parentTag.groupId)
  }
  return keys
}

function tagPathKeys(tagID: number): string[] {
  const keys: string[] = []
  let tag = tagById.value.get(tagID)
  let guard = 0
  while (tag && guard++ < 50) {
    keys.push(`t-${tag.id}`)
    const group = groups.value.find((g) => g.id === tag.groupId)
    if (!group) break
    keys.push(`g-${group.id}`)
    if (!group.parentTagId) break
    tag = tagById.value.get(group.parentTagId)
  }
  return keys
}

const currentNodeKey = computed(() => {
  if (selectedTagId.value) return `t-${selectedTagId.value}`
  return selectedGroupId.value ? `g-${selectedGroupId.value}` : undefined
})

/** 点标签组切换右侧标签列表；点标签展示其下所有子组里的标签。 */
function onNodeClick(data: TreeNode, node: any) {
  if (data.type === 'group') {
    selectGroup(data.id)
    return
  }
  selectedTagId.value = data.id
  selectedGroupId.value = 0
  if (node) node.expanded = true
}

/** 标签节点下所有后代标签组（含多层嵌套），用于汇总右侧标签。 */
function descendantGroupIDs(tagID: number): Set<number> {
  const result = new Set<number>()
  const walk = (id: number) => {
    for (const group of groups.value) {
      if (group.parentTagId !== id || result.has(group.id)) continue
      result.add(group.id)
      for (const tag of tags.value) {
        if (tag.groupId === group.id) walk(tag.id)
      }
    }
  }
  walk(tagID)
  return result
}

function groupNameOf(groupID: number): string {
  return groups.value.find((group) => group.id === groupID)?.name || ''
}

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
    if (selectedTagId.value && !tags.value.some((tag) => tag.id === selectedTagId.value)) {
      selectedTagId.value = 0
    }
    if (!selectedTagId.value && !groups.value.some((g) => g.id === selectedGroupId.value)) {
      selectedGroupId.value = groups.value.find((g) => !g.parentTagId)?.id || groups.value[0]?.id || 0
    }
  } catch (e: any) {
    ElMessage.error(e.message || '加载标签数据失败')
  } finally {
    loading.value = false
  }
}

function selectGroup(id: number) {
  selectedTagId.value = 0
  selectedGroupId.value = id
}

// 通用弹窗
const dialogVisible = ref(false)
const dialogType = ref<'group' | 'tag'>('group')
const editingId = ref<number | null>(null)
const saving = ref(false)
const form = reactive<any>({})

/** 父标签候选已废弃：标签组改为挂在标签下，标签自身不再支持父子层级。 */

function openCreate(type: 'group' | 'tag', parentTagId = 0) {
  dialogType.value = type
  editingId.value = null
  Object.keys(form).forEach((k) => delete form[k])
  if (type === 'group') Object.assign(form, { parentTagId, code: '', name: '', selection: 'multiple', sort: 0, status: 1 })
  if (type === 'tag') Object.assign(form, { groupId: selectedGroupId.value, parentId: 0, code: '', name: '', sort: 0, status: 1 })
  dialogVisible.value = true
}

function openAddChildGroup(row: any) {
  openCreate('group', row.id)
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
      if (editingId.value) {
        await api.put(`/api/v1/admin/tag-groups/${editingId.value}`, form)
      } else {
        const created = await api.post('/api/v1/admin/tag-groups', form)
        if (created?.id) {
          selectedTagId.value = 0
          selectedGroupId.value = created.id
        }
      }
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
        <div v-if="groupTree.length" class="group-tree">
          <el-tree
            :data="groupTree"
            node-key="key"
            :props="{ label: 'name', children: 'children' }"
            :default-expanded-keys="expandedKeys"
            :current-node-key="currentNodeKey"
            :expand-on-click-node="false"
            highlight-current
            @node-click="onNodeClick"
          >
            <template #default="{ node, data }">
              <div class="tree-node" :class="`tree-node--${data.type}`">
                <div class="tree-node__main">
                  <span class="tree-node__name">{{ data.name }}</span>
                  <span v-if="data.type === 'tag'" class="tree-node__badge">标签</span>
                  <span v-if="data.meta" class="tree-node__meta">{{ data.meta }}</span>
                </div>
                <div v-if="data.type === 'group'" class="tree-node__ops">
                  <span class="op-btn" title="编辑" @click.stop="openEdit('group', data.raw)">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                  </span>
                  <span class="op-btn op-btn--danger" title="删除" @click.stop="remove('group', data.raw)">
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
            </template>
          </el-tree>
        </div>
        <el-empty v-else description="暂无标签组" :image-size="80" />
      </aside>

      <section class="catalog__main">
        <template v-if="selectedGroup || selectedTag">
          <div class="catalog__main-head">
            <div>
              <div class="catalog__crumbs">
                {{ isTagMode ? `标签：${selectedTag?.name}` : `标签组：${selectedGroup?.name}` }}
              </div>
              <div v-if="isTagMode" class="catalog__sub">
                {{ selectedTag?.code ? `${selectedTag.code} · ` : '' }}下级标签 {{ currentTags.length }} 个 ·
                跨 {{ aggregateGroupCount }} 个标签组
              </div>
              <div v-else-if="selectedGroup" class="catalog__sub">
                {{ selectedGroup.parentTagId ? `挂在「${parentNameOf(selectedGroup)}」下` : '顶级筛选维度' }}
                · {{ selectionText(selectedGroup.selection) }} · 标签 {{ currentTags.length }} 个 · {{ selectedGroup.code }}
              </div>
            </div>
            <div v-if="!isTagMode" class="catalog__actions">
              <el-button type="primary" @click="openCreate('tag')">新增标签</el-button>
            </div>
          </div>

          <el-table
            :data="isTagMode ? aggregateRows : tagTree"
            row-key="id"
            :tree-props="{ children: 'children' }"
            :default-expand-all="!isTagMode"
            border
          >
            <el-table-column v-if="isTagMode" label="所属标签组" width="160">
              <template #default="{ row }">{{ groupNameOf(row.groupId) }}</template>
            </el-table-column>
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
                <el-button link type="primary" @click="openAddChildGroup(row)">添加子标签组</el-button>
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
          <el-form-item label="所属标签">
            <el-select v-model="form.parentTagId" filterable placeholder="顶级筛选维度" style="width: 100%">
              <el-option label="无（顶级筛选维度）" :value="0" />
              <el-option v-for="t in parentTagOptions" :key="t.id" :label="t.label" :value="t.id" />
            </el-select>
          </el-form-item>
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
            <el-select v-model="form.groupId" filterable>
              <el-option v-for="g in groups" :key="g.id" :label="g.name" :value="g.id" />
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
  width: 300px;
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

.group-tree {
  margin-top: 4px;
  max-height: calc(100vh - 240px);
  overflow: auto;
}

.group-tree :deep(.el-tree-node__content) {
  height: auto;
  min-height: 32px;
  padding-right: 8px;
  border-radius: 6px;
}

.group-tree :deep(.el-tree-node__label) {
  display: flex;
  flex: 1;
  min-width: 0;
}

.tree-node {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  padding: 4px 0;
}

.tree-node__main {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.tree-node__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-node--group .tree-node__name {
  font-size: 14px;
  font-weight: 500;
}

.tree-node--tag .tree-node__name {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.tree-node__badge {
  flex: none;
  padding: 0 4px;
  font-size: 11px;
  line-height: 16px;
  color: var(--el-text-color-secondary);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.tree-node__meta {
  flex: none;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.tree-node__ops {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  opacity: 0;
  transition: opacity 0.2s;
}

.group-tree :deep(.el-tree-node__content:hover) .tree-node__ops,
.group-tree :deep(.el-tree-node.is-current > .el-tree-node__content) .tree-node__ops {
  opacity: 1;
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
