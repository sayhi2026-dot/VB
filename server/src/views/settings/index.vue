<template>
  <div class="settings-page">
    <div class="set-hero">
      <div class="hero-left">
        <span class="hero-ic"><i class="el-icon-setting" /></span>
        <div>
          <div class="hero-title">系统设置</div>
          <div class="hero-sub">个性化外观、启动偏好、账户与本机系统行为</div>
        </div>
      </div>
      <div class="hero-right">
        <span class="hero-ver">VB {{ version || '0.8.0' }}</span>
        <el-button size="mini" @click="openUrl('https://github.com/sayhi2026-dot/VB')">GitHub 仓库</el-button>
        <el-button size="mini" type="primary" plain @click="openUrl('https://github.com/sayhi2026-dot/VB/releases/latest')">
          检查更新
        </el-button>
      </div>
    </div>

    <div class="set-grid">
      <el-card shadow="never" class="set-card">
        <div slot="header" class="set-title">外观</div>
        <el-form label-width="120px" size="small">
          <el-form-item label="色彩模式">
            <el-radio-group v-model="theme" @change="saveTheme">
              <el-radio-button label="light">浅色</el-radio-button>
              <el-radio-button label="dark">深色</el-radio-button>
              <el-radio-button label="system">跟随系统</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="主题色">
            <div class="swatches">
              <span
                v-for="c in accentList"
                :key="c.key"
                class="swatch"
                :class="{ on: accent === c.key }"
                :style="{ background: c.color }"
                :title="c.label"
                @click="saveAccent(c.key)"
              >
                <i v-if="accent === c.key" class="el-icon-check" />
              </span>
              <span class="swatch-tip">{{ currentAccentLabel }}</span>
            </div>
          </el-form-item>
          <el-form-item label="表面材质">
            <el-radio-group v-model="surface" @change="saveSurface">
              <el-radio-button label="solid">标准</el-radio-button>
              <el-radio-button label="glass">磨砂玻璃</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="紧凑模式">
            <el-switch v-model="compact" @change="saveCompact" />
            <span class="inline-tip">缩小间距与表格行高，单屏显示更多环境</span>
          </el-form-item>
          <el-form-item label="系统材质">
            <el-select v-model="windowMaterial" size="small" style="width: 200px" @change="saveWindowMaterial">
              <el-option label="标准窗口" value="none" />
              <el-option label="Mica（Windows 11）" value="mica" />
              <el-option label="亚克力（Windows 11）" value="acrylic" />
            </el-select>
            <span class="inline-tip">重启控制台后生效；Windows 10 自动回退为标准窗口</span>
          </el-form-item>
          <el-form-item label="界面语言">
            <el-radio-group v-model="lang" @change="saveLang">
              <el-radio-button label="zh">简体中文</el-radio-button>
              <el-radio-button label="en">English</el-radio-button>
            </el-radio-group>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never" class="set-card">
        <div slot="header" class="set-title">启动与偏好</div>
        <el-form label-width="120px" size="small">
          <el-form-item label="环境启动页">
            <el-radio-group v-model="startupPage" @change="saveStartup">
              <el-radio-button label="worker">环境启动页</el-radio-button>
              <el-radio-button label="blank">空白页</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <div class="set-tip compact-tip">
            「环境启动页」显示出口 IP、时区与指纹 Hash；「空白页」不访问任何启动页，适合直接进入目标网站。
          </div>
          <el-form-item label="全局搜索">
            <span class="inline-tip">按 <code class="kbd">Ctrl</code> + <code class="kbd">K</code> 打开命令面板，可搜索环境或执行快捷操作</span>
          </el-form-item>
          <el-form-item label="控制台关闭">
            <el-select v-model="closeAction" size="small" style="width: 220px" @change="saveCloseAction">
              <el-option label="关闭时询问" value="ask" />
              <el-option label="最小化到托盘" value="minimize" />
              <el-option label="完全退出（不残留）" value="exit" />
            </el-select>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never" class="set-card">
        <div slot="header" class="set-title">系统行为</div>
        <el-form label-width="120px" size="small">
          <el-form-item label="开机自启">
            <el-switch v-model="autoStart" :loading="savingAutoStart" @change="saveAutoStart" />
            <span class="inline-tip">{{ autoStart ? '登录 Windows 后自动启动控制台（可在托盘运行）' : '关闭：不写入启动项' }}</span>
          </el-form-item>
          <el-form-item label="系统代理">
            <el-switch v-model="useSystemProxy" @change="saveSystemProxy" />
            <span class="inline-tip">开启：默认环境继承系统代理；关闭：默认环境直连（自定义代理仍生效）</span>
          </el-form-item>
          <el-form-item label="启动清理缓存">
            <el-switch v-model="clearCacheOnLaunch" @change="saveClearCache" />
            <span class="inline-tip">启动环境前清理该环境 HTTP 缓存、代码缓存与 GPUCache（保留 Cookie 和登录态）</span>
          </el-form-item>
          <el-form-item label="DNS 解析">
            <el-select v-model="dnsMode" size="small" style="width: 180px" @change="saveDns">
              <el-option label="跟随系统" value="system" />
              <el-option label="Cloudflare DoH" value="cloudflare" />
              <el-option label="Google DoH" value="google" />
              <el-option label="自定义 DoH 模板" value="custom" />
            </el-select>
            <el-input
              v-if="dnsMode === 'custom'"
              v-model="dnsTemplate"
              size="small"
              placeholder="https://dns.example.com/dns-query"
              style="width: 240px; margin-left: 8px"
              @change="saveDns"
            />
            <div v-if="dnsMode !== 'system'" class="inline-tip" style="margin-top: 4px">
              启动环境时传入 Chromium 安全 DNS（DoH）参数，仅作用于新建环境启动；自定义模板必须为 https 链接
            </div>
          </el-form-item>
          <el-form-item label="更新通道">
            <el-select v-model="updateChannel" size="small" style="width: 180px" @change="saveChannel">
              <el-option label="稳定版（推荐）" value="stable" />
              <el-option label="保持当前版本" value="manual" />
            </el-select>
          </el-form-item>
          <el-form-item label="数据目录">
            <code class="set-path">{{ dataDir || '读取中…' }}</code>
            <el-button style="margin-left: 8px" size="mini" icon="el-icon-folder-opened" @click="openDataDir">
              打开
            </el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never" class="set-card">
        <div slot="header" class="set-title">IP 查询 API</div>
        <el-form label-width="120px" size="small" @submit.native.prevent>
          <el-form-item label="API 链接">
            <el-input
              v-model="apiLink"
              placeholder="留空自动使用内置多接口回退"
              style="max-width: 320px"
            />
            <el-button type="primary" style="margin-left: 8px" :loading="savingApi" @click="saveApi">
              保存
            </el-button>
          </el-form-item>
          <div class="set-tip compact-tip">
            默认依次尝试 ipwho.is → ipapi.co → ipinfo.io，均可返回 IP、时区与地理位置。
          </div>
        </el-form>
      </el-card>

      <el-card shadow="never" class="set-card">
        <div slot="header" class="set-title">本地管理员账户</div>
        <el-form ref="pwdForm" :model="pwd" label-width="120px" size="small" @submit.native.prevent>
          <el-form-item label="当前用户名">
            <span>{{ username || 'admin' }}</span>
          </el-form-item>
          <el-form-item label="原密码">
            <el-input v-model="pwd.old" type="password" show-password style="max-width: 280px" />
          </el-form-item>
          <el-form-item label="新密码">
            <el-input
              v-model="pwd.new1"
              type="password"
              show-password
              placeholder="至少 6 位"
              style="max-width: 280px"
            />
          </el-form-item>
          <el-form-item label="确认新密码">
            <el-input v-model="pwd.new2" type="password" show-password style="max-width: 280px" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="savingPwd" @click="changePassword">
              修改密码
            </el-button>
          </el-form-item>
          <div class="set-tip compact-tip">账户只保存在本机控制台；加盐哈希，不连接任何远程服务器。</div>
        </el-form>
      </el-card>

      <el-card shadow="never" class="set-card">
        <div slot="header" class="set-title">数据与备份</div>
        <el-form label-width="120px" size="small">
          <el-form-item label="备份与同步">
            <el-button icon="el-icon-document" @click="$router.push('/backup')">
              前往云同步（WebDAV / OneDrive / Google Drive / JSON）
            </el-button>
          </el-form-item>
          <div class="set-tip compact-tip">
            环境列表、分组、代理库与备份配置保存在数据目录；程序目录升级/卸载不会删除数据目录。
          </div>
        </el-form>
      </el-card>
    </div>
  </div>
