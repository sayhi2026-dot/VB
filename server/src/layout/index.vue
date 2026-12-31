<template>
  <div class="vb-shell" :class="{ 'vb-dark': isDark }">
    <header class="vb-header">
      <div class="vb-brand">
        <span class="vb-logo-mark">V</span>
        <span class="vb-brand-name">VirtualBrowser</span>
        <span class="vb-version">0.24.0</span>
      </div>

      <nav class="vb-tabs">
        <router-link
          v-for="tab in tabs"
          :key="tab.path"
          :to="tab.path"
          class="vb-tab"
          :class="{ active: isActive(tab.path) }"
        >
          {{ tab.label }}
        </router-link>
      </nav>

      <div class="vb-tools">
        <button class="vb-icon-btn" title="通知">
          <i class="el-icon-bell" />
        </button>
        <button class="vb-icon-btn" :title="isDark ? '浅色主题' : '深色主题'" @click="toggleTheme">
          <i :class="isDark ? 'el-icon-sunny' : 'el-icon-moon'" />
        </button>
        <el-dropdown trigger="click" class="vb-user" @command="handleCommand">
          <span class="vb-user-btn">
            <i class="el-icon-user" />
            <span class="vb-username">{{ username || 'admin' }}</span>
            <i class="el-icon-arrow-down" />
          </span>
          <el-dropdown-menu slot="dropdown">
            <el-dropdown-item command="settings">系统设置</el-dropdown-item>
            <el-dropdown-item command="update">检查更新</el-dropdown-item>
            <el-dropdown-item divided command="logout">{{ $t('navbar.logOut') }}</el-dropdown-item>
          </el-dropdown-menu>
        </el-dropdown>
      </div>
    </header>

    <main class="vb-page">
      <router-view />
    </main>

    <div v-if="paletteVisible" class="vb-palette-mask" @click.self="closePalette">
      <div class="vb-palette">
        <div class="vb-palette-input">
          <i class="el-icon-search" />
          <input
            ref="paletteInput"
            v-model="paletteQuery"
            placeholder="搜索环境名称、分组或输入命令…"
            @keydown.down.prevent="movePalette(1)"
            @keydown.up.prevent="movePalette(-1)"
            @keydown.enter.prevent="runPalette"
            @keydown.esc.prevent="closePalette"
          />
          <span class="vb-esc">ESC</span>
        </div>
        <div class="vb-palette-list">
          <div v-if="paletteItems.length === 0" class="vb-palette-empty">没有匹配的环境或命令</div>
          <div
            v-for="(item, i) in paletteItems"
            :key="item.id"
            class="vb-palette-item"
            :class="{ active: i === paletteIndex }"
            @mouseenter="paletteIndex = i"
            @click="pickPalette(item)"
          >
            <i :class="item.icon" />
            <div class="p-main">
              <div class="p-title">{{ item.label }}</div>
              <div class="p-sub">{{ item.sub }}</div>
            </div>
            <span class="p-tag">{{ item.tag }}</span>
          </div>
        </div>
        <div class="vb-palette-foot">
          <span>↑↓ 选择</span>
          <span>Enter 打开</span>
          <span>Esc 关闭</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { getLocalUsername } from '@/utils/localAuth'
import { getBrowserList } from '@/api/native'

const ACCENTS = ['blue', 'indigo', 'purple', 'teal', 'rose', 'amber']

