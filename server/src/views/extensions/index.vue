<template>
  <div class="ext-page">
    <div class="page-hero">
      <div class="ph-left">
        <span class="ph-ic"><i class="el-icon-s-grid" /></span>
        <div>
          <div class="ph-title">插件管理</div>
          <div class="ph-sub">已安装 {{ list.length }} 个扩展 · 全局启用 {{ countGlobal }} · 定向环境 {{ countEnvs }} · 已禁用 {{ countDisabled }}</div>
        </div>
      </div>
      <div class="ph-right">
        <el-button size="mini" @click="openUrl('https://chromewebstore.google.com/')">Chrome 商店</el-button>
        <el-button size="mini" @click="openUrl('https://microsoftedge.microsoft.com/addons/Microsoft-Edge-Extensions-Home')">Edge 商店</el-button>
        <el-button size="mini" type="primary" :loading="uploading" @click="pickFile">
          {{ uploading ? '安装中…' : '上传 CRX / ZIP' }}
        </el-button>
        <input ref="file" type="file" accept=".crx,.zip" style="display: none" @change="onFile" />
      </div>
    </div>

    <el-tabs v-model="activeTab" class="ext-tabs">
      <el-tab-pane :label="`本地扩展 (${list.length})`" name="local">
        <div class="ext-filter card">
          <el-input
            v-model="keyword"
            class="search-input"
            size="small"
            clearable
            prefix-icon="el-icon-search"
            placeholder="搜索扩展名称、描述、权限或 ID…"
            style="width: 280px"
          />
          <div class="seg">
            <span :class="{ on: filter === 'all' }" @click="filter = 'all'">全部 ({{ list.length }})</span>
            <span :class="{ on: filter === 'global' }" @click="filter = 'global'">全局启用 ({{ countGlobal }})</span>
            <span :class="{ on: filter === 'envs' }" @click="filter = 'envs'">定向环境 ({{ countEnvs }})</span>
            <span :class="{ on: filter === 'disabled' }" @click="filter = 'disabled'">已禁用 ({{ countDisabled }})</span>
          </div>
        </div>

        <div v-if="!loading && filtered.length === 0" class="card empty">
          <i class="el-icon-s-grid" />
          <div class="empty-title">{{ list.length ? '没有匹配的扩展' : '暂无已安装插件' }}</div>
          <div class="empty-sub">可将 .crx / .zip 文件直接上传；全局启用后所有环境启动时加载，也可指定到部分环境</div>
          <el-button type="primary" size="small" @click="pickFile">上传本地 CRX / ZIP 扩展</el-button>
        </div>

        <div v-else class="card ext-table-card">
          <el-table v-loading="loading" :data="filtered" style="width: 100%">
            <el-table-column label="扩展" min-width="240">
              <template slot-scope="{ row }">
                <div class="ext-name">
                  <span class="ext-badge">{{ (row.name || '?').slice(0, 1).toUpperCase() }}</span>
                  <div class="ext-main">
                    <div class="n">{{ row.name }} <span class="ver">v{{ row.version }}</span></div>
                    <div class="d">{{ row.description || '无描述' }}</div>
                  </div>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="权限" min-width="170">
              <template slot-scope="{ row }">
                <div v-if="row.permissions && row.permissions.length" class="perm-cell">
                  <el-tag v-for="p in row.permissions.slice(0, 2)" :key="p" size="mini" type="info" class="perm-tag">{{ p }}</el-tag>
                  <span v-if="row.permissions.length > 2" class="perm-more">+{{ row.permissions.length - 2 }}</span>
                </div>
                <span v-else class="muted">无特殊权限</span>
              </template>
            </el-table-column>
            <el-table-column label="范围" min-width="160">
              <template slot-scope="{ row }">
                <template v-if="!row.enabled || row.scope === 'disabled'">
                  <el-tag type="info" size="mini">已禁用</el-tag>
                </template>
                <template v-else-if="row.scope === 'envs'">
                  <el-tag type="warning" size="mini">定向环境 {{ row.envs.length }} 个</el-tag>
                  <div class="scope-envs">{{ envNames(row.envs) }}</div>
                </template>
                <template v-else>
                  <el-tag type="success" size="mini">全局启用</el-tag>
                </template>
              </template>
            </el-table-column>
            <el-table-column label="启用" width="80" align="center">
              <template slot-scope="{ row }">
                <el-switch :value="row.enabled" @change="v => toggle(row, v)" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="200" align="center" fixed="right">
              <template slot-scope="{ row }">
                <el-button size="mini" @click="openDetail(row)">详情</el-button>
                <el-button size="mini" @click="openScope(row)">定向</el-button>
                <el-button size="mini" type="danger" @click="remove(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-tab-pane>

      <el-tab-pane label="扩展商店" name="store">
        <div class="card store-hero">
          <div>
            <div class="sh-title">官方扩展商店</div>
            <div class="sh-desc">在 Chrome 应用商店或 Edge 插件商店搜索并下载扩展的 CRX / ZIP 包，再回到「本地扩展」上传即可。</div>
          </div>
          <div class="sh-actions">
            <el-button size="small" type="primary" plain @click="openUrl('https://chromewebstore.google.com/')">打开 Chrome 应用商店</el-button>
            <el-button size="small" @click="openUrl('https://microsoftedge.microsoft.com/addons/Microsoft-Edge-Extensions-Home')">打开 Edge 插件商店</el-button>
          </div>
        </div>

        <div class="store-grid">
          <div v-for="rec in recommendations" :key="rec.name" class="card store-card">
            <div class="sc-top">
              <span class="sc-ic" :style="{ background: rec.color }">{{ rec.icon }}</span>
              <div>
                <div class="sc-name">{{ rec.name }}</div>
                <div class="sc-cat">{{ rec.category }}</div>
              </div>
            </div>
            <div class="sc-desc">{{ rec.desc }}</div>
            <div class="sc-actions">
              <el-button size="mini" @click="openSearch('chrome', rec.name)">Chrome 商店</el-button>
              <el-button size="mini" @click="openSearch('edge', rec.name)">Edge 商店</el-button>
            </div>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog title="定向启用环境" :visible.sync="scopeVisible" width="520px">
      <div class="scope-tip">仅勾选的环境在启动时加载该扩展：</div>
      <el-checkbox-group v-model="scopeEnvIds">
        <el-checkbox v-for="env in envs" :key="env.id" :label="String(env.id)" class="scope-item">
          {{ env.name }} <span class="scope-group">{{ env.group }}</span>
        </el-checkbox>
      </el-checkbox-group>
      <div v-if="envs.length === 0" class="scope-empty">暂无环境，请先在环境工作台创建</div>
      <span slot="footer" class="dialog-footer">
        <el-button @click="scopeVisible = false">取消</el-button>
        <el-button type="primary" @click="saveScope">保存</el-button>
      </span>
    </el-dialog>

    <el-dialog title="扩展详情" :visible.sync="detailVisible" width="560px">
      <div v-if="detailRow" class="detail-box">
        <div class="dt-head">
          <span class="ext-badge big">{{ (detailRow.name || '?').slice(0, 1).toUpperCase() }}</span>
          <div>
            <div class="dt-name">{{ detailRow.name }} <span class="ver">v{{ detailRow.version }}</span></div>
            <div class="dt-desc">{{ detailRow.description || '无描述' }}</div>
          </div>
        </div>
        <div class="dt-grid">
          <div class="dt-item"><span class="k">扩展 ID</span><span class="v mono">{{ detailRow.id }}</span></div>
          <div class="dt-item"><span class="k">Manifest</span><span class="v">V{{ detailRow.manifestVersion || 3 }}</span></div>
          <div class="dt-item"><span class="k">大小</span><span class="v">{{ formatSize(detailRow.size) }}</span></div>
          <div class="dt-item"><span class="k">文件数</span><span class="v">{{ detailRow.fileCount || '-' }}</span></div>
          <div class="dt-item"><span class="k">启用状态</span><span class="v">{{ detailRow.enabled ? '启用' : '禁用' }}</span></div>
          <div class="dt-item"><span class="k">生效范围</span><span class="v">{{ scopeText(detailRow) }}</span></div>
          <div class="dt-item"><span class="k">安装时间</span><span class="v">{{ formatTime(detailRow.createdAt) }}</span></div>
        </div>
        <div class="dt-perms">
          <div class="k">声明权限</div>
          <div v-if="detailRow.permissions && detailRow.permissions.length" class="perm-list">
            <el-tag v-for="p in detailRow.permissions" :key="p" size="mini" type="info">{{ p }}</el-tag>
          </div>
          <div v-else class="muted">无特殊权限</div>
        </div>
      </div>
      <span slot="footer" class="dialog-footer">
        <el-button @click="detailVisible = false">关闭</el-button>
        <el-button v-if="detailRow" type="primary" plain @click="openScopeFromDetail">设置定向环境</el-button>
      </span>
    </el-dialog>
  </div>
