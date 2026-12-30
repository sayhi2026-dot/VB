<template>
  <div class="vb-shell" :class="{ 'vb-dark': isDark }">
    <header class="vb-header">
      <div class="vb-brand">
        <span class="vb-logo-mark">V</span>
        <span class="vb-brand-name">VirtualBrowser</span>
        <span class="vb-version">0.7.2</span>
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
        <button class="vb-kb" title="搜索环境（Ctrl+K）" @click="focusSearch">
          <i class="el-icon-search" />
          <span class="vb-kb-label">Ctrl K</span>
        </button>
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
  </div>
</template>

<script>
import { getLocalUsername } from '@/utils/localAuth'

export default {
  name: 'Layout',
  data() {
    return {
      isDark: false,
      username: ''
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
    }
  },
  created() {
    this.username = getLocalUsername()
    try {
      this.isDark = localStorage.getItem('vb_theme') === 'dark'
    } catch (e) {
      this.isDark = false
    }
    this.applyTheme()
  },
  beforeDestroy() {
    document.body.classList.remove('vb-dark-body')
  },
  methods: {
    isActive(path) {
      if (path === '/index') return this.$route.path === '/index' || this.$route.path === '/'
      return this.$route.path.startsWith(path)
    },
    toggleTheme() {
      this.isDark = !this.isDark
      try {
        localStorage.setItem('vb_theme', this.isDark ? 'dark' : 'light')
      } catch (e) {
        // ignore
      }
      this.applyTheme()
    },
    applyTheme() {
      document.body.classList.toggle('vb-dark-body', this.isDark)
    },
    focusSearch() {
      if (this.$route.path !== '/index') this.$router.push('/index')
      setTimeout(() => {
        const el = document.querySelector('.search-input input')
        if (el) el.focus()
      }, 250)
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
  --vb-primary: #2f6bf6;
  --vb-primary-soft: #eaf1ff;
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
    --vb-primary: #5b8cff;
    --vb-primary-soft: #1d2a45;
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
</style>