export default {
  name: 'Layout',
  data() {
    return {
      isDark: false,
      username: '',
      paletteVisible: false,
      paletteQuery: '',
      paletteEnvs: [],
      paletteIndex: 0,
      media: null
    }
  },
  computed: {
    tabs() {
      return [
        { path: '/index', label: '环境工作台' },
        { path: '/backup', label: '云同步' },
        { path: '/extensions', label: '插件' },
        { path: '/proxy', label: '代理' },
        { path: '/api', label: 'API' },
        { path: '/settings', label: '设置' }
      ]
    },
    paletteItems() {
      const actions = [
        { id: 'act-create', icon: 'el-icon-plus', label: '创建浏览器', sub: '新建一个指纹环境', tag: '操作', route: { path: '/index', query: { new: '1' } } },
        { id: 'act-sync', icon: 'el-icon-menu', label: '打开同步器', sub: '多环境宫格排列窗口', tag: '操作', route: { path: '/index', query: { action: 'sync' } } },
        { id: 'act-speed', icon: 'el-icon-lightning', label: '代理全测速', sub: '检测代理库连通性', tag: '操作', route: { path: '/index', query: { action: 'speed' } } },
        { id: 'act-closeall', icon: 'el-icon-switch-button', label: '关闭全部环境', sub: '停止所有正在运行的浏览器窗口', tag: '操作', route: { path: '/index', query: { action: 'closeall' } } },
        { id: 'act-backup', icon: 'el-icon-cloudy', label: '云同步 / 备份恢复', sub: 'WebDAV · OneDrive · Google Drive · JSON', tag: '页面', route: { path: '/backup' } },
        { id: 'act-ext', icon: 'el-icon-s-grid', label: '插件管理', sub: '上传与管理浏览器扩展', tag: '页面', route: { path: '/extensions' } },
        { id: 'act-proxy', icon: 'el-icon-connection', label: '代理管理', sub: '代理库、批量导入、状态检测', tag: '页面', route: { path: '/proxy' } },
        { id: 'act-api', icon: 'el-icon-link', label: '本地 API', sub: 'REST 接口与 API Key', tag: '页面', route: { path: '/api' } },
        { id: 'act-settings', icon: 'el-icon-setting', label: '系统设置', sub: '外观、语言、账户、数据', tag: '页面', route: { path: '/settings' } }
      ]
      const envs = (this.paletteEnvs || []).map(e => {
        let proxy = '系统代理'
        if (e.proxy && e.proxy.mode === 1) proxy = '不使用代理'
        else if (e.proxy && e.proxy.mode === 2) proxy = `${e.proxy.protocol || ''} ${e.proxy.host || ''}:${e.proxy.port || ''}`
        return {
          id: 'env-' + e.id,
          icon: 'el-icon-monitor',
          label: e.name,
          sub: `ID ${e.id} · ${e.group || '默认分组'} · ${proxy}`,
          tag: e.isRunning ? '运行中' : '环境',
          route: { path: '/index', query: { search: e.name } }
        }
      })
      const q = (this.paletteQuery || '').trim().toLowerCase()
      return [...envs, ...actions]
        .filter(x => !q || `${x.label} ${x.sub}`.toLowerCase().includes(q))
        .slice(0, 12)
    }
  },
  watch: {
    paletteQuery() {
      this.paletteIndex = 0
    },
    '$route.query'() {
      // palette handles navigation through pickPalette
    }
  },
  created() {
    this.username = getLocalUsername()
    this.applyPreferences()
    this.initNotifyStream()
    this.onKeydown = e => {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
        e.preventDefault()
        if (this.paletteVisible) this.closePalette()
        else this.openPalette()
      } else if (e.key === 'Escape' && this.paletteVisible) {
        this.closePalette()
      }
    }
    window.addEventListener('keydown', this.onKeydown)
    this.onPrefsChanged = () => this.applyPreferences()
    window.addEventListener('vb-prefs-changed', this.onPrefsChanged)
    if (window.matchMedia) {
      this.media = window.matchMedia('(prefers-color-scheme: dark)')
      this.onMediaChange = () => this.applyPreferences()
      if (this.media.addEventListener) this.media.addEventListener('change', this.onMediaChange)
      else if (this.media.addListener) this.media.addListener(this.onMediaChange)
    }
  },
  beforeDestroy() {
    if (this._notifyRetry) {
      clearTimeout(this._notifyRetry)
      this._notifyRetry = null
    }
    if (this._notifyStream) {
      try {
        this._notifyStream.close()
      } catch (e) {
        // ignore
      }
      this._notifyStream = null
    }
    window.removeEventListener('keydown', this.onKeydown)
    window.removeEventListener('vb-prefs-changed', this.onPrefsChanged)
    if (this.media && this.onMediaChange) {
      if (this.media.removeEventListener) this.media.removeEventListener('change', this.onMediaChange)
      else if (this.media.removeListener) this.media.removeListener(this.onMediaChange)
    }
    document.body.classList.remove('vb-dark-body', 'vb-compact', 'vb-glass')
    document.body.className = document.body.className.replace(/\bvb-accent-\w+\b/g, '').trim()
  },
  methods: {
    initNotifyStream() {
      if (typeof EventSource === 'undefined') return
      const token = (window.__VB__ && window.__VB__.token) || ''
      if (!token) return
      try {
        const es = new EventSource('/api/events?token=' + encodeURIComponent(token))
        this._notifyStream = es
        es.onmessage = ev => {
          try {
            const data = JSON.parse(ev.data)
            if (data && data.type === 'toast') {
              this.$notify({
                title: data.title || '提示',
                message: data.message || '',
                type: data.level === 'warning' ? 'warning' : data.level === 'info' ? 'info' : 'success',
                duration: 5000
              })
            }
          } catch (e) {
            // ignore malformed SSE payload
          }
        }
        es.onerror = () => {
          try {
            es.close()
          } catch (e) {
            // ignore
          }
          if (this._notifyStream === es) this._notifyStream = null
          if (this._notifyRetry) clearTimeout(this._notifyRetry)
          this._notifyRetry = setTimeout(() => this.initNotifyStream(), 5000)
        }
      } catch (e) {
        // EventSource unavailable
      }
    },
    isActive(path) {
      if (path === '/index') return this.$route.path === '/index' || this.$route.path === '/'
      return this.$route.path.startsWith(path)
    },
    toggleTheme() {
      const nextDark = !this.isDark
      try {
        localStorage.setItem('vb_theme', nextDark ? 'dark' : 'light')
      } catch (e) {
        // ignore
      }
      this.applyPreferences()
    },
    applyPreferences() {
      try {
        const mode = localStorage.getItem('vb_theme') || 'light'
        const prefersDark = !!(this.media && this.media.matches) ||
          !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
        this.isDark = mode === 'dark' || (mode === 'system' && prefersDark)
        document.body.classList.toggle('vb-dark-body', this.isDark)
        let accent = localStorage.getItem('vb_accent') || 'blue'
        if (!ACCENTS.includes(accent)) accent = 'blue'
        document.body.classList.remove(...ACCENTS.map(a => 'vb-accent-' + a))
        document.body.classList.add('vb-accent-' + accent)
        document.body.classList.toggle('vb-compact', localStorage.getItem('vb_compact') === '1')
        document.body.classList.toggle('vb-glass', localStorage.getItem('vb_surface') === 'glass')
      } catch (e) {
        // ignore
      }
    },
    async openPalette() {
      this.paletteVisible = true
      this.paletteQuery = ''
      this.paletteIndex = 0
      try {
        this.paletteEnvs = (await getBrowserList()) || []
      } catch (e) {
        this.paletteEnvs = []
      }
      this.$nextTick(() => {
        if (this.$refs.paletteInput) this.$refs.paletteInput.focus()
      })
    },
    closePalette() {
      this.paletteVisible = false
    },
    movePalette(delta) {
      const n = this.paletteItems.length
      if (!n) return
      this.paletteIndex = (this.paletteIndex + delta + n) % n
    },
    runPalette() {
      const item = this.paletteItems[this.paletteIndex]
      if (item) this.pickPalette(item)
    },
    pickPalette(item) {
      this.paletteVisible = false
      this.$router.push(item.route).catch(() => {})
    },
    focusSearch() {
      this.openPalette()
    },
    handleCommand(cmd) {
      if (cmd === 'settings') this.$router.push('/settings')
      if (cmd === 'update') window.open('https://github.com/sayhi2026-dot/VB/releases/latest', '_blank', 'noopener')
      if (cmd === 'logout') {
        this.$store.dispatch('user/logout').then(() => {
          this.$router.push('/login')
        })
      }
    }
  }
}
</script>

