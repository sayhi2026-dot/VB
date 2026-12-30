<template>
  <div class="app-container backup-page">
    <div class="page-hero">
      <div class="ph-left">
        <span class="ph-ic"><i class="el-icon-cloudy" /></span>
        <div>
          <div class="ph-title">云同步</div>
          <div class="ph-sub">环境配置与数据的加密备份、恢复与跨设备同步</div>
        </div>
      </div>
      <div class="ph-right">
        <span class="ph-pill">WebDAV · OneDrive · Google Drive</span>
        <el-button size="mini" @click="$router.push('/index')">返回工作台</el-button>
      </div>
    </div>
    <el-card class="box-card">
      <div slot="header" class="clearfix">
        <span>数据备份与恢复</span>
        <span class="header-sub">所有数据只在本机与你自己配置的备份服务之间传输</span>
      </div>

      <div v-if="hasSnapshot" class="upgrade-box">
        <span>检测到升级前数据快照（来自原版本的本机数据）。</span>
        <el-button size="mini" @click="openRestoreWizard('snapshot')">恢复升级前数据</el-button>
      </div>

      <el-form label-width="140px" size="small">
        <el-form-item label="备份方式">
          <el-radio-group v-model="config.provider" @change="onProviderChange">
            <el-radio-button label="webdav">WebDAV</el-radio-button>
            <el-radio-button label="onedrive">OneDrive</el-radio-button>
            <el-radio-button label="gdrive">Google Drive</el-radio-button>
            <el-radio-button label="local">仅本地文件</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <template v-if="config.provider === 'webdav'">
          <el-form-item label="WebDAV 地址">
            <el-input
              v-model="config.webdav.url"
              placeholder="例如 https://dav.example.com/remote.php/dav/files/user/vb"
            />
            <div class="form-tip">目录需允许跨域（CORS）访问；将写入其中的 {{ fileName }}。</div>
          </el-form-item>
          <el-form-item label="用户名">
            <el-input v-model="config.webdav.username" autocomplete="off" />
          </el-form-item>
          <el-form-item label="密码 / 应用密码">
            <el-input
              v-model="config.webdav.password"
              type="password"
              show-password
              autocomplete="new-password"
            />
          </el-form-item>
        </template>

        <template v-else-if="config.provider === 'onedrive'">
          <el-form-item label="应用客户端 ID">
            <el-input
              v-model="config.onedrive.clientId"
              placeholder="Azure 应用注册中的 Application (client) ID"
            />
          </el-form-item>
          <el-form-item label="租户">
            <el-input v-model="config.onedrive.tenant" placeholder="common" />
          </el-form-item>
          <el-form-item label="重定向 URI">
            <el-input :value="redirectUri" readonly>
              <el-button slot="append" @click="copyText(redirectUri)">复制</el-button>
            </el-input>
            <div class="form-tip">
              在 Azure 应用注册中把该地址添加为“移动和桌面应用程序”的平台重定向 URI。
            </div>
          </el-form-item>
          <el-form-item label="连接状态">
            <el-tag :type="oneDriveConnected ? 'success' : 'info'">
              {{ oneDriveConnected ? '已连接' : '未连接' }}
            </el-tag>
            <el-button
              type="primary"
              style="margin-left: 12px"
              :disabled="!config.onedrive.clientId"
              @click="handleConnectOneDrive"
            >
              {{ oneDriveConnected ? '重新连接' : '连接 OneDrive' }}
            </el-button>
            <el-button v-if="oneDriveConnected" @click="handleDisconnectOneDrive">断开</el-button>
          </el-form-item>
        </template>

        <template v-else-if="config.provider === 'gdrive'">
          <el-form-item label="OAuth 客户端 ID">
            <el-input
              v-model="config.gdrive.clientId"
              placeholder="Google Cloud OAuth 2.0 Web 客户端 ID"
            />
          </el-form-item>
          <el-form-item label="重定向 URI">
            <el-input :value="redirectUri" readonly>
              <el-button slot="append" @click="copyText(redirectUri)">复制</el-button>
            </el-input>
            <div class="form-tip">
              在 Google Cloud OAuth 同意屏幕中把该地址加入“已授权的 JavaScript 来源 / 重定向 URI”。
            </div>
          </el-form-item>
          <el-form-item label="连接状态">
            <el-tag :type="googleDriveConnected ? 'success' : 'info'">
              {{ googleDriveConnected ? '已连接' : '未连接' }}
            </el-tag>
            <el-button
              type="primary"
              style="margin-left: 12px"
              :disabled="!config.gdrive.clientId"
              @click="handleConnectGoogleDrive"
            >
              {{ googleDriveConnected ? '重新连接' : '连接 Google Drive' }}
            </el-button>
            <el-button v-if="googleDriveConnected" @click="handleDisconnectGoogleDrive">
              断开
            </el-button>
          </el-form-item>
          <div class="form-tip">
            使用 drive.appdata 隐藏目录，不会出现在普通 Google Drive 文件列表中。
          </div>
        </template>

        <template v-else>
          <el-form-item label="本地文件">
            <el-button @click="handleExport">导出 JSON 备份</el-button>
            <el-button @click="triggerImport">导入 JSON 备份</el-button>
            <input
              ref="fileInput"
              type="file"
              accept=".json,application/json"
              style="display: none"
              @change="handleImportFile"
            />
          </el-form-item>
          <div class="form-tip">
            备份包含浏览器环境列表、分组、全局设置等本机数据；不包含本地登录凭据与云服务密钥。
          </div>
        </template>

        <div style="border-top: 1px solid #ebeef5; margin: 16px 0" />
        <el-form-item label="自动备份">
          <el-switch v-model="config.autoBackup" />
          <span class="inline-label">每</span>
          <el-input-number
            v-model="config.intervalHours"
            :min="1"
            :max="720"
            size="mini"
            controls-position="right"
            style="margin: 0 6px; width: 100px"
          />
          <span class="inline-label">小时检查一次（需已配置云端服务）</span>
        </el-form-item>

        <el-form-item>
          <el-button @click="handleSave">保存设置</el-button>
          <el-button v-if="config.provider !== 'local'" :loading="testing" @click="handleTest">
            测试连接
          </el-button>
          <el-button
            v-if="config.provider !== 'local'"
            type="primary"
            :loading="backingUp"
            @click="handleBackup"
          >
            立即备份到云端
          </el-button>
          <el-button
            v-if="config.provider !== 'local'"
            type="warning"
            :loading="restoring"
            @click="openRestoreWizard('cloud')"
          >
            从云端恢复
          </el-button>
          <el-button
            v-if="config.provider === 'local'"
            type="warning"
            :loading="restoring"
            @click="openRestoreWizard('file')"
          >
            从本地文件恢复
          </el-button>
        </el-form-item>
      </el-form>

      <el-alert
        v-if="config.lastError"
        type="error"
        :closable="false"
        show-icon
        :title="'最近错误：' + config.lastError"
        style="margin-bottom: 12px"
      />
      <div v-if="config.lastBackupAt" class="status-line">
        上次备份时间：{{ formatTime(config.lastBackupAt) }}
      </div>
      <div v-else class="status-line">尚未备份</div>
    </el-card>

    <el-card class="box-card" style="margin-top: 16px">
      <div slot="header">本地账户</div>
      <el-form label-width="140px" size="small">
        <el-form-item label="当前用户名">
          <span>{{ username || '（未设置）' }}</span>
        </el-form-item>
        <el-form-item label="原密码">
          <el-input
            v-model="passwordForm.oldPassword"
            type="password"
            show-password
            autocomplete="current-password"
          />
        </el-form-item>
        <el-form-item label="新密码">
          <el-input
            v-model="passwordForm.newPassword"
            type="password"
            show-password
            autocomplete="new-password"
          />
        </el-form-item>
        <el-form-item>
          <el-button :loading="changingPassword" @click="handleChangePassword">
            修改本地密码
          </el-button>
        </el-form-item>
      </el-form>
      <div class="form-tip">
        本地账户信息仅保存在本机浏览器 localStorage 中，不会上传到任何服务器。
      </div>
    </el-card>

    <el-dialog
      title="恢复向导"
      :visible.sync="wizardVisible"
      width="620px"
      :close-on-click-modal="false"
      :close-on-press-escape="!wizardRunning"
      :show-close="!wizardRunning"
    >
      <div class="wiz-steps">
        <div class="wiz-step" :class="{ on: wizardStep >= 1, active: wizardStep === 1 }">
          <span class="ws-no">1</span><span>选择来源</span>
        </div>
        <i class="el-icon-arrow-right" />
        <div class="wiz-step" :class="{ on: wizardStep >= 2, active: wizardStep === 2 }">
          <span class="ws-no">2</span><span>预览确认</span>
        </div>
        <i class="el-icon-arrow-right" />
        <div class="wiz-step" :class="{ on: wizardStep >= 3, active: wizardStep === 3 }">
          <span class="ws-no">3</span><span>执行恢复</span>
        </div>
      </div>

      <div v-if="wizardStep === 1" class="wiz-body">
        <div class="wiz-source-grid">
          <div
            class="wiz-source"
            :class="{ on: wizardSource === 'cloud', disabled: config.provider === 'local' }"
            @click="selectWizardSource('cloud')"
          >
            <i class="el-icon-cloudy" />
            <div class="ws-title">云端备份</div>
            <div class="ws-desc">
              {{ config.provider === 'local' ? '未配置云端服务' : '从 ' + providerLabel(config.provider) + ' 下载 vb-backup.json' }}
            </div>
          </div>
          <div class="wiz-source" :class="{ on: wizardSource === 'file' }" @click="selectWizardSource('file')">
            <i class="el-icon-document" />
            <div class="ws-title">本地备份文件</div>
            <div class="ws-desc">选择之前导出的 vb-backup-*.json 文件</div>
          </div>
          <div
            class="wiz-source"
            :class="{ on: wizardSource === 'snapshot', disabled: !hasSnapshot }"
            @click="selectWizardSource('snapshot')"
          >
            <i class="el-icon-time" />
            <div class="ws-title">升级前快照</div>
            <div class="ws-desc">{{ hasSnapshot ? '首次升级前自动保留的本地设置' : '当前没有可用快照' }}</div>
          </div>
          <div
            class="wiz-source"
            :class="{ on: wizardSource === 'last', disabled: !hasLastBackup }"
            @click="selectWizardSource('last')"
          >
            <i class="el-icon-refresh-left" />
            <div class="ws-title">最近恢复前快照</div>
            <div class="ws-desc">{{ hasLastBackup ? '上一次恢复/导入前自动保存的数据' : '尚未执行过恢复操作' }}</div>
          </div>
        </div>
        <div v-if="wizardSource === 'file'" class="wiz-file-row">
          <input ref="wizardFile" type="file" accept=".json,application/json" style="display: none" @change="onWizardFile" />
          <el-button size="small" icon="el-icon-folder-opened" @click="$refs.wizardFile.click()">选择备份文件</el-button>
          <span class="wiz-file-name">{{ wizardFileName || '尚未选择文件' }}</span>
        </div>
        <div class="wiz-tip">
          恢复会覆盖当前环境列表、全局设置等数据；执行前会自动把当前数据保存为本地「恢复前快照」（vb_last_restore_backup）。
        </div>
      </div>

      <div v-if="wizardStep === 2" class="wiz-body">
        <div class="wiz-summary">
          <div class="wsum-row">
            <span class="k">恢复来源</span>
            <span class="v">{{ wizardSourceLabel }}</span>
          </div>
          <template v-if="wizardSummary">
            <div class="wsum-row">
              <span class="k">备份创建时间</span>
              <span class="v">{{ wizardSummary.createdAt ? formatTime(wizardSummary.createdAt) : '未记录' }}</span>
            </div>
            <div class="wsum-row">
              <span class="k">本地数据键</span>
              <span class="v">{{ wizardSummary.localKeys }} 项</span>
            </div>
            <div class="wsum-row">
              <span class="k">环境列表</span>
              <span class="v">
                {{ wizardSummary.hasNativeList ? wizardSummary.envCount + ' 个环境（将写入宿主）' : '备份不含宿主环境列表，保留当前环境列表' }}
              </span>
            </div>
          </template>
          <div v-else class="wsum-row">
            <span class="k">备份内容</span>
            <span class="v">将在恢复时从云端下载并校验 {{ fileName }}</span>
          </div>
        </div>
        <el-alert
          type="warning"
          :closable="false"
          show-icon
          title="即将覆盖本机当前数据"
          description="恢复完成后控制台会自动刷新；如需回滚，可使用本地保留的恢复前快照。"
          style="margin-top: 12px"
        />
      </div>

      <div v-if="wizardStep === 3" class="wiz-body">
        <div class="wiz-log">
          <div v-for="(item, i) in wizardLogs" :key="i" class="wlog-item" :class="item.state">
            <i
              :class="
                item.state === 'done'
                  ? 'el-icon-circle-check'
                  : item.state === 'error'
                    ? 'el-icon-circle-close'
                    : item.state === 'process'
                      ? 'el-icon-loading'
                      : 'el-icon-more-outlined'
              "
            />
            <span>{{ item.label }}</span>
          </div>
        </div>
        <el-alert
          v-if="wizardError"
          type="error"
          :closable="false"
          show-icon
          :title="wizardError"
          style="margin-top: 12px"
        />
        <div v-if="wizardDone" class="wiz-done">恢复已完成，点击「完成并刷新」重新载入控制台。</div>
      </div>

      <span slot="footer" class="dialog-footer">
        <template v-if="wizardStep === 1">
          <el-button @click="wizardVisible = false">取消</el-button>
          <el-button type="primary" :disabled="!canWizardNext" @click="wizardNext">下一步</el-button>
        </template>
        <template v-else-if="wizardStep === 2">
          <el-button :disabled="wizardRunning" @click="wizardStep = 1">上一步</el-button>
          <el-button type="warning" :loading="wizardRunning" @click="runWizardRestore">开始恢复</el-button>
        </template>
        <template v-else>
          <el-button v-if="wizardError && !wizardRunning" @click="wizardStep = 2">返回重试</el-button>
          <el-button type="primary" :disabled="!wizardDone" @click="finishWizard">完成并刷新</el-button>
        </template>
      </span>
    </el-dialog>
  </div>