</template>

<script>
import { chromeSend, chromeSendTimeout, getBrowserList } from '@/api/native'

function unwrap(ret) {
  if (ret && typeof ret === 'object' && ret.data !== undefined) return ret.data
  return ret
}

export default {
  name: 'ExtensionsPage',
  data() {
    return {
      activeTab: 'local',
      loading: false,
      uploading: false,
      list: [],
      envs: [],
      keyword: '',
      filter: 'all',
      scopeVisible: false,
      scopeExtId: '',
      scopeEnvIds: [],
      detailVisible: false,
      detailRow: null,
      recommendations: [
        { name: 'uBlock Origin', icon: 'U', color: '#b91c1c', category: '广告拦截', desc: '高效的通用内容过滤器，降低资源占用与跟踪脚本。' },
        { name: 'Cookie-Editor', icon: 'C', color: '#b45309', category: 'Cookie 管理', desc: '查看、编辑、导入导出当前环境 Cookie，便于账号维护。' },
        { name: 'Tampermonkey', icon: 'T', color: '#16a34a', category: '脚本管理', desc: '管理用户脚本，仅在你确认可信的脚本下使用。' },
        { name: 'MetaMask', icon: 'M', color: '#d97706', category: 'Web3 钱包', desc: '以太坊钱包与 dApp 交互扩展，配合独立环境使用。' },
        { name: 'Proxy SwitchyOmega', icon: 'P', color: '#2563eb', category: '代理切换', desc: '按规则切换代理配置（环境代理仍由 VB 统一注入）。' },
        { name: 'WebRTC Control', icon: 'W', color: '#7c3aed', category: '隐私保护', desc: '控制 WebRTC 行为，减少真实网络信息暴露。' }
      ]
    }
  },
  computed: {
    countGlobal() {
      return this.list.filter(x => x.enabled && x.scope === 'global').length
    },
    countEnvs() {
      return this.list.filter(x => x.enabled && x.scope === 'envs').length
    },
    countDisabled() {
      return this.list.filter(x => !x.enabled || x.scope === 'disabled').length
    },
    filtered() {
      const kw = (this.keyword || '').trim().toLowerCase()
      return this.list.filter(x => {
        if (this.filter === 'global' && !(x.enabled && x.scope === 'global')) return false
        if (this.filter === 'envs' && !(x.enabled && x.scope === 'envs')) return false
        if (this.filter === 'disabled' && !(!x.enabled || x.scope === 'disabled')) return false
        if (!kw) return true
        const text = [x.name, x.description, x.id, x.version, (x.permissions || []).join(' ')].join(' ').toLowerCase()
        return text.includes(kw)
      })
    }
  },
  mounted() {
    this.load()
    this.loadEnvs()
  },
  methods: {
    unwrap,
    async load() {
      this.loading = true
      try {
        const ret = await chromeSend('listExtensions')
        this.list = unwrap(ret) || []
      } catch (e) {
        this.list = []
      }
      this.loading = false
    },
    async loadEnvs() {
      try {
        this.envs = (await getBrowserList()) || []
      } catch (e) {
        this.envs = []
      }
    },
    envNames(ids) {
      const arr = (ids || []).map(id => {
        const e = (this.envs || []).find(x => String(x.id) === String(id))
        return e ? e.name : `#${id}`
      })
      return arr.slice(0, 3).join('、') + (arr.length > 3 ? ` 等${arr.length}个` : '')
    },
    scopeText(row) {
      if (!row.enabled || row.scope === 'disabled') return '已禁用'
      if (row.scope === 'envs') return `定向环境：${this.envNames(row.envs) || '未选择'}`
      return '全局启用（所有环境）'
    },
    formatSize(bytes) {
      const n = Number(bytes) || 0
      if (n < 1024) return `${n} B`
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
      return `${(n / 1024 / 1024).toFixed(2)} MB`
    },
    formatTime(ts) {
      if (!ts) return '-'
      const d = new Date(Number(ts))
      if (isNaN(d.getTime())) return '-'
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    },
    openDetail(row) {
      this.detailRow = row
      this.detailVisible = true
    },
    openScopeFromDetail() {
      if (!this.detailRow) return
      const row = this.detailRow
      this.detailVisible = false
      this.openScope(row)
    },
    pickFile() {
      this.$refs.file && this.$refs.file.click()
    },
    async onFile(ev) {
      const file = ev.target.files && ev.target.files[0]
      ev.target.value = ''
      if (!file) return
      if (file.size > 8 * 1024 * 1024) {
        this.$notify.error({ title: '文件过大', message: '扩展包需小于 8MB' })
        return
      }
      this.uploading = true
      try {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => {
            const s = String(reader.result || '')
            resolve(s.includes(',') ? s.split(',').pop() : s)
          }
          reader.onerror = () => reject(new Error('读取文件失败'))
          reader.readAsDataURL(file)
        })
        await chromeSendTimeout('installExtension', 30000, file.name, base64)
        this.$notify({ title: '安装成功', message: `已安装扩展 ${file.name}`, type: 'success', duration: 2500 })
        await this.load()
      } catch (e) {
        this.$notify.error({ title: '安装失败', message: String((e && e.message) || e), duration: 5000 })
      }
      this.uploading = false
    },
    async toggle(row, val) {
      try {
        await chromeSend('updateExtension', row.id, {
          enabled: !!val,
          scope: val ? (row.scope === 'envs' ? 'envs' : 'global') : 'disabled'
        })
        await this.load()
      } catch (e) {
        this.$notify.error({ title: '更新失败', message: String((e && e.message) || e) })
      }
    },
    async openScope(row) {
      this.scopeExtId = row.id
      this.scopeEnvIds = (row.envs || []).map(String)
      await this.loadEnvs()
      this.scopeVisible = true
    },
    async saveScope() {
      try {
        await chromeSend('updateExtension', this.scopeExtId, {
          scope: 'envs',
          envs: this.scopeEnvIds,
          enabled: true
        })
        this.scopeVisible = false
        await this.load()
        this.$notify({ title: '保存成功', message: '定向启用环境已更新', type: 'success', duration: 2000 })
      } catch (e) {
        this.$notify.error({ title: '保存失败', message: String((e && e.message) || e) })
      }
    },
    async remove(row) {
      try {
        await this.$confirm(`确定删除扩展「${row.name}」吗？`, '提示', { type: 'warning' })
      } catch (e) {
        return
      }
      await chromeSend('removeExtension', row.id)
      await this.load()
    },
    openUrl(url) {
      window.open(url, '_blank', 'noopener')
    },
    openSearch(store, name) {
      const q = encodeURIComponent(name)
      if (store === 'chrome') this.openUrl(`https://chromewebstore.google.com/search/${q}`)
      else this.openUrl(`https://microsoftedge.microsoft.com/addons/search/${q}`)
    }
  }
}
</script>

