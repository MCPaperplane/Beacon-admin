<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api'
import { uploadMedia } from '../media'
import { formatMoney } from '../utils'

const activeTab = ref('plans')
const loading = ref(false)
const plans = ref<any[]>([])
const channels = ref<any[]>([])
const trialCards = ref<any[]>([])

async function loadPlans() {
  try {
    plans.value = (await api.get('/api/v1/admin/membership/plans')) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载套餐失败')
  }
}
async function loadChannels() {
  try {
    channels.value = (await api.get('/api/v1/admin/membership/channels')) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载渠道失败')
  }
}
async function loadTrialCards() {
  try {
    trialCards.value = (await api.get('/api/v1/admin/membership/trial-cards')) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载体验卡失败')
  }
}

async function loadAll() {
  loading.value = true
  await Promise.all([loadPlans(), loadChannels(), loadTrialCards()])
  loading.value = false
}

const dialogVisible = ref(false)
const dialogType = ref<'plan' | 'channel' | 'trial'>('plan')
const editingId = ref<number | null>(null)
const saving = ref(false)
const uploadingQr = ref(false)
const form = reactive<any>({})
const benefitsText = ref('')

function openCreate(type: 'plan' | 'channel' | 'trial') {
  dialogType.value = type
  editingId.value = null
  Object.keys(form).forEach((k) => delete form[k])
  benefitsText.value = ''
  if (type === 'plan') {
    Object.assign(form, { name: '', description: '', durationDays: 30, priceFen: 0, activityPriceFen: 0, activityName: '', originPriceFen: 0, badge: '', benefits: [], status: 1, sort: 0, memberGroupQr: '' })
  } else if (type === 'channel') {
    Object.assign(form, { code: '', name: '', status: 1, sort: 0 })
  } else {
    Object.assign(form, { code: '', name: '', durationDays: 7, totalStock: 0, perUserLimit: 1, autoOffer: false, status: 1 })
  }
  dialogVisible.value = true
}

function openEdit(type: 'plan' | 'channel' | 'trial', row: any) {
  dialogType.value = type
  editingId.value = row.id
  Object.keys(form).forEach((k) => delete form[k])
  Object.assign(form, JSON.parse(JSON.stringify(row)))
  benefitsText.value = (row.benefits || []).join('\n')
  dialogVisible.value = true
}

