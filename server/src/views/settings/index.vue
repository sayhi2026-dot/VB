<template>
  <div class="settings-page">
    <el-card shadow="never" class="set-card">
      <div slot="header" class="set-title">界面与语言</div>
      <el-form label-width="150px" size="small">
        <el-form-item label="界面语言">
          <el-radio-group v-model="lang" @change="saveLang">
            <el-radio-button label="zh">简体中文</el-radio-button>
            <el-radio-button label="en">English</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="界面主题">
          <el-radio-group v-model="theme" @change="saveTheme">
            <el-radio-button label="light">浅色</el-radio-button>
            <el-radio-button label="dark">深色</el-radio-button>
          </el-radio-group>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="set-card">
      <div slot="header" class="set-title">IP 查询 API</div>
      <el-form label-width="150px" size="small" @submit.native.prevent>
        <el-form-item label="API 链接">
          <el-input
            v-model="apiLink"
            placeholder="留空则使用默认 https://ipwho.is/"
            style="max-width: 520px"
          />
          <el-button type="primary" style="margin-left: 8px" :loading="savingApi" @click="saveApi">
            保存
          </el-button>
        </el-form-item>
        <div class="set-tip">
          启动页用它查询出口 IP，用于展示与自动匹配环境的地理位置信息；支持 ipwho.is 及 ip-api 风格返回。
        </div>
      </el-form>
    </el-card>

    <el-card shadow="never" class="set-card">
      <div slot="header" class="set-title">本地管理员账户</div>
      <el-form ref="pwdForm" :model="pwd" label-width="150px" size="small" @submit.native.prevent>
        <el-form-item label="当前用户名">
          <span>{{ username || 'admin' }}</span>
        </el-form-item>
        <el-form-item label="原密码">
          <el-input v-model="pwd.old" type="password" show-password style="max-width: 320px" />
        </el-form-item>
        <el-form-item label="新密码">
          <el-input
            v-model="pwd.new1"
            type="password"
            show-password
            placeholder="至少 6 位"
            style="max-width: 320px"
          />
        </el-form-item>
        <el-form-item label="确认新密码">
          <el-input v-model="pwd.new2" type="password" show-password style="max-width: 320px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="savingPwd" @click="changePassword">
            修改密码
          </el-button>
        </el-form-item>
        <div class="set-tip">账户只保存在本机控制台配置中，使用加盐哈希，不连接任何远程服务器。</div>
      </el-form>
    </el-card>

    <el-card shadow="never" class="set-card">
      <div slot="header" class="set-title">数据与备份</div>
      <el-form label-width="150px" size="small">
        <el-form-item label="数据目录">
          <code class="set-path">{{ dataDir || '读取中…' }}</code>
          <el-button style="margin-left: 8px" icon="el-icon-folder-opened" @click="openDataDir">
            打开数据目录
          </el-button>
        </el-form-item>
        <el-form-item label="备份与同步">
          <el-button icon="el-icon-document" @click="$router.push('/backup')">
            前往备份与恢复（WebDAV / OneDrive / Google Drive / JSON）
          </el-button>
        </el-form-item>
        <div class="set-tip">
          环境数据、分组、代理库与备份配置；程序目录升级/卸载不会删除数据目录。
        </div>
      </el-form>
    </el-card>

    <el-card shadow="never" class="set-card">
      <div slot="header" class="set-title">关于</div>
      <el-form label-width="150px" size="small">
        <el-form-item label="控制台版本">
          <span>VB {{ version }}</span>
        </el-form-item>
        <el-form-item label="项目地址">
          <el-button size="mini" @click="openUrl('https://github.com/sayhi2026-dot/VB')">
            GitHub 仓库
          </el-button>
          <el-button size="mini" type="primary" plain @click="openUrl('https://github.com/sayhi2026-dot/VB/releases/latest')">
            检查更新
          </el-button>
        </el-form-item>
        <div class="set-tip">
          开源指纹浏览器控制台：Node 宿主 + 开源 Chromium 内核；不包含原版闭源组件与作者服务。
        </div>
      </el-form>
    </el-card>
  </div>
</template>

<script>
import { getGlobalData, setGlobalData, chromeSend } from '@/api/native'
import { changeLocalPassword, getLocalUsername } from '@/utils/localAuth'

export default {
  name: 'SystemSettings',
  data() {
    return {
      lang: 'zh',
      theme: 'light',
      apiLink: '',
      savingApi: false,
      username: '',
      pwd: { old: '', new1: '', new2: '' },
      savingPwd: false,
      version: '',
      dataDir: ''
    }
  },
  async mounted() {
    this.lang = localStorage.getItem('language') || 'zh'
    this.theme = localStorage.getItem('vb_theme') === 'dark' ? 'dark' : 'light'
    this.username = getLocalUsername()
    try {
      const resp = await fetch('/api/health')
      if (resp.ok) {
        const info = await resp.json()
        this.version = info.version || ''
        this.dataDir = info.dataDir || ''
      }
    } catch (e) {
      // ignore
    }
    try {
      const gd = await getGlobalData()
      this.apiLink = gd.apiLink || ''
    } catch (e) {
      // ignore
    }
  },
  methods: {
    saveLang(v) {
      try {
        localStorage.setItem('language', v)
      } catch (e) {
        // ignore
      }
      window.location.reload()
    },
    saveTheme(v) {
      try {
        localStorage.setItem('vb_theme', v)
      } catch (e) {
        // ignore
      }
      document.body.classList.toggle('vb-dark-body', v === 'dark')
      window.location.reload()
    },
    async saveApi() {
      this.savingApi = true
      try {
        await setGlobalData('apiLink', (this.apiLink || '').trim())
        this.$notify({ title: '保存成功', message: 'IP 查询 API 已保存', type: 'success', duration: 2000 })
      } catch (e) {
        this.$notify.error({ title: '保存失败', message: String((e && e.message) || e) })
      }
      this.savingApi = false
    },
    async changePassword() {
      if (!this.pwd.old || !this.pwd.new1) {
        this.$message.warning('请填写原密码和新密码')
        return
      }
      if (this.pwd.new1 !== this.pwd.new2) {
        this.$message.warning('两次输入的新密码不一致')
        return
      }
      this.savingPwd = true
      try {
        await changeLocalPassword(this.pwd.old, this.pwd.new1)
        this.pwd = { old: '', new1: '', new2: '' }
        this.$notify({ title: '修改成功', message: '本地管理员密码已更新', type: 'success', duration: 2500 })
      } catch (e) {
        this.$notify.error({ title: '修改失败', message: String((e && e.message) || e) })
      }
      this.savingPwd = false
    },
    async openDataDir() {
      try {
        await chromeSend('openDataDir')
      } catch (e) {
        this.$message.warning('无法打开数据目录，可手动访问：' + this.dataDir)
      }
    },
    openUrl(url) {
      window.open(url, '_blank', 'noopener')
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-page {
  max-width: 900px;
}
.set-card {
  margin-bottom: 14px;
  border-radius: 8px;
  ::v-deep .el-card__header {
    padding: 12px 18px;
    border-bottom: 1px solid #eef0f4;
  }
  ::v-deep .el-card__body {
    padding: 18px 18px 8px;
  }
}
.set-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.set-tip {
  color: #9ca3af;
  font-size: 12px;
  line-height: 1.7;
  padding: 0 0 10px 150px;
}
.set-path {
  background: #f3f4f6;
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 12px;
  color: #4b5563;
}
</style>