<style lang="scss" scoped>
.ext-page {
  max-width: 1180px;
}
.card {
  background: var(--vb-card);
  border: 1px solid var(--vb-border);
  border-radius: 10px;
}
.ext-filter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 10px;
}
.seg {
  display: inline-flex;
  background: rgba(148, 163, 184, 0.14);
  border-radius: 8px;
  padding: 3px;
  span {
    padding: 5px 11px;
    border-radius: 6px;
    font-size: 12px;
    color: var(--vb-text-2);
    cursor: pointer;
    white-space: nowrap;
    &.on {
      background: var(--vb-card);
      color: var(--vb-primary);
      font-weight: 500;
    }
  }
}
.empty {
  padding: 48px 20px;
  text-align: center;
  color: var(--vb-text-3);
  i {
    font-size: 42px;
    opacity: 0.45;
  }
  .empty-title {
    margin-top: 10px;
    font-size: 15px;
    color: var(--vb-text-2);
  }
  .empty-sub {
    font-size: 12px;
    margin: 8px 0 16px;
  }
}
.ext-table-card {
  padding: 4px 10px 8px;
  border: 0;
  background: transparent;
  ::v-deep .el-table {
    background: var(--vb-card);
  }
}
.ext-name {
  display: flex;
  align-items: center;
  gap: 10px;
}
.ext-badge {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--vb-primary-soft);
  color: var(--vb-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 14px;
  flex: none;
  &.big {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    font-size: 19px;
  }
}
.ext-main {
  min-width: 0;
}
.ext-name .n {
  font-size: 13px;
  color: var(--vb-text);
  font-weight: 500;
  .ver {
    font-size: 11px;
    color: var(--vb-text-3);
    font-weight: 400;
    margin-left: 4px;
  }
}
.ext-name .d {
  font-size: 11px;
  color: var(--vb-text-3);
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.perm-cell {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.perm-tag {
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.perm-more {
  font-size: 11px;
  color: var(--vb-text-3);
}
.scope-envs {
  font-size: 11px;
  color: var(--vb-text-3);
  margin-top: 3px;
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.muted {
  color: var(--vb-text-3);
  font-size: 12px;
}
.store-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.sh-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--vb-text);
}
.sh-desc {
  font-size: 12px;
  color: var(--vb-text-3);
  margin-top: 4px;
  line-height: 1.6;
}
.sh-actions {
  display: flex;
  gap: 8px;
}
.store-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
  gap: 10px;
}
.store-card {
  padding: 14px 15px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sc-top {
  display: flex;
  align-items: center;
  gap: 10px;
}
.sc-ic {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-weight: 700;
  font-size: 15px;
  flex: none;
}
.sc-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--vb-text);
}
.sc-cat {
  font-size: 11px;
  color: var(--vb-text-3);
  margin-top: 2px;
}
.sc-desc {
  font-size: 12px;
  color: var(--vb-text-2);
  line-height: 1.65;
  min-height: 38px;
}
.sc-actions {
  display: flex;
  gap: 6px;
  margin-top: auto;
}
.detail-box {
  color: var(--vb-text);
}
.dt-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}
.dt-name {
  font-size: 15px;
  font-weight: 600;
  .ver {
    font-size: 12px;
    color: var(--vb-text-3);
    font-weight: 400;
    margin-left: 5px;
  }
}
.dt-desc {
  font-size: 12px;
  color: var(--vb-text-3);
  margin-top: 3px;
}
.dt-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 14px;
  padding: 10px 12px;
  background: rgba(148, 163, 184, 0.08);
  border-radius: 8px;
  margin-bottom: 12px;
}
.dt-item {
  display: flex;
  gap: 8px;
  font-size: 12px;
  align-items: baseline;
  .k {
    width: 70px;
    color: var(--vb-text-3);
    flex: none;
  }
  .v {
    color: var(--vb-text-2);
    word-break: break-all;
  }
  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
}
.dt-perms .k {
  font-size: 12px;
  color: var(--vb-text-3);
  margin-bottom: 6px;
}
.perm-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.scope-tip {
  font-size: 12px;
  color: var(--vb-text-3);
  margin-bottom: 8px;
}
.scope-item {
  display: block;
  margin: 6px 0;
}
.scope-group {
  color: var(--vb-text-3);
  font-size: 12px;
  margin-left: 6px;
}
.scope-empty {
  color: var(--vb-text-3);
  font-size: 13px;
  padding: 12px 0;
}
</style>