async function save() {
  if (dialogType.value === 'plan') {
    form.benefits = benefitsText.value.split('\n').map((s) => s.trim()).filter(Boolean)
  }
  saving.value = true
  try {
    if (dialogType.value === 'plan') {
      if (editingId.value) await api.put(`/api/v1/admin/membership/plans/${editingId.value}`, form)
      else await api.post('/api/v1/admin/membership/plans', form)
    } else if (dialogType.value === 'channel') {
      if (editingId.value) await api.put(`/api/v1/admin/membership/channels/${editingId.value}`, form)
      else await api.post('/api/v1/admin/membership/channels', form)
    } else {
      if (editingId.value) await api.put(`/api/v1/admin/membership/trial-cards/${editingId.value}`, form)
      else await api.post('/api/v1/admin/membership/trial-cards', form)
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

async function remove(type: 'plan' | 'channel' | 'trial', row: any) {
  const path = type === 'plan' ? 'plans' : type === 'channel' ? 'channels' : 'trial-cards'
  try {
    await ElMessageBox.confirm(`确认删除「${row.name}」？`, '提示', { type: 'warning' })
    await api.delete(`/api/v1/admin/membership/${path}/${row.id}`)
    ElMessage.success('已删除')
    await loadAll()
  } catch {
    // 取消或失败
  }
}

/** 上传套餐的会员专属群二维码图片。 */
async function uploadMemberGroupQr(event: any) {
  const file = event?.raw || event?.target?.files?.[0] || event?.file || null
  if (!file) {
    return
  }
  uploadingQr.value = true
  try {
    const resp = await uploadMedia(file)
    if (resp?.url) {
      form.memberGroupQr = resp.url
      ElMessage.success('二维码上传成功')
    }
  } catch (e: any) {
    ElMessage.error(e.message || '二维码上传失败')
  } finally {
    uploadingQr.value = false
  }
}

function clearMemberGroupQr() {
  form.memberGroupQr = ''
}

function titleOf() {
  const name = dialogType.value === 'plan' ? '套餐' : dialogType.value === 'channel' ? '渠道' : '体验卡'
  return `${editingId.value ? '编辑' : '新增'}${name}`
}

const versionsVisible = ref(false)
const versions = ref<any[]>([])
const versionPlan = ref<any>(null)

async function openVersions(row: any) {
  versionPlan.value = row
  versionsVisible.value = true
  try {
    versions.value = (await api.get(`/api/v1/admin/membership/plans/${row.id}/versions`)) || []
  } catch (e: any) {
    ElMessage.error(e.message || '加载版本失败')
  }
}

onMounted(loadAll)
</script>

<template>
  <el-card v-loading="loading">
    <el-tabs v-model="activeTab">
      <el-tab-pane label="会员套餐" name="plans">
        <div class="toolbar">
          <el-button type="success" @click="openCreate('plan')">新增套餐</el-button>
        </div>
        <el-table :data="plans" border>
          <el-table-column prop="id" label="ID" width="70" />
          <el-table-column prop="name" label="名称" min-width="140" />
          <el-table-column prop="version" label="版本" width="70" />
          <el-table-column prop="durationDays" label="时长(天)" width="100" />
          <el-table-column label="虚拟道具ID" width="140">
            <template #header>
              <el-tooltip content="在微信公众平台虚拟支付-道具配置中按该ID创建道具，道具价格需与此处售价一致" placement="top">
                <span>虚拟道具ID</span>
              </el-tooltip>
            </template>
            <template #default="{ row }">{{ row.virtualGoodsId }}</template>
          </el-table-column>
          <el-table-column label="售价" width="110">
            <template #default="{ row }">{{ formatMoney(row.priceFen) }}</template>
          </el-table-column>
          <el-table-column label="活动价" width="120">
            <template #default="{ row }">
              <span v-if="row.activityPriceFen > 0">{{ formatMoney(row.activityPriceFen) }}</span>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column prop="activityName" label="活动名称" width="120" />
          <el-table-column label="原价" width="110">
            <template #default="{ row }">{{ formatMoney(row.originPriceFen) }}</template>
          </el-table-column>
          <el-table-column prop="badge" label="角标" width="100" />
          <el-table-column label="专属群" width="90">
            <template #default="{ row }">
              <el-tag :type="row.memberGroupQr ? 'success' : 'info'">{{ row.memberGroupQr ? '已配置' : '未配置' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="sort" label="排序" width="80" />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="210" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openEdit('plan', row)">编辑</el-button>
              <el-button link type="info" @click="openVersions(row)">版本</el-button>
              <el-button link type="danger" @click="remove('plan', row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="渠道" name="channels">
        <div class="toolbar">
          <el-button type="success" @click="openCreate('channel')">新增渠道</el-button>
        </div>
        <el-table :data="channels" border>
          <el-table-column prop="id" label="ID" width="70" />
          <el-table-column prop="code" label="编码" width="160" />
          <el-table-column prop="name" label="名称" min-width="160" />
          <el-table-column prop="sort" label="排序" width="80" />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="150">
            <template #default="{ row }">
              <el-button link type="primary" @click="openEdit('channel', row)">编辑</el-button>
              <el-button link type="danger" @click="remove('channel', row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="体验卡" name="trials">
        <div class="toolbar">
          <el-button type="success" @click="openCreate('trial')">新增体验卡</el-button>
        </div>
        <el-table :data="trialCards" border>
          <el-table-column prop="id" label="ID" width="70" />
          <el-table-column prop="code" label="编码" width="140" />
          <el-table-column prop="name" label="名称" min-width="140" />
          <el-table-column prop="durationDays" label="时长(天)" width="100" />
          <el-table-column prop="totalStock" label="库存" width="90" />
          <el-table-column prop="claimedCount" label="已领" width="90" />
          <el-table-column prop="perUserLimit" label="限领" width="80" />
          <el-table-column label="自动发放" width="100">
            <template #default="{ row }">
              <el-tag :type="row.autoOffer ? 'warning' : 'info'">{{ row.autoOffer ? '是' : '否' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="150" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openEdit('trial', row)">编辑</el-button>
              <el-button link type="danger" @click="remove('trial', row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="dialogVisible" :title="titleOf()" width="560px">
      <el-form label-width="100px">
        <template v-if="dialogType === 'plan'">
          <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
          <el-form-item label="描述"><el-input v-model="form.description" type="textarea" :rows="2" /></el-form-item>
          <el-form-item label="时长(天)"><el-input-number v-model="form.durationDays" :min="1" /></el-form-item>
          <el-form-item label="售价(分)"><el-input-number v-model="form.priceFen" :min="0" /></el-form-item>
          <el-form-item label="活动价(分)"><el-input-number v-model="form.activityPriceFen" :min="0" /></el-form-item>
          <el-form-item label="活动名称"><el-input v-model="form.activityName" /></el-form-item>
          <el-form-item label="原价(分)"><el-input-number v-model="form.originPriceFen" :min="0" /></el-form-item>
          <el-form-item label="角标"><el-input v-model="form.badge" /></el-form-item>
          <el-form-item label="权益">
            <el-input v-model="benefitsText" type="textarea" :rows="4" placeholder="每行一条权益" />
          </el-form-item>
          <el-form-item label="会员专属群">
            <div class="group-qr-field">
              <div class="group-qr-field__preview">
                <el-image v-if="form.memberGroupQr" :src="form.memberGroupQr" fit="contain" class="group-qr-field__img" />
                <span v-else class="group-qr-field__empty">未配置</span>
              </div>
              <div class="group-qr-field__actions">
                <el-upload :show-file-list="false" :auto-upload="false" accept="image/*" :on-change="uploadMemberGroupQr">
                  <el-button type="primary" :loading="uploadingQr">{{ form.memberGroupQr ? '重新上传' : '上传二维码' }}</el-button>
                </el-upload>
                <el-button v-if="form.memberGroupQr" link type="danger" @click="clearMemberGroupQr">移除</el-button>
                <div class="hint">配置后，购买该套餐的用户会收到入群提示，且会员页会展示该二维码。</div>
              </div>
            </div>
          </el-form-item>
        </template>

        <template v-if="dialogType === 'channel'">
          <el-form-item label="编码"><el-input v-model="form.code" /></el-form-item>
          <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
        </template>

        <template v-if="dialogType === 'trial'">
          <el-form-item label="编码"><el-input v-model="form.code" /></el-form-item>
          <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
          <el-form-item label="时长(天)"><el-input-number v-model="form.durationDays" :min="1" /></el-form-item>
          <el-form-item label="总库存"><el-input-number v-model="form.totalStock" :min="0" /></el-form-item>
          <el-form-item label="每人限领"><el-input-number v-model="form.perUserLimit" :min="1" /></el-form-item>
          <el-form-item label="自动发放"><el-switch v-model="form.autoOffer" /></el-form-item>
        </template>

        <el-form-item v-if="dialogType !== 'trial'" label="排序"><el-input-number v-model="form.sort" :min="0" /></el-form-item>
        <el-form-item label="状态">
          <el-switch v-model="form.status" :active-value="1" :inactive-value="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="versionsVisible" :title="`版本历史 · ${versionPlan?.name || ''}`" width="720px">
      <el-table :data="versions" border>
        <el-table-column prop="version" label="版本" width="70" />
        <el-table-column prop="name" label="名称" min-width="140" />
        <el-table-column prop="durationDays" label="时长(天)" width="100" />
        <el-table-column label="售价" width="110">
          <template #default="{ row }">{{ formatMoney(row.priceFen) }}</template>
        </el-table-column>
        <el-table-column label="活动价" width="110">
          <template #default="{ row }">{{ row.activityPriceFen > 0 ? formatMoney(row.activityPriceFen) : '-' }}</template>
        </el-table-column>
        <el-table-column prop="activityName" label="活动" width="120" />
        <el-table-column label="状态" width="90">
          <template #default="{ row }">{{ row.status === 1 ? '启用' : '停用' }}</template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </el-card>
</template>

<style scoped>
.toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.group-qr-field {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}

.group-qr-field__preview {
  width: 120px;
  height: 120px;
  border: 1px dashed #dcdfe6;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fafafa;
  overflow: hidden;
  flex-shrink: 0;
}

.group-qr-field__img {
  width: 100%;
  height: 100%;
}

.group-qr-field__empty {
  color: #909399;
  font-size: 12px;
}

.group-qr-field__actions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.group-qr-field__actions .hint {
  color: #909399;
  font-size: 12px;
  line-height: 1.5;
}
</style>