</template>

<script>
import { getGlobalData, setGlobalData, chromeSend } from '@/api/native'
import { changeLocalPassword, getLocalUsername } from '@/utils/localAuth'

const CLOSE_KEY = 'vb_close_action'

export default {
  name: 'SystemSettings',
  data() {
    return {
      lang: 'zh',
      theme: 'light',
      accent: 'blue',
      accentList: [
        { key: 'blue', label: '蓝色', color: '#2f6bf6' },
        { key: 'indigo', label: '靛蓝', color: '#4f46e5' },
        { key: 'purple', label: '紫色', color: '#7c3aed' },
        { key: 'teal', label: '青绿', color: '#0d9488' },
        { key: 'rose', label: '玫瑰', color: '#e11d48' },
        { key: 'amber', label: '琥珀', color: '#d97706' }
      ],
      surface: 'solid',
      compact: false,
      windowMaterial: 'none',
      startupPage: 'worker',
      useSystemProxy: true,
      clearCacheOnLaunch: false,
      dnsMode: 'system',
      dnsTemplate: '',
      closeAction: 'ask',
      autoStart: false,
      savingAutoStart: false,
      updateChannel: 'stable',
      apiLink: '',
      savingApi: false,
      username: '',
      pwd: { old: '', new1: '', new2: '' },
      savingPwd: false,
      version: '',
      dataDir: ''
    }
  },
  computed: {
    currentAccentLabel() {
      const c = this.accentList.find(x => x.key === this.accent)
      return c ? c.label : '蓝色'
    }
  },
  async mounted() {
    try {
      this.lang = localStorage.getItem('language') || 'zh'
      const t = localStorage.getItem('vb_theme') || 'light'
      this.theme = ['light', 'dark', 'system'].includes(t) ? t : 'light'
      const a = localStorage.getItem('vb_accent') || 'blue'
      this.accent = this.accentList.some(x => x.key === a) ? a : 'blue'
      this.surface = localStorage.getItem('vb_surface') === 'glass' ? 'glass' : 'solid'
      this.compact = localStorage.getItem('vb_compact') === '1'
      this.closeAction = localStorage.getItem(CLOSE_KEY) || 'ask'
      this.updateChannel = localStorage.getItem('vb_update_channel') || 'stable'
    } catch (e) {
      // ignore
    }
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
      if (gd.startupPage === 'blank') this.startupPage = 'blank'
      this.useSystemProxy = gd.useSystemProxy !== false
      this.clearCacheOnLaunch = gd.clearCacheOnLaunch === true
      this.dnsMode = ['system', 'cloudflare', 'google', 'custom'].includes(gd.dnsMode) ? gd.dnsMode : 'system'
      this.dnsTemplate = gd.dnsTemplate || ''
    } catch (e) {
      // ignore
    }
    try {
      const ret = await chromeSend('getAutoStart')
      this.autoStart = (ret && ret.data !== undefined ? ret.data : ret) === true
    } catch (e) {
      this.autoStart = false
    }
    try {
      const ret = await chromeSend('getWindowMaterial')
      const val = ret && ret.data !== undefined ? ret.data : ret
      if (['none', 'mica', 'acrylic'].includes(val)) this.windowMaterial = val
    } catch (e) {
      // ignore
    }
    try {
      const ret = await chromeSend('getCloseAction')
      const val = ret && ret.data !== undefined ? ret.data : ret
      if (['ask', 'minimize', 'exit'].includes(val)) this.closeAction = val
    } catch (e) {
      // ignore
    }
  },
  methods: {
    dispatchPrefs() {
      try {
        window.dispatchEvent(new Event('vb-prefs-changed'))
      } catch (e) {
        // ignore
      }
    },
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
      this.dispatchPrefs()
    },
    saveAccent(v) {
      this.accent = v
      try {
        localStorage.setItem('vb_accent', v)
      } catch (e) {
        // ignore
      }
      this.dispatchPrefs()
    },
    saveSurface(v) {
      this.surface = v
      try {
        localStorage.setItem('vb_surface', v)
      } catch (e) {
        // ignore
      }
      this.dispatchPrefs()
    },
    saveCompact(v) {
      this.compact = !!v
      try {
        localStorage.setItem('vb_compact', this.compact ? '1' : '0')
      } catch (e) {
        // ignore
      }
      this.dispatchPrefs()
    },
    async saveStartup(v) {
      this.startupPage = v
      try {
        await setGlobalData('startupPage', v)
        this.$notify({ title: '已保存', message: '环境启动页设置已更新', type: 'success', duration: 1800 })
      } catch (e) {
        this.$notify.error({ title: '保存失败', message: String((e && e.message) || e) })
      }
    },
    async saveCloseAction(v) {
      try {
        localStorage.setItem(CLOSE_KEY, v)
      } catch (e) {
        // ignore
      }
      try {
        await chromeSend('setCloseAction', v)
        this.$notify({ title: '已保存', message: '控制台关闭行为已更新', type: 'success', duration: 1800 })
      } catch (e) {
        this.$notify.error({ title: '保存失败', message: String((e && e.message) || e) })
      }
    },
    async saveWindowMaterial(v) {
      try {
        await chromeSend('setWindowMaterial', v)
        this.$notify({ title: '已保存', message: '窗口材质将在下次启动控制台时生效', type: 'success', duration: 2200 })
      } catch (e) {
        this.$notify.error({ title: '保存失败', message: String((e && e.message) || e) })
      }
    },
    async saveClearCache(v) {
      this.clearCacheOnLaunch = !!v
      try {
        await setGlobalData('clearCacheOnLaunch', this.clearCacheOnLaunch)
        this.$notify({ title: '已保存', message: v ? '启动环境前将清理缓存（保留 Cookie）' : '启动环境前不再清理缓存', type: 'success', duration: 2000 })
      } catch (e) {
        this.$notify.error({ title: '保存失败', message: String((e && e.message) || e) })
      }
    },
    async saveDns(v) {
      if (v === 'custom' && this.dnsTemplate && !/^https:\/\//i.test(String(this.dnsTemplate).trim())) {
        this.$message.warning('自定义 DoH 模板必须为 https:// 链接')
        return
      }
      try {
        await setGlobalData('dnsMode', this.dnsMode)
        await setGlobalData('dnsTemplate', String(this.dnsTemplate || '').trim())
        this.$notify({ title: '已保存', message: this.dnsMode === 'system' ? 'DNS 解析跟随系统' : 'DNS 解析设置已保存，新启动的环境将生效', type: 'success', duration: 2200 })
      } catch (e) {
        this.$notify.error({ title: '保存失败', message: String((e && e.message) || e) })
      }
    },
    async saveSystemProxy(v) {
      this.useSystemProxy = !!v
      try {
        await setGlobalData('useSystemProxy', this.useSystemProxy)
        this.$notify({ title: '已保存', message: v ? '默认环境将继承系统代理' : '默认环境将直连（自定义代理仍生效）', type: 'success', duration: 2000 })
      } catch (e) {
        this.$notify.error({ title: '保存失败', message: String((e && e.message) || e) })
      }
    },
    async saveAutoStart(v) {
      this.savingAutoStart = true
      try {
        const ret = await chromeSend('setAutoStart', !!v)
        const ok = (ret && ret.data !== undefined ? ret.data : ret) === true
        this.autoStart = !!v && ok
        if (v && !ok) {
          this.$notify({ title: '设置失败', message: '写入开机启动项失败，请检查系统权限', type: 'warning', duration: 3000 })
        } else {
          this.$notify({ title: '已保存', message: v ? '已开启开机自启' : '已关闭开机自启', type: 'success', duration: 1800 })
        }
      } catch (e) {
        this.autoStart = false
        this.$notify.error({ title: '设置失败', message: String((e && e.message) || e) })
      }
      this.savingAutoStart = false
    },
    saveChannel(v) {
      try {
        localStorage.setItem('vb_update_channel', v)
      } catch (e) {
        // ignore
      }
      if (v === 'stable') {
        this.openUrl('https://github.com/sayhi2026-dot/VB/releases/latest')
      }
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
  max-width: 1180px;
}
.set-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--vb-card);
  border: 1px solid var(--vb-border);
  border-radius: 12px;
  padding: 16px 18px;
  margin-bottom: 12px;
}
.hero-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.hero-ic {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: var(--vb-primary-soft);
  color: var(--vb-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
}
.hero-title {
  font-size: 17px;
  font-weight: 650;
  color: var(--vb-text);
}
.hero-sub {
  font-size: 12px;
  color: var(--vb-text-3);
  margin-top: 3px;
}
.hero-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
.hero-ver {
  font-size: 11px;
  color: var(--vb-text-3);
  background: rgba(148, 163, 184, 0.14);
  border-radius: 8px;
  padding: 2px 8px;
}
.set-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  align-items: start;
}
.set-card {
  border-radius: 10px;
  border: 1px solid var(--vb-border);
  background: var(--vb-card);
  ::v-deep .el-card__header {
    padding: 11px 16px;
    border-bottom: 1px solid var(--vb-border);
  }
  ::v-deep .el-card__body {
    padding: 14px 16px 4px;
  }
}
.set-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--vb-text);
}
.set-tip {
  color: var(--vb-text-3);
  font-size: 11px;
  line-height: 1.7;
  padding: 0 0 8px 120px;
}
.compact-tip {
  margin-top: -6px;
}
.inline-tip {
  color: var(--vb-text-3);
  font-size: 11px;
  margin-left: 8px;
  line-height: 1.5;
}
.swatches {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.swatch {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  cursor: pointer;
  border: 2px solid transparent;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.18);
  transition: transform 0.12s;
  &:hover {
    transform: scale(1.08);
  }
  &.on {
    border-color: #fff;
    box-shadow: 0 0 0 2px var(--vb-primary);
  }
  i {
    font-size: 12px;
    font-weight: 700;
  }
}
.swatch-tip {
  font-size: 11px;
  color: var(--vb-text-3);
  margin-left: 4px;
}
.set-path {
  display: inline-block;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
  background: rgba(148, 163, 184, 0.14);
  padding: 4px 8px;
  border-radius: 5px;
  font-size: 12px;
  color: var(--vb-text-2);
}
.kbd {
  background: rgba(148, 163, 184, 0.16);
  border: 1px solid var(--vb-border);
  border-radius: 4px;
  padding: 0 4px;
  font-size: 11px;
}
@media (max-width: 900px) {
  .set-grid {
    grid-template-columns: 1fr;
  }
}
</style>