<style lang="scss">
.vb-shell {
  --vb-bg: #f3f6fb;
  --vb-card: #ffffff;
  --vb-text: #1f2937;
  --vb-text-2: #4b5563;
  --vb-text-3: #8a93a6;
  --vb-border: #e5eaf2;
  --vb-primary: var(--vb-accent, #2f6bf6);
  --vb-primary-soft: color-mix(in srgb, var(--vb-primary) 14%, transparent);
  min-height: 100vh;
  background: var(--vb-bg);
  color: var(--vb-text);

  &.vb-dark {
    --vb-bg: #101317;
    --vb-card: #171b22;
    --vb-text: #e6e9ef;
    --vb-text-2: #b3bac8;
    --vb-text-3: #8a93a6;
    --vb-border: #2a3140;
    --vb-primary: var(--vb-accent, #5b8cff);
    --vb-primary-soft: color-mix(in srgb, var(--vb-primary) 20%, transparent);
  }
}

.vb-header {
  height: 56px;
  display: flex;
  align-items: center;
  padding: 0 16px 0 18px;
  background: var(--vb-card);
  border-bottom: 1px solid var(--vb-border);
  position: sticky;
  top: 0;
  z-index: 1000;
}

.vb-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 230px;
  flex: none;
}
.vb-logo-mark {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-weight: 800;
  font-size: 15px;
  font-family: Arial, sans-serif;
  background: linear-gradient(145deg, #60a5fa, #2563eb);
  box-shadow: 0 2px 6px rgba(37, 99, 235, 0.3);
}
.vb-brand-name {
  font-size: 16px;
  font-weight: 700;
  color: var(--vb-text);
  letter-spacing: 0.2px;
}
.vb-version {
  font-size: 11px;
  color: var(--vb-text-3);
  background: rgba(148, 163, 184, 0.15);
  border-radius: 10px;
  padding: 1px 7px;
}

.vb-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  background: rgba(148, 163, 184, 0.12);
  border-radius: 10px;
  padding: 4px;
  height: 38px;
}
.vb-tab {
  padding: 0 14px;
  height: 30px;
  line-height: 30px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--vb-text-2);
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s;
  &:hover {
    color: var(--vb-primary);
  }
  &.active {
    background: var(--vb-card);
    color: var(--vb-primary);
    font-weight: 500;
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.08);
  }
}

