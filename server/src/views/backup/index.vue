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
        <el-button size="mini" @click="handleRestoreSnapshot">恢复升级前数据</el-button>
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
            @click="handleRestore"
          >
            从云端恢复
          </el-button>
          <el-button
            v-if="config.provider === 'local'"
            type="warning"
            :loading="restoring"
            @click="triggerImport"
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
  restorePreUpgradeSnapshot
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
      testing: false,
      backingUp: false,
      restoring: false,
      changingPassword: false,
      username: '',
      passwordForm: { oldPassword: '', newPassword: '' }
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
</style>