</template>

<script>
import { saveAs } from 'file-saver'
import {
  BACKUP_FILE_NAME,
  getBackupConfig,
  saveBackupConfig,
  collectData,
  backupToJSONString,
  importFromJSONString,
  runCloudBackup,
  runCloudRestore,
  testCloudConnection,
  oneDriveRedirectUri,
  connectOneDrive,
  isOneDriveConnected,
  disconnectOneDrive,
  connectGoogleDrive,
  isGoogleDriveConnected,
  disconnectGoogleDrive,
  hasPreUpgradeSnapshot,
  restorePreUpgradeSnapshot,
  validateBackup,
  applyData
} from '@/utils/backup'
import { getLocalUsername, changeLocalPassword } from '@/utils/localAuth'

export default {
  name: 'Backup',
  data() {
    return {
      config: getBackupConfig(),
      fileName: BACKUP_FILE_NAME,
      redirectUri: oneDriveRedirectUri(),
      oneDriveConnected: false,
      googleDriveConnected: false,
      hasSnapshot: false,
      hasLastBackup: false,
      wizardVisible: false,
      wizardStep: 1,
      wizardSource: 'cloud',
      wizardFileName: '',
      wizardText: '',
      wizardSummary: null,
      wizardLogs: [],
      wizardRunning: false,
      wizardDone: false,
      wizardError: '',
      testing: false,
      backingUp: false,
      restoring: false,
      changingPassword: false,
      username: '',
      passwordForm: { oldPassword: '', newPassword: '' }
    }
  },
  computed: {
    canWizardNext() {
      if (!this.wizardSource) return false
      if (this.wizardSource === 'cloud') return this.config.provider !== 'local'
      if (this.wizardSource === 'snapshot') return this.hasSnapshot
      if (this.wizardSource === 'last') return this.hasLastBackup
      if (this.wizardSource === 'file') return !!this.wizardText
      return false
    },
    wizardSourceLabel() {
      if (this.wizardSource === 'cloud') return '云端备份（' + this.providerLabel(this.config.provider) + '）'
      if (this.wizardSource === 'file') return '本地备份文件：' + (this.wizardFileName || '')
      if (this.wizardSource === 'last') return '最近恢复前快照'
      return '升级前快照'
    }
  },
  created() {
    this.refreshState()
  },
  methods: {
    refreshState() {
      this.config = getBackupConfig()
      this.oneDriveConnected = isOneDriveConnected()
      this.googleDriveConnected = isGoogleDriveConnected()
      this.hasSnapshot = hasPreUpgradeSnapshot()
      this.hasLastBackup = !!localStorage.getItem('vb_last_restore_backup')
      this.username = getLocalUsername()
    },
    persist() {
      this.config = saveBackupConfig(this.config)
    },
    onProviderChange() {
      this.persist()
    },
    formatTime(value) {
      if (!value) return ''
      try {
        return new Date(value).toLocaleString()
      } catch (e) {
        return value
      }
    },
    copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(
          () => this.$message.success('已复制'),
          () => this.$message.warning('复制失败，请手动复制')
        )
      } else {
        this.$message.warning('当前环境不支持剪贴板，请手动复制')
      }
    },
    handleSave() {
      this.persist()
      this.$message.success('设置已保存')
    },
    async handleTest() {
      this.persist()
      this.testing = true
      try {
        await testCloudConnection()
        this.$message.success('连接成功')
      } catch (e) {
        this.$message.error(e.message || String(e))
      } finally {
        this.testing = false
        this.refreshState()
      }
    },
    providerLabel(p) {
      if (p === 'webdav') return 'WebDAV'
      if (p === 'onedrive') return 'OneDrive'
      if (p === 'gdrive') return 'Google Drive'
      return '本地'
    },
    formatTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      if (isNaN(d.getTime())) return String(ts)
      const pad = n => String(n).padStart(2, '0')
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    },
    selectWizardSource(src) {
      if (src === 'cloud' && this.config.provider === 'local') return
      if (src === 'snapshot' && !this.hasSnapshot) return
      if (src === 'last' && !this.hasLastBackup) return
      this.wizardSource = src
    },
    openRestoreWizard(source) {
      this.wizardStep = 1
      this.wizardSource = source || (this.config.provider === 'local' ? 'file' : 'cloud')
      this.wizardFileName = ''
      this.wizardText = ''
      this.wizardSummary = null
      this.wizardLogs = []
      this.wizardDone = false
      this.wizardError = ''
      this.wizardRunning = false
      this.wizardVisible = true
    },
    onWizardFile(ev) {
      const file = ev.target.files && ev.target.files[0]
      ev.target.value = ''
      if (!file) return
      const reader = new FileReader()
      reader.onload = () => {
        const text = String(reader.result || '')
        try {
          const payload = JSON.parse(text)
          validateBackup(payload)
          this.wizardText = text
          this.wizardFileName = file.name
        } catch (e) {
          this.$message.error(e.message || '备份文件无效')
        }
      }
      reader.onerror = () => this.$message.error('读取文件失败')
      reader.readAsText(file)
    },
    summarizePayload(payload) {
      const native = payload.native || {}
      const hasNativeList = Array.isArray(native.browserList)
      return {
        createdAt: payload.createdAt || '',
        localKeys: Object.keys(payload.localStorage || {}).length,
        hasNativeList,
        envCount: hasNativeList ? native.browserList.length : 0
      }
    },
    wizardNext() {
      try {
        if (this.wizardSource === 'file') {
          const payload = JSON.parse(this.wizardText)
          validateBackup(payload)
          this.wizardSummary = this.summarizePayload(payload)
        } else if (this.wizardSource === 'snapshot') {
          const raw = localStorage.getItem('vb_pre_upgrade_snapshot')
          if (!raw) throw new Error('没有升级前快照')
          const snapshot = JSON.parse(raw)
          const payload = { format: 'vb-backup', version: 1, ...snapshot, native: null }
          validateBackup(payload)
          this.wizardSummary = this.summarizePayload(payload)
        } else if (this.wizardSource === 'last') {
          const raw = localStorage.getItem('vb_last_restore_backup')
          if (!raw) throw new Error('没有恢复前快照')
          const snapshot = JSON.parse(raw)
          const payload = { format: 'vb-backup', version: 1, ...snapshot, native: null }
          validateBackup(payload)
          this.wizardSummary = this.summarizePayload(payload)
        } else {
          this.wizardSummary = null
        }
        this.wizardError = ''
        this.wizardStep = 2
      } catch (e) {
        this.$message.error(e.message || String(e))
      }
    },
    async runWizardRestore() {
      if (this.wizardRunning) return
      this.persist()
      this.wizardStep = 3
      this.wizardRunning = true
      this.wizardDone = false
      this.wizardError = ''
      this.wizardLogs = [
        { label: '读取并校验备份来源', state: 'process' },
        { label: '生成当前数据安全快照并写入恢复数据', state: 'wait' },
        { label: '完成恢复，准备刷新控制台', state: 'wait' }
      ]
      const setLog = (i, state) => {
        if (this.wizardLogs[i]) this.wizardLogs[i].state = state
      }
      try {
        await new Promise(r => setTimeout(r, 120))
        if (this.wizardSource === 'cloud') {
          this.restoring = true
          await runCloudRestore()
          this.restoring = false
          setLog(0, 'done')
          setLog(1, 'process')
          await new Promise(r => setTimeout(r, 120))
          setLog(1, 'done')
        } else if (this.wizardSource === 'file') {
          const payload = JSON.parse(this.wizardText)
          validateBackup(payload)
          setLog(0, 'done')
          setLog(1, 'process')
          await importFromJSONString(this.wizardText)
          setLog(1, 'done')
        } else if (this.wizardSource === 'snapshot') {
          const raw = localStorage.getItem('vb_pre_upgrade_snapshot')
          if (!raw) throw new Error('没有升级前快照')
          setLog(0, 'done')
          setLog(1, 'process')
          await restorePreUpgradeSnapshot()
          setLog(1, 'done')
        } else if (this.wizardSource === 'last') {
          const raw = localStorage.getItem('vb_last_restore_backup')
          if (!raw) throw new Error('没有恢复前快照')
          const snapshot = JSON.parse(raw)
          const payload = { format: 'vb-backup', version: 1, ...snapshot, native: null }
          validateBackup(payload)
          setLog(0, 'done')
          setLog(1, 'process')
          await applyData(payload)
          setLog(1, 'done')
        }
        setLog(2, 'done')
        this.wizardDone = true
      } catch (e) {
        this.restoring = false
        const cur = this.wizardLogs.findIndex(x => x.state === 'process')
        if (cur >= 0) this.wizardLogs[cur].state = 'error'
        this.wizardError = (e && e.message) || String(e)
      }
      this.wizardRunning = false
    },
    finishWizard() {
      this.wizardVisible = false
      window.location.reload()
    },
    async handleBackup() {
      this.persist()
      this.backingUp = true
      try {
        const result = await runCloudBackup()
        this.$message.success(`备份成功（${result.size} 字节）`)
      } catch (e) {
        this.$message.error(e.message || String(e))
      } finally {
        this.backingUp = false
        this.refreshState()
      }
    },
    handleRestore() {
      this.$confirm(
        '恢复会覆盖本机现有数据（恢复前会自动保留一份本地快照），确定继续？',
        '从云端恢复',
        {
          type: 'warning'
        }
      )
        .then(async () => {
          this.persist()
          this.restoring = true
          try {
            await runCloudRestore()
            this.restoring = false
            await this.$alert('恢复完成，页面将重新加载。', '完成', { type: 'success' }).catch(
              () => {}
            )
            window.location.reload()
          } catch (e) {
            this.restoring = false
            this.$message.error(e.message || String(e))
          }
        })
        .catch(() => {})
    },
    async handleExport() {
      try {
        const payload = await collectData()
        const text = backupToJSONString(payload)
        const stamp = new Date().toISOString().replace(/[:.]/g, '-')
        const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
        saveAs(blob, `vb-backup-${stamp}.json`)
        this.$message.success('已导出备份文件')
      } catch (e) {
        this.$message.error(e.message || String(e))
      }
    },
    triggerImport() {
      this.$refs.fileInput && this.$refs.fileInput.click()
    },
    handleImportFile(event) {
      const file = event.target.files && event.target.files[0]
      event.target.value = ''
      if (!file) return
      const reader = new FileReader()
      reader.onload = async () => {
        try {
          await this.$confirm(
            '导入会覆盖本机现有数据（导入前会自动保留一份本地快照），确定继续？',
            '导入备份',
            {
              type: 'warning'
            }
          )
          await importFromJSONString(String(reader.result))
          await this.$alert('导入完成，页面将重新加载。', '完成', { type: 'success' }).catch(
            () => {}
          )
          window.location.reload()
        } catch (e) {
          if (e && e !== 'cancel' && e !== 'close') {
            this.$message.error(e.message || String(e))
          }
        }
      }
      reader.onerror = () => this.$message.error('读取文件失败')
      reader.readAsText(file)
    },
    async handleConnectOneDrive() {
      this.persist()
      try {
        await connectOneDrive(this.config.onedrive.clientId, this.config.onedrive.tenant)
      } catch (e) {
        this.$message.error(e.message || String(e))
      }
    },
    handleDisconnectOneDrive() {
      disconnectOneDrive()
      this.refreshState()
      this.$message.success('已断开 OneDrive')
    },
    async handleConnectGoogleDrive() {
      this.persist()
      try {
        await connectGoogleDrive(this.config.gdrive.clientId)
        this.refreshState()
        this.$message.success('已连接 Google Drive')
      } catch (e) {
        this.$message.error(e.message || String(e))
      }
    },
    handleDisconnectGoogleDrive() {
      disconnectGoogleDrive()
      this.refreshState()
      this.$message.success('已断开 Google Drive')
    },
    handleRestoreSnapshot() {
      this.$confirm('用升级前快照覆盖当前数据？当前数据会先被保留一份快照。', '恢复升级前数据', {
        type: 'warning'
      })
        .then(async () => {
          try {
            await restorePreUpgradeSnapshot()
            await this.$alert('恢复完成，页面将重新加载。', '完成', { type: 'success' }).catch(
              () => {}
            )
            window.location.reload()
          } catch (e) {
            this.$message.error(e.message || String(e))
          }
        })
        .catch(() => {})
    },
    async handleChangePassword() {
      this.changingPassword = true
      try {
        await changeLocalPassword(this.passwordForm.oldPassword, this.passwordForm.newPassword)
        this.passwordForm = { oldPassword: '', newPassword: '' }
        this.$message.success('密码已修改')
      } catch (e) {
        this.$message.error(e.message || String(e))
      } finally {
        this.changingPassword = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.backup-page {
  .box-card {
    max-width: 980px;
  }
  .header-sub {
    margin-left: 12px;
    font-size: 12px;
    color: #909399;
  }
  .form-tip {
    font-size: 12px;
    color: #909399;
    line-height: 1.5;
    margin-top: 4px;
  }
  .inline-label {
    margin-left: 10px;
    font-size: 13px;
  }
  .status-line {
    font-size: 13px;
    color: #606266;
    margin-top: 8px;
  }
  .upgrade-box {
    background: #f4f4f5;
    border-radius: 4px;
    padding: 8px 12px;
    margin-bottom: 14px;
    font-size: 13px;
    color: #606266;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
}

.wiz-steps {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
  i {
    color: var(--vb-text-3, #c0c4cc);
    font-size: 12px;
  }
}
.wiz-step {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--vb-text-3, #909399);
  .ws-no {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: rgba(148, 163, 184, 0.2);
    color: var(--vb-text-3, #909399);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 600;
  }
  &.on {
    color: var(--vb-text, #303133);
    .ws-no {
      background: var(--vb-primary, #2563eb);
      color: #fff;
    }
  }
  &.active {
    font-weight: 600;
  }
}
.wiz-source-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.wiz-source {
  border: 1px solid var(--vb-border, #e4e7ed);
  border-radius: 10px;
  padding: 12px;
  cursor: pointer;
  transition: all 0.15s;
  i {
    font-size: 20px;
    color: var(--vb-text-3, #909399);
  }
  .ws-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--vb-text, #303133);
    margin-top: 6px;
  }
  .ws-desc {
    font-size: 11px;
    color: var(--vb-text-3, #909399);
    margin-top: 4px;
    line-height: 1.5;
  }
  &.on {
    border-color: var(--vb-primary, #2563eb);
    background: var(--vb-primary-soft, rgba(37, 99, 235, 0.08));
    i {
      color: var(--vb-primary, #2563eb);
    }
  }
  &.disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}
.wiz-file-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}
.wiz-file-name {
  font-size: 12px;
  color: var(--vb-text-2, #606266);
}
.wiz-tip {
  font-size: 12px;
  color: var(--vb-text-3, #909399);
  line-height: 1.7;
  margin-top: 12px;
}
.wiz-summary {
  background: rgba(148, 163, 184, 0.08);
  border-radius: 8px;
  padding: 10px 14px;
}
.wsum-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  padding: 5px 0;
  .k {
    color: var(--vb-text-3, #909399);
    flex: none;
  }
  .v {
    color: var(--vb-text, #303133);
    text-align: right;
    word-break: break-all;
  }
}
.wiz-log {
  border: 1px solid var(--vb-border, #e4e7ed);
  border-radius: 10px;
  padding: 12px 14px;
}
.wlog-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--vb-text-3, #909399);
  padding: 6px 0;
  i {
    font-size: 16px;
  }
  &.process {
    color: var(--vb-primary, #2563eb);
  }
  &.done {
    color: #16a34a;
  }
  &.error {
    color: #dc2626;
  }
}
.wiz-done {
  margin-top: 12px;
  font-size: 13px;
  color: #16a34a;
}

</style>