.vb-tools {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
}
.vb-kb {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  border: 1px solid var(--vb-border);
  background: transparent;
  color: var(--vb-text-3);
  border-radius: 15px;
  padding: 0 10px;
  font-size: 12px;
  cursor: pointer;
  &:hover {
    border-color: var(--vb-primary);
    color: var(--vb-primary);
  }
  .vb-kb-label {
    background: rgba(148, 163, 184, 0.16);
    border-radius: 6px;
    padding: 1px 5px;
    font-size: 11px;
  }
}
.vb-icon-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 0;
  background: transparent;
  color: var(--vb-text-2);
  font-size: 17px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  &:hover {
    background: rgba(148, 163, 184, 0.16);
    color: var(--vb-primary);
  }
}
.vb-user {
  margin-left: 4px;
  cursor: pointer;
  .vb-user-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 13px;
    color: var(--vb-text);
    border: 1px solid var(--vb-border);
    border-radius: 16px;
    padding: 4px 10px;
    background: var(--vb-card);
    &:hover {
      border-color: var(--vb-primary);
      color: var(--vb-primary);
    }
  }
  .vb-username {
    max-width: 110px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.vb-page {
  min-height: calc(100vh - 56px);
  padding: 14px 18px 20px;
}

body.vb-dark-body {
  background: #101317;
}

/* Accent palettes (settings → 主题色) */
body.vb-accent-blue { --vb-accent: #2f6bf6; }
body.vb-accent-indigo { --vb-accent: #4f46e5; }
body.vb-accent-purple { --vb-accent: #7c3aed; }
body.vb-accent-teal { --vb-accent: #0d9488; }
body.vb-accent-rose { --vb-accent: #e11d48; }
body.vb-accent-amber { --vb-accent: #d97706; }

/* Compact density (settings → 紧凑模式) */
body.vb-compact {
  .vb-header { height: 46px; padding: 0 12px; }
  .vb-brand { width: 205px; }
  .vb-page { padding: 10px 12px 14px; }
  .wb-side { width: 186px; top: 56px; max-height: calc(100vh - 68px); }
  .wb { gap: 10px; }
  .wb-stats { gap: 6px; margin-bottom: 8px; }
  .wb-stat { padding: 7px 9px; }
  .wb-stat-val { font-size: 17px; margin-top: 4px; }
  .wb .filter-container { padding: 7px 9px; margin-bottom: 8px; }
  .wb-side-scroll { padding: 6px 6px 4px; }
  .wb-side-title { padding: 8px 8px 4px; }
  .wb-group, .wb-recent-row { padding: 4px 8px; }
  .wb-quick-card { margin-bottom: 6px; padding: 6px; }
  .wb-quick-grid button { padding: 4px 2px; }
  .el-table td, .el-table th { padding: 6px 0; }
}

/* Frosted surface (settings → 表面材质) */
body.vb-glass {
  .vb-shell { --vb-bg: #eef3fa; }
  .vb-shell.vb-dark { --vb-bg: #0b0e13; }
  .vb-header, .wb-side, .wb-stat, .wb .filter-container, .env-card, .ext-head, .api-block, .set-card {
    background: color-mix(in srgb, var(--vb-card) 82%, transparent) !important;
    backdrop-filter: saturate(1.4) blur(14px);
  }
}

/* Ctrl K command palette */
.vb-palette-mask {
  position: fixed;
  inset: 0;
  z-index: 3000;
  background: rgba(15, 23, 42, 0.32);
  backdrop-filter: blur(3px);
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 11vh;
}
.vb-palette {
  width: min(620px, calc(100vw - 32px));
  background: var(--vb-card);
  border: 1px solid var(--vb-border);
  border-radius: 14px;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.24);
  overflow: hidden;
  color: var(--vb-text);
}
.vb-palette-input {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--vb-border);
  i {
    font-size: 17px;
    color: var(--vb-text-3);
  }
  input {
    flex: 1;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--vb-text);
    font-size: 15px;
    &::placeholder { color: var(--vb-text-3); }
  }
  .vb-esc {
    font-size: 10px;
    color: var(--vb-text-3);
    border: 1px solid var(--vb-border);
    border-radius: 4px;
    padding: 1px 5px;
  }
}
.vb-palette-list {
  max-height: 52vh;
  overflow-y: auto;
  padding: 6px;
}
.vb-palette-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 8px;
  cursor: pointer;
  > i {
    width: 30px;
    height: 30px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--vb-primary-soft);
    color: var(--vb-primary);
    font-size: 15px;
    flex: none;
  }
  .p-main { flex: 1; min-width: 0; }
  .p-title {
    font-size: 13px;
    color: var(--vb-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .p-sub {
    font-size: 11px;
    color: var(--vb-text-3);
    margin-top: 2px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .p-tag {
    font-size: 11px;
    color: var(--vb-text-3);
    background: rgba(148, 163, 184, 0.14);
    border-radius: 5px;
    padding: 2px 7px;
    flex: none;
  }
  &.active, &:hover {
    background: var(--vb-primary-soft);
    .p-title { color: var(--vb-primary); }
  }
}
.vb-palette-empty {
  text-align: center;
  color: var(--vb-text-3);
  font-size: 13px;
  padding: 28px 0;
}
.vb-palette-foot {
  display: flex;
  gap: 16px;
  padding: 8px 16px;
  border-top: 1px solid var(--vb-border);
  font-size: 11px;
  color: var(--vb-text-3);
  background: rgba(148, 163, 184, 0.06);
}
</style>
