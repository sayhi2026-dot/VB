<template>
  <div class="vb-shell" :class="{ 'vb-dark': isDark }">
    <aside class="vb-side">
      <router-link to="/index" class="vb-logo" title="Virtual Browser">
        <span class="vb-logo-mark">V</span>
      </router-link>
      <nav class="vb-nav">
        <router-link
          v-for="item in navItems"
          :key="item.path"
          :to="item.path"
          class="vb-nav-item"
          :class="{ active: isActive(item.path) }"
          :title="item.label"
        >
          <i :class="item.icon" />
        </router-link>
      </nav>
    </aside>

    <div class="vb-main">
      <header class="vb-topbar">
        <div class="vb-crumb">
          <i class="el-icon-s-fold vb-collapse" />
          <template v-for="(part, idx) in breadcrumb">
            <span v-if="idx > 0" :key="'s' + idx" class="vb-crumb-sep">/</span>
            <span :key="'t' + idx" class="vb-crumb-item">{{ part }}</span>
          </template>
        </div>

        <div class="vb-tools">
          <button class="vb-tool-btn" :title="isDark ? '浅色主题' : '深色主题'" @click="toggleTheme">
            <i :class="isDark ? 'el-icon-sunny' : 'el-icon-moon'" />
          </button>
          <lang-select class="vb-lang" />
          <button class="vb-tool-btn vb-tool-text" @click="openReleases">
            <i class="el-icon-refresh" /> {{ $t('navbar.checkUpdate') }}
          </button>
          <el-dropdown trigger="click" class="vb-user" @command="handleCommand">
            <span class="vb-user-inner">
              <span class="vb-avatar"><i class="el-icon-user-solid" /></span>
              <span class="vb-username">{{ username || 'admin' }}</span>
              <i class="el-icon-arrow-down" />
            </span>
            <el-dropdown-menu slot="dropdown">
              <el-dropdown-item command="logout">{{ $t('navbar.logOut') }}</el-dropdown-item>
            </el-dropdown-menu>
          </el-dropdown>
        </div>
      </header>

      <main class="vb-content">
        <router-view />
      </main>
    </div>
  </div>
</template>

<script>
import LangSelect from '@/components/LangSelect'
import { getLocalUsername } from '@/utils/localAuth'

export default {
  name: 'Layout',
  components: { LangSelect },
  data() {
    return {
      isDark: false,
      username: ''
    }
  },
  computed: {
    navItems() {
      return [
        {
          path: '/index',
          icon: 'el-icon-monitor',
          label: this.$t('route.browser') + ' / ' + this.$t('route.browser_list')
        },
        { path: '/group', icon: 'el-icon-folder-opened', label: this.$t('route.group') },
        { path: '/proxy', icon: 'el-icon-connection', label: this.$t('route.proxy') },
        { path: '/backup', icon: 'el-icon-document', label: this.$t('route.backup') },
        { path: '/settings', icon: 'el-icon-setting', label: this.$t('route.settings') }
      ]
    },
    breadcrumb() {
      const path = this.$route.path
      if (path === '/index' || path === '/') return [this.$t('route.browser'), '环境列表']
      if (path === '/group') return [this.$t('route.browser'), this.$t('route.group')]
      if (path.startsWith('/proxy')) return [this.$t('route.proxy')]
      if (path.startsWith('/settings')) return [this.$t('route.settings')]
      if (path.startsWith('/backup')) return [this.$t('route.backup')]
      const titles = (this.$route.matched || [])
        .map(r => r.meta && r.meta.title)
        .filter(Boolean)
        .map(t => this.$t('route.' + t))
      return titles.length ? titles : ['Virtual Browser']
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
      return path === '/index'
        ? this.$route.path === '/index' || this.$route.path === '/'
        : this.$route.path.startsWith(path)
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
    openReleases() {
      window.open('https://github.com/sayhi2026-dot/VB/releases/latest', '_blank', 'noopener')
    },
    handleCommand(cmd) {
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
  --vb-side: #0f172a;
  --vb-bg: #f5f6fa;
  --vb-card: #ffffff;
  --vb-text: #303133;
  --vb-text-2: #606266;
  --vb-text-3: #909399;
  --vb-border: #e5e7eb;
  --vb-primary: #6759f7;
  --vb-primary-soft: #eeecff;
  display: flex;
  min-height: 100vh;
  background: var(--vb-bg);
  color: var(--vb-text);

  &.vb-dark {
    --vb-bg: #121212;
    --vb-card: #1e1e1e;
    --vb-text: #e6e6e6;
    --vb-text-2: #b3b3b3;
    --vb-text-3: #8a8f99;
    --vb-border: #333;
  }
}

.vb-side {
  position: fixed;
  left: 0;
  top: 0;
  bottom: 0;
  width: 60px;
  background: var(--vb-side);
  display: flex;
  flex-direction: column;
  align-items: center;
  z-index: 1001;
}

.vb-logo {
  width: 100%;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.vb-logo-mark {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-weight: 800;
  font-size: 16px;
  font-family: Arial, sans-serif;
  background: linear-gradient(145deg, #60a5fa, #2563eb);
  box-shadow: 0 2px 6px rgba(37, 99, 235, 0.35);
}

.vb-nav {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: 100%;
  margin-top: 14px;
  gap: 6px;
}
.vb-nav-item {
  position: relative;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
  font-size: 19px;
  transition: all 0.15s;
  &:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.06);
  }
  &.active {
    color: #fff;
    background: rgba(103, 89, 247, 0.22);
    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 10px;
      bottom: 10px;
      width: 3px;
      border-radius: 0 3px 3px 0;
      background: var(--vb-primary);
    }
  }
}

.vb-main {
  flex: 1;
  margin-left: 60px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.vb-topbar {
  height: 56px;
  flex: none;
  background: var(--vb-card);
  border-bottom: 1px solid var(--vb-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px 0 14px;
}

.vb-crumb {
  display: flex;
  align-items: center;
  font-size: 13px;
  color: var(--vb-text-2);
  .vb-collapse {
    font-size: 18px;
    margin-right: 12px;
    color: var(--vb-text-2);
  }
  .vb-crumb-sep {
    margin: 0 6px;
    color: #c0c4cc;
  }
  .vb-crumb-item:last-child {
    color: var(--vb-text);
  }
}

.vb-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}
.vb-tool-btn {
  border: 0;
  background: transparent;
  color: var(--vb-text-2);
  cursor: pointer;
  height: 32px;
  padding: 0 8px;
  border-radius: 4px;
  font-size: 16px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  &:hover {
    background: rgba(0, 0, 0, 0.04);
    color: var(--vb-primary);
  }
}
.vb-tool-text {
  font-size: 13px;
}
.vb-lang {
  display: inline-flex;
  align-items: center;
  padding: 0 6px;
  .international-icon {
    font-size: 16px;
    color: var(--vb-text-2);
  }
}
.vb-user {
  margin-left: 8px;
  cursor: pointer;
  .vb-user-inner {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--vb-text);
  }
  .vb-avatar {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: #f59e0b;
    color: #fff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
  }
  .vb-username {
    max-width: 120px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.vb-content {
  flex: 1;
  min-width: 0;
  padding: 16px;
}
</style>
