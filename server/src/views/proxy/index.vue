<template>
  <div class="proxy-page">
    <div class="page-hero">
      <div class="ph-left">
        <span class="ph-ic"><i class="el-icon-connection" /></span>
        <div>
          <div class="ph-title">代理管理</div>
          <div class="ph-sub">统一管理代理池，支持批量导入、连通性检测、绑定环境查看与可用代理导出</div>
        </div>
      </div>
      <div class="ph-right">
        <el-button type="primary" icon="el-icon-circle-plus" @click="openCreate">新增代理</el-button>
        <el-button icon="el-icon-upload2" @click="openImport">批量导入</el-button>
      </div>
    </div>

    <el-tabs v-model="activeTab" class="proxy-tabs">
      <el-tab-pane label="代理池管理" name="pool">
        <div class="proxy-toolbar card">
          <div class="pt-left">
            <div class="seg">
              <span :class="{ on: statusFilter === 'all' }" @click="statusFilter = 'all'">全部 ({{ list.length }})</span>
              <span :class="{ on: statusFilter === 'ok' }" @click="statusFilter = 'ok'">可用 ({{ stats.ok }})</span>
              <span :class="{ on: statusFilter === 'fail' }" @click="statusFilter = 'fail'">不可用 ({{ stats.fail }})</span>
              <span :class="{ on: statusFilter === 'none' }" @click="statusFilter = 'none'">未检测 ({{ stats.none }})</span>
            </div>
            <el-input
              v-model="keyword"
              clearable
              size="small"
              placeholder="搜索名称、地址、来源、备注…"
              style="width: 220px"
            />
          </div>
          <div class="pt-right">
            <el-button size="mini" :disabled="selectedRows.length === 0" :loading="batchTesting" @click="batchTest(selectedRows)">
              检测所选 ({{ selectedRows.length }})
            </el-button>
            <el-button size="mini" :loading="batchTesting" @click="testAll">全测速</el-button>
            <el-button size="mini" type="danger" plain :disabled="selectedRows.length === 0" @click="batchDelete">
              删除所选
            </el-button>
            <el-button size="mini" icon="el-icon-refresh" @click="load">刷新</el-button>
          </div>
        </div>

        <div class="card table-card">
          <el-table
            ref="proxyTable"
            v-loading="loading"
            :data="filtered"
            style="width: 100%"
            @selection-change="onSelectionChange"
          >
            <el-table-column type="selection" width="44" align="center" />
            <el-table-column type="index" label="#" width="46" align="center" />
            <el-table-column label="来源 / 名称" min-width="150">
              <template slot-scope="{ row }">
                <div class="p-name">{{ row.name || '未命名代理' }}</div>
                <div class="p-source">{{ row.source || '手动添加' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="协议" width="82" align="center">
              <template slot-scope="{ row }">
                <span class="proxy-proto" :class="String(row.protocol).toLowerCase()">{{ row.protocol }}</span>
              </template>
            </el-table-column>
            <el-table-column label="节点地址" min-width="170" show-overflow-tooltip>
              <template slot-scope="{ row }">
                <code class="p-addr">{{ row.host }}:{{ row.port }}</code>
              </template>
            </el-table-column>
            <el-table-column label="绑定环境" width="100" align="center">
              <template slot-scope="{ row }">
                <el-tooltip v-if="boundNames(row).length" effect="dark" :content="boundNames(row).join('、')" placement="top">
                  <el-tag type="warning" size="mini">{{ boundNames(row).length }} 个</el-tag>
                </el-tooltip>
                <span v-else class="muted">-</span>
              </template>
            </el-table-column>
            <el-table-column label="状态 / 延迟" width="120" align="center">
              <template slot-scope="{ row }">
                <el-tag :type="statusType(row.status)" size="mini">{{ statusText(row.status) }}</el-tag>
                <div v-if="row.latency" class="p-latency">{{ row.latency }} ms</div>
              </template>
            </el-table-column>
            <el-table-column label="到期时间" width="118" align="center">
              <template slot-scope="{ row }">
                <span v-if="row.expiresAt" :class="expiryClass(row.expiresAt)">{{ formatExpiry(row.expiresAt) }}</span>
                <span v-else class="muted">永久</span>
              </template>
            </el-table-column>
            <el-table-column label="备注" min-width="120" show-overflow-tooltip>
              <template slot-scope="{ row }">
                <span>{{ row.remark || '-' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="200" align="center" fixed="right">
              <template slot-scope="{ row }">
                <el-button size="mini" :loading="row._checking" @click="check(row)">检测</el-button>
                <el-button size="mini" type="primary" @click="openEdit(row)">编辑</el-button>
                <el-button size="mini" type="danger" @click="remove(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>

        <div class="vb-page-footer">
          <span>共 {{ filtered.length }} 个代理（全部 {{ list.length }} 个，可用 {{ stats.ok }} 个）</span>
          <span class="proxy-hint">支持 host:port / host:port:账号:密码 / protocol://账号:密码@host:port</span>
        </div>
      </el-tab-pane>

      <el-tab-pane label="代理资源" name="resources">
        <div class="res-stats">
          <div class="res-stat">
            <div class="rs-label">可用代理</div>
            <div class="rs-val green">{{ stats.ok }}<span>/ {{ list.length }}</span></div>
          </div>
          <div class="res-stat">
            <div class="rs-label">不可用 / 未检测</div>
            <div class="rs-val">{{ stats.fail }}<span>/ {{ stats.none }}</span></div>
          </div>
          <div class="res-stat">
            <div class="rs-label">平均延迟</div>
            <div class="rs-val">{{ avgLatency }}<span>ms</span></div>
          </div>
          <div class="res-stat">
            <div class="rs-label">已绑定环境</div>
            <div class="rs-val">{{ boundTotal }}<span>个环境</span></div>
          </div>
        </div>

        <div class="res-grid">
          <div class="card res-card">
            <div class="rc-title">协议分布</div>
            <div v-for="p in protocolRows" :key="p.key" class="proto-row">
              <span class="proxy-proto" :class="p.key.toLowerCase()">{{ p.key }}</span>
              <div class="proto-bar"><i :style="{ width: p.pct + '%' }" /></div>
              <span class="proto-count">{{ p.count }}</span>
            </div>
            <div v-if="!list.length" class="muted res-empty">暂无代理数据</div>
          </div>

          <div class="card res-card">
            <div class="rc-title">批量资源操作</div>
            <div class="res-actions">
              <el-button size="mini" type="primary" plain :disabled="stats.ok === 0" @click="copyUsable">
                复制全部可用代理
              </el-button>
              <el-button size="mini" :disabled="list.length === 0" @click="copyAll">复制全部代理</el-button>
              <el-button size="mini" :disabled="list.length === 0" @click="resetStatus">重置检测状态</el-button>
              <el-button size="mini" type="danger" plain :disabled="stats.fail === 0" @click="clearFailed">
                清理不可用代理 ({{ stats.fail }})
              </el-button>
            </div>
            <div class="rc-desc">
              复制的代理按行输出，格式 <code>protocol://账号:密码@host:port</code>，可直接粘贴到其他工具或批量导入框。
            </div>
          </div>

          <div class="card res-card">
            <div class="res-card-head">
              <div class="rc-title">代理提取 API</div>
              <el-button size="mini" type="primary" plain @click="openResourceDialog">新增 API 资源</el-button>
            </div>
            <div v-if="resources.length === 0" class="muted res-empty">
              还没有代理提取资源。添加供应商的提取链接，即可一键把提取到的代理加入代理池。
            </div>
            <div v-for="r in resources" :key="r.id" class="api-res-row">
              <div class="ar-main">
                <div class="ar-name">
                  {{ r.name }}
                  <span class="proxy-proto" :class="String(r.protocol || 'HTTP').toLowerCase()">{{ r.protocol }}</span>
                  <span v-if="(Number(r.autoIntervalMin) || 0) > 0" class="ar-auto">{{ intervalLabel(r.autoIntervalMin) }}</span>
                </div>
                <div class="ar-url">{{ r.url }}</div>
                <div v-if="r.lastExtract" class="ar-last">上次提取：{{ fmtDateTime(r.lastExtract) }}</div>
                <div v-if="r.lastError" class="ar-error">最近自动提取失败：{{ r.lastError }}</div>
              </div>
              <div class="ar-actions">
                <el-button size="mini" type="primary" :loading="extractingId === r.id" @click="extractResource(r)">
                  立即提取
                </el-button>
                <el-button size="mini" @click="openEditResource(r)">编辑</el-button>
                <el-button size="mini" type="danger" @click="removeResource(r)">删除</el-button>
              </div>
            </div>
          </div>

          <div class="card res-card">
            <div class="rc-title">导入格式说明</div>
            <ul class="res-doc">
              <li><code>host:port</code> — 默认 HTTP 代理</li>
              <li><code>host:port:账号:密码</code> — HTTP + 认证</li>
              <li><code>protocol://host:port</code> — 支持 HTTP / HTTPS / SOCKS5</li>
              <li><code>protocol://账号:密码@host:port</code> — 携带认证的完整 URL</li>
              <li>到期时间可在编辑代理中设置，过期后会标记为已过期</li>
            </ul>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog
      :title="editingResourceId ? '编辑代理提取 API' : '新增代理提取 API'"
      :visible.sync="resourceDialogVisible"
      width="520px"
    >
      <el-form :model="resourceForm" label-width="88px" size="small">
        <el-form-item label="名称" required>
          <el-input v-model="resourceForm.name" placeholder="例如：供应商A-美国住宅" />
        </el-form-item>
        <el-form-item label="提取链接" required>
          <el-input v-model="resourceForm.url" type="textarea" :rows="3" placeholder="https://api.example.com/get?num=10&format=text" />
        </el-form-item>
        <el-form-item label="协议">
          <el-radio-group v-model="resourceForm.protocol">
            <el-radio-button label="HTTP" />
            <el-radio-button label="HTTPS" />
            <el-radio-button label="SOCKS5" />
          </el-radio-group>
        </el-form-item>
        <el-form-item label="自动提取">
          <el-select v-model="resourceForm.autoIntervalMin" size="small" style="width: 180px">
            <el-option label="关闭（仅手动提取）" :value="0" />
            <el-option label="每 30 分钟" :value="30" />
            <el-option label="每 1 小时" :value="60" />
            <el-option label="每 3 小时" :value="180" />
            <el-option label="每 6 小时" :value="360" />
            <el-option label="每 12 小时" :value="720" />
            <el-option label="每 24 小时" :value="1440" />
          </el-select>
        </el-form-item>
        <el-form-item label="提取后">
          <el-checkbox v-model="resourceForm.autoCheck">自动检测新增代理的可用性</el-checkbox>
        </el-form-item>
        <div class="sync-tip">提取到的代理会加入代理池，来源标记为该资源名称；单次最多解析 500 条。</div>
      </el-form>
      <span slot="footer" class="dialog-footer">
        <el-button @click="resourceDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveResource">保存</el-button>
      </span>
    </el-dialog>

    <el-dialog
      :title="editingId ? '编辑代理' : '新增代理'"
      :visible.sync="dialogVisible"
      width="540px"
      :close-on-click-modal="false"
    >
      <el-form ref="proxyForm" :model="form" label-width="88px" size="small">
        <el-form-item label="名称" prop="name">
          <el-input v-model="form.name" placeholder="例如：美国-住宅-01" />
        </el-form-item>
        <el-form-item label="来源">
          <el-input v-model="form.source" placeholder="例如：手动添加 / 供应商名称" />
        </el-form-item>
        <el-form-item label="协议">
          <el-radio-group v-model="form.protocol">
            <el-radio-button label="HTTP" />
            <el-radio-button label="HTTPS" />
            <el-radio-button label="SOCKS5" />
          </el-radio-group>
        </el-form-item>
        <el-form-item label="主机" required>
          <el-input v-model="form.host" placeholder="例如：gate.example.com 或 1.2.3.4" />
        </el-form-item>
        <el-form-item label="端口" required>
          <el-input v-model="form.port" placeholder="例如：8080" />
        </el-form-item>
        <el-form-item label="账号">
          <el-input v-model="form.user" placeholder="可选" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input v-model="form.pass" type="password" show-password placeholder="可选" />
        </el-form-item>
        <el-form-item label="到期时间">
          <el-date-picker
            v-model="form.expiresAt"
            type="date"
            value-format="timestamp"
            placeholder="留空表示永久"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" placeholder="可选" />
        </el-form-item>
      </el-form>
      <span slot="footer" class="dialog-footer">
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveForm">保存</el-button>
      </span>
    </el-dialog>

    <el-dialog title="批量导入代理" :visible.sync="importVisible" width="620px">
      <p class="import-tip">
        每行一个代理，支持 <code>host:port</code>、<code>host:port:账号:密码</code>、
        <code>protocol://host:port</code>、<code>protocol://账号:密码@host:port</code>。
        导入的代理来源会标记为「批量导入」。
      </p>
      <el-input
        v-model="importText"
        type="textarea"
        :rows="8"
        placeholder="HTTP://user:pass@1.2.3.4:8080&#10;5.6.7.8:1080:user2:pass2&#10;socks5://9.9.9.9:1080"
      />
      <span slot="footer" class="dialog-footer">
        <el-button @click="importVisible = false">取消</el-button>
        <el-button type="primary" @click="doImport">导入</el-button>
      </span>
    </el-dialog>
  </div>
</template>

<script>
import { getGlobalData, setGlobalData, chromeSendTimeout, getBrowserList } from '@/api/native'

function newId() {
  return 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

export default {
  name: 'ProxyManagement',
  data() {
    return {
      loading: false,
      keyword: '',
      activeTab: 'pool',
      statusFilter: 'all',
      list: [],
      envList: [],
      selectedRows: [],
      batchTesting: false,
      dialogVisible: false,
      resourceDialogVisible: false,
      editingResourceId: null,
      resourceForm: { name: '', url: '', protocol: 'HTTP', autoCheck: false, autoIntervalMin: 0 },
      resources: [],
      extractingId: '',
      importVisible: false,
      importText: '',
      editingId: null,
      form: {
        name: '',
        source: '手动添加',
        protocol: 'HTTP',
        host: '',
        port: '',
        user: '',
        pass: '',
        expiresAt: null,
        remark: ''
      }
    }
  },
  computed: {
    filtered() {
      const kw = (this.keyword || '').trim().toLowerCase()
      return this.list.filter(p => {
        const st = p.status === 'ok' || p.status === 'fail' ? p.status : 'none'
        if (this.statusFilter !== 'all' && st !== this.statusFilter) return false
        if (!kw) return true
        const text = [p.name, p.source, p.protocol, p.host, p.port, p.user, p.remark, this.statusText(p.status)]
          .filter(v => v !== undefined && v !== null)
          .join(' ')
          .toLowerCase()
        return text.includes(kw)
      })
    },
    stats() {
      let ok = 0
      let fail = 0
      let none = 0
      for (const p of this.list) {
        if (p.status === 'ok') ok++
        else if (p.status === 'fail') fail++
        else none++
      }
      return { ok, fail, none }
    },
    avgLatency() {
      const arr = this.list.filter(p => p.status === 'ok' && Number(p.latency) > 0).map(p => Number(p.latency))
      if (!arr.length) return '-'
      return Math.round(arr.reduce((a, b) => a + b, 0) / arr.length)
    },
    boundTotal() {
      return this.list.reduce((sum, p) => sum + this.boundNames(p).length, 0)
    },
    protocolRows() {
      const keys = ['HTTP', 'HTTPS', 'SOCKS5']
      const total = this.list.length || 1
      return keys.map(key => {
        const count = this.list.filter(p => String(p.protocol || 'HTTP').toUpperCase() === key).length
        return { key, count, pct: Math.round((count / total) * 100) }
      })
    }
  },
  mounted() {
    this.load()
    this._reloadTimer = setInterval(() => {
      if (
        !this.dialogVisible &&
        !this.resourceDialogVisible &&
        !this.importVisible &&
        !this.batchTesting &&
        !this.extractingId
      ) {
        this.load(true)
      }
    }, 20000)
  },
  beforeDestroy() {
    if (this._reloadTimer) {
      clearInterval(this._reloadTimer)
      this._reloadTimer = null
    }
  },
  methods: {
    onSelectionChange(rows) {
      this.selectedRows = rows || []
    },
    statusText(status) {
      if (status === 'ok') return '可用'
      if (status === 'fail') return '不可用'
      return '未检测'
    },
    statusType(status) {
      if (status === 'ok') return 'success'
      if (status === 'fail') return 'danger'
      return 'info'
    },
    normalize(p) {
      return {
        ...p,
        name: p.name || '',
        source: p.source || '手动添加',
        protocol: String(p.protocol || 'HTTP').toUpperCase(),
        host: p.host || '',
        port: String(p.port || ''),
        user: p.user || '',
        pass: p.pass || '',
        remark: p.remark || '',
        status: p.status || '',
        latency: Number(p.latency) || 0,
        expiresAt: p.expiresAt || null
      }
    },
    async load(silent) {
      if (!silent) this.loading = true
      try {
        const gd = await getGlobalData()
        let arr = gd.proxies
        if (typeof arr === 'string') {
          try {
            arr = JSON.parse(arr)
          } catch (e) {
            arr = []
          }
        }
        this.list = (Array.isArray(arr) ? arr : []).map(p => this.normalize(p))
        let res = gd.proxyResources
        if (typeof res === 'string') {
          try {
            res = JSON.parse(res)
          } catch (e) {
            res = []
          }
        }
        this.resources = Array.isArray(res) ? res.map(r => ({ ...r, autoIntervalMin: Number(r.autoIntervalMin) || 0 })) : []
      } catch (e) {
        this.list = []
      }
      try {
        this.envList = (await getBrowserList()) || []
      } catch (e) {
        this.envList = []
      }
      if (!silent) this.loading = false
    },
    boundNames(row) {
      const h = String(row.host || '').toLowerCase()
      const p = String(row.port || '')
      if (!h || !p) return []
      return (this.envList || [])
        .filter(e => {
          const ep = e.proxy
          if (!ep || Number(ep.mode) !== 2) return false
          return String(ep.host || '').toLowerCase() === h && String(ep.port || '') === p
        })
        .map(e => e.name || `ID ${e.id}`)
    },
    async persist() {
      const clean = this.list.map(({ _checking, ...p }) => ({
        id: p.id,
        name: p.name || '',
        source: p.source || '手动添加',
        protocol: p.protocol || 'HTTP',
        host: p.host || '',
        port: String(p.port || ''),
        user: p.user || '',
        pass: p.pass || '',
        remark: p.remark || '',
        status: p.status || '',
        latency: Number(p.latency) || 0,
        expiresAt: p.expiresAt || null,
        lastTest: p.lastTest || 0
      }))
      await setGlobalData('proxies', clean)
    },
    resetForm() {
      this.form = {
        name: '',
        source: '手动添加',
        protocol: 'HTTP',
        host: '',
        port: '',
        user: '',
        pass: '',
        expiresAt: null,
        remark: ''
      }
    },
    openCreate() {
      this.editingId = null
      this.resetForm()
      this.dialogVisible = true
    },
    openEdit(row) {
      this.editingId = row.id
      this.form = {
        name: row.name || '',
        source: row.source || '手动添加',
        protocol: row.protocol || 'HTTP',
        host: row.host || '',
        port: String(row.port || ''),
        user: row.user || '',
        pass: row.pass || '',
        expiresAt: row.expiresAt || null,
        remark: row.remark || ''
      }
      this.dialogVisible = true
    },
    async saveForm() {
      if (!this.form.host || !this.form.port) {
        this.$notify({ title: '提示', message: '请填写主机和端口', type: 'warning', duration: 2000 })
        return
      }
      const port = String(this.form.port).trim()
      if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
        this.$notify({ title: '提示', message: '端口格式不正确', type: 'warning', duration: 2000 })
        return
      }
      const base = {
        ...this.form,
        port,
        source: this.form.source || '手动添加',
        protocol: (this.form.protocol || 'HTTP').toUpperCase(),
        status: '',
        latency: 0,
        expiresAt: this.form.expiresAt || null
      }
      if (this.editingId) {
        const idx = this.list.findIndex(p => p.id === this.editingId)
        if (idx >= 0) this.$set(this.list, idx, { ...this.list[idx], ...base })
      } else {
        this.list.unshift({ id: newId(), ...base })
      }
      await this.persist()
      this.dialogVisible = false
      this.$notify({ title: '保存成功', message: '代理已保存', type: 'success', duration: 2000 })
    },
    async remove(row) {
      try {
        await this.$confirm(`确定删除代理「${row.name || row.host}」吗？`, '提示', { type: 'warning' })
      } catch (e) {
        return
      }
      this.list = this.list.filter(p => p.id !== row.id)
      await this.persist()
    },
    async batchDelete() {
      if (!this.selectedRows.length) return
      try {
        await this.$confirm(`确定删除选中的 ${this.selectedRows.length} 个代理吗？`, '批量删除', { type: 'warning' })
      } catch (e) {
        return
      }
      const ids = new Set(this.selectedRows.map(r => r.id))
      this.list = this.list.filter(p => !ids.has(p.id))
      this.selectedRows = []
      await this.persist()
      this.$notify({ title: '已删除', message: '选中代理已删除', type: 'success', duration: 1800 })
    },
    buildUrl(row) {
      const proto = String(row.protocol || 'HTTP').toLowerCase()
      let auth = ''
      if (row.user) auth = encodeURIComponent(row.user) + (row.pass ? ':' + encodeURIComponent(row.pass) : '') + '@'
      return `${proto}://${auth}${row.host}:${row.port}`
    },
    async check(row, silent) {
      this.$set(row, '_checking', true)
      const started = Date.now()
      let ok = false
      try {
        const ret = await chromeSendTimeout('checkProxy', 10000, this.buildUrl(row))
        const val = ret && ret.data !== undefined ? ret.data : ret
        ok = !!(val && (val.ok === true || val === true))
      } catch (e) {
        ok = false
      }
      this.$set(row, 'status', ok ? 'ok' : 'fail')
      this.$set(row, 'latency', ok ? Date.now() - started : 0)
      this.$set(row, 'lastTest', Date.now())
      this.$set(row, '_checking', false)
      if (!silent) {
        await this.persist()
        this.$notify({
          title: '检测结果',
          message: ok ? `代理可连接（${row.latency} ms）` : '代理连接失败',
          type: ok ? 'success' : 'error',
          duration: 2500
        })
      }
      return ok
    },
    async batchTest(rows) {
      const targets = (rows && rows.length ? rows : this.filtered).slice()
      if (!targets.length) return
      if (this.batchTesting) return
      this.batchTesting = true
      let okCount = 0
      for (const row of targets) {
        const ok = await this.check(row, true)
        if (ok) okCount++
      }
      await this.persist()
      this.batchTesting = false
      this.$notify({
        title: '批量检测完成',
        message: `可用 ${okCount} / ${targets.length}`,
        type: okCount === targets.length ? 'success' : 'warning',
        duration: 2500
      })
    },
    testAll() {
      return this.batchTest(this.filtered)
    },
    resetStatus() {
      this.list.forEach(p => {
        p.status = ''
        p.latency = 0
      })
      this.persist()
      this.$message.success('检测状态已重置')
    },
    async clearFailed() {
      const before = this.list.length
      this.list = this.list.filter(p => p.status !== 'fail')
      await this.persist()
      this.$message.success(`已清理 ${before - this.list.length} 个不可用代理`)
    },
    async copyText(text) {
      try {
        await navigator.clipboard.writeText(text)
        this.$message.success('已复制到剪贴板')
      } catch (e) {
        this.$message.warning('复制失败，请手动复制')
      }
    },
    copyUsable() {
      const lines = this.list.filter(p => p.status === 'ok').map(p => this.buildUrl(p))
      return this.copyText(lines.join('\n'))
    },
    copyAll() {
      return this.copyText(this.list.map(p => this.buildUrl(p)).join('\n'))
    },
    expiryClass(ts) {
      if (!ts) return ''
      return ts < Date.now() ? 'expired' : ''
    },
    formatExpiry(ts) {
      if (!ts) return '永久'
      const d = new Date(Number(ts))
      if (isNaN(d.getTime())) return '-'
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      const prefix = Number(ts) < Date.now() ? '已过期 ' : ''
      return prefix + `${y}-${m}-${day}`
    },
    openImport() {
      this.importText = ''
      this.importVisible = true
    },
    fmtDateTime(ts) {
      if (!ts) return ''
      const d = new Date(Number(ts))
      if (isNaN(d.getTime())) return ''
      const pad = n => String(n).padStart(2, '0')
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    },
    intervalLabel(min) {
      const n = Number(min) || 0
      if (n < 60) return `自动：每 ${n} 分钟`
      const h = n / 60
      return `自动：每 ${Number.isInteger(h) ? h : h.toFixed(1)} 小时`
    },
    async persistResources() {
      const clean = this.resources.map(r => ({
        id: r.id,
        name: r.name || '',
        url: r.url || '',
        protocol: String(r.protocol || 'HTTP').toUpperCase(),
        autoCheck: !!r.autoCheck,
        autoIntervalMin: Number(r.autoIntervalMin) || 0,
        lastExtract: r.lastExtract || 0,
        lastAttempt: r.lastAttempt || 0,
        lastError: r.lastError || ''
      }))
      await setGlobalData('proxyResources', clean)
    },
    openResourceDialog() {
      this.editingResourceId = null
      this.resourceForm = { name: '', url: '', protocol: 'HTTP', autoCheck: false, autoIntervalMin: 0 }
      this.resourceDialogVisible = true
    },
    openEditResource(r) {
      this.editingResourceId = r.id
      this.resourceForm = {
        name: r.name || '',
        url: r.url || '',
        protocol: r.protocol || 'HTTP',
        autoCheck: !!r.autoCheck,
        autoIntervalMin: Number(r.autoIntervalMin) || 0
      }
      this.resourceDialogVisible = true
    },
    async saveResource() {
      const name = String(this.resourceForm.name || '').trim()
      const url = String(this.resourceForm.url || '').trim()
      if (!name || !url) {
        this.$message.warning('请填写名称和提取链接')
        return
      }
      if (!/^https?:\/\//i.test(url)) {
        this.$message.warning('提取链接必须以 http:// 或 https:// 开头')
        return
      }
      const item = {
        name,
        url,
        protocol: (this.resourceForm.protocol || 'HTTP').toUpperCase(),
        autoCheck: !!this.resourceForm.autoCheck,
        autoIntervalMin: Number(this.resourceForm.autoIntervalMin) || 0
      }
      if (this.editingResourceId) {
        const idx = this.resources.findIndex(r => r.id === this.editingResourceId)
        if (idx >= 0) this.resources.splice(idx, 1, { ...this.resources[idx], ...item })
      } else {
        this.resources.unshift({ id: 'res_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), lastExtract: 0, ...item })
      }
      await this.persistResources()
      this.resourceDialogVisible = false
      this.$notify({ title: '已保存', message: '代理提取资源已保存', type: 'success', duration: 1800 })
    },
    async removeResource(r) {
      try {
        await this.$confirm(`确定删除提取资源「${r.name}」吗？`, '提示', { type: 'warning' })
      } catch (e) {
        return
      }
      this.resources = this.resources.filter(x => x.id !== r.id)
      await this.persistResources()
    },
    async extractResource(r) {
      if (this.extractingId) return
      this.extractingId = r.id
      try {
        const ret = await chromeSendTimeout('fetchProxyApi', 15000, r.url)
        const text = String((ret && ret.data !== undefined ? ret.data : ret) || '')
        const trimmed = text.trim()
        const baseIndex = this.list.length
        const candidates = []
        const pushLine = (line, idx) => {
          const p = this.parseLine(line, baseIndex + candidates.length + idx)
          if (!p) return null
          p.source = r.name || 'API 提取'
          if (r.protocol) p.protocol = String(r.protocol).toUpperCase()
          return p
        }
        // JSON responses: arrays of strings or objects (ip/host, port, protocol/type, user/pass, expire)
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
          try {
            const obj = JSON.parse(trimmed)
            const pickArr = o => {
              if (Array.isArray(o)) return o
              if (!o || typeof o !== 'object') return null
              for (const k of ['data', 'list', 'proxies', 'result', 'items', 'proxy_list']) {
                if (Array.isArray(o[k])) return o[k]
                if (o[k] && typeof o[k] === 'object') {
                  const inner = pickArr(o[k])
                  if (inner) return inner
                }
              }
              return null
            }
            const arr = pickArr(obj)
            if (arr) {
              arr.slice(0, 2000).forEach((it, i) => {
                if (typeof it === 'string') {
                  const p = pushLine(it, i)
                  if (p) candidates.push(p)
                  return
                }
                if (!it || typeof it !== 'object') return
                let host = it.ip || it.host || it.address || it.server || it.hostname || ''
                let port = it.port || it.port_number || ''
                if (typeof host === 'string' && host.includes(':') && !port) {
                  const sp = host.split(':')
                  host = sp[0]
                  port = sp[1]
                }
                if (!host || !port) return
                const protoRaw = String(it.protocol || it.type || it.scheme || r.protocol || 'HTTP').toUpperCase()
                const proto = protoRaw.startsWith('SOCKS') ? 'SOCKS5' : protoRaw === 'HTTPS' ? 'HTTPS' : 'HTTP'
                const user = it.username || it.user || it.account || it.auth_user || ''
                const pass = it.password || it.pass || it.pwd || ''
                const auth = user ? encodeURIComponent(user) + (pass ? ':' + encodeURIComponent(pass) : '') + '@' : ''
                const p = pushLine(`${proto.toLowerCase()}://${auth}${host}:${port}`, i)
                if (!p) return
                p.protocol = proto
                const expRaw = it.expire_time || it.expires_at || it.expire_at || it.expired_at || it.expire || null
                if (expRaw) {
                  let ts = Number(expRaw)
                  if (!isNaN(ts)) {
                    if (ts < 1e12) ts *= 1000
                  } else {
                    const d = Date.parse(String(expRaw))
                    ts = isNaN(d) ? 0 : d
                  }
                  if (ts > 0) p.expiresAt = ts
                }
                candidates.push(p)
              })
            }
          } catch (e) {
            // fall through to line parsing
          }
        }
        if (!candidates.length) {
          const rawLines = trimmed.split(/[\r\n;]+/).map(s => s.trim()).filter(Boolean)
          if (rawLines.length > 1000) rawLines.length = 1000
          rawLines.forEach((line, i) => {
            const p = pushLine(line, i)
            if (p) candidates.push(p)
          })
        }
        if (!candidates.length) {
          this.$notify({ title: '提取结果为空', message: '接口返回内容中没有可解析的代理，请检查返回格式', type: 'warning', duration: 3000 })
        } else {
          const existingKeys = new Set(
            this.list.map(p => `${String(p.protocol || 'HTTP').toUpperCase()}|${String(p.host || '').toLowerCase()}|${p.port}|${p.user || ''}`)
          )
          const added = []
          let skipped = 0
          for (const p of candidates) {
            const key = `${String(p.protocol || 'HTTP').toUpperCase()}|${String(p.host || '').toLowerCase()}|${p.port}|${p.user || ''}`
            if (existingKeys.has(key) || added.length >= 500) {
              skipped++
              continue
            }
            existingKeys.add(key)
            added.push(p)
          }
          if (!added.length) {
            this.$notify({ title: '没有新增代理', message: `解析到 ${candidates.length} 条，已全部在代理池中`, type: 'info', duration: 2500 })
          } else {
            this.list = added.concat(this.list)
            await this.persist()
            let okCount = -1
            if (r.autoCheck) {
              this.batchTesting = true
              okCount = 0
              for (const row of added) {
                const ok = await this.check(row, true)
                if (ok) okCount++
              }
              await this.persist()
              this.batchTesting = false
            }
            this.$set(r, 'lastExtract', Date.now())
            await this.persistResources()
            const extra = []
            if (skipped) extra.push(`去重跳过 ${skipped}`)
            if (okCount >= 0) extra.push(`可用 ${okCount}/${added.length}`)
            this.$notify({
              title: '提取成功',
              message: `已从「${r.name}」导入 ${added.length} 个代理${extra.length ? '（' + extra.join('，') + '）' : ''}`,
              type: 'success',
              duration: 2800
            })
          }
        }
      } catch (e) {
        this.$notify.error({ title: '提取失败', message: String((e && e.message) || e), duration: 4000 })
      }
      this.extractingId = ''
    },
    parseLine(line, index) {
      let text = line.trim()
      if (!text) return null
      let protocol = 'HTTP'
      let user = ''
      let pass = ''
      const pm = text.match(/^(https?|socks5):\/\//i)
      if (pm) {
        protocol = pm[1].toUpperCase()
        text = text.slice(pm[0].length)
      }
      let host = ''
      let port = ''
      if (text.includes('@')) {
        const at = text.lastIndexOf('@')
        const auth = text.slice(0, at)
        const server = text.slice(at + 1)
        const parts = server.split(':')
        host = parts[0]
        port = parts[1] || ''
        const au = auth.split(':')
        user = au[0] || ''
        pass = au.slice(1).join(':') || ''
      } else {
        const parts = text.split(':')
        host = parts[0]
        port = parts[1] || ''
        if (parts.length >= 4) {
          user = parts[2]
          pass = parts.slice(3).join(':')
        }
      }
      if (!host || !/^\d{1,5}$/.test(port)) return null
      return this.normalize({
        id: newId(),
        name: `代理 ${this.list.length + index + 1}`,
        source: '批量导入',
        protocol,
        host,
        port,
        user,
        pass,
        remark: '',
        status: ''
      })
    },
    async doImport() {
      const lines = String(this.importText || '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean)
      const added = []
      lines.forEach(line => {
        const p = this.parseLine(line, added.length)
        if (p) added.push(p)
      })
      if (!added.length) {
        this.$notify({ title: '提示', message: '没有解析到有效代理', type: 'warning', duration: 2000 })
        return
      }
      this.list = added.concat(this.list)
      await this.persist()
      this.importVisible = false
      this.$notify({ title: '导入成功', message: `已导入 ${added.length} 个代理`, type: 'success', duration: 2500 })
    }
  }
}
</script>

<style lang="scss" scoped>
.proxy-page {
  max-width: 1180px;
}
.card {
  background: var(--vb-card);
  border: 1px solid var(--vb-border);
  border-radius: 10px;
}
.proxy-tabs ::v-deep .el-tabs__header {
  margin-bottom: 10px;
}
.proxy-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 10px;
}
.pt-left,
.pt-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.seg {
  display: inline-flex;
  background: rgba(148, 163, 184, 0.14);
  border-radius: 8px;
  padding: 3px;
  span {
    padding: 5px 10px;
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
.table-card {
  padding: 4px 10px 8px;
  border: 0;
  background: transparent;
  ::v-deep .el-table {
    background: var(--vb-card);
  }
}
.p-name {
  font-size: 13px;
  color: var(--vb-text);
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.p-source {
  font-size: 11px;
  color: var(--vb-text-3);
  margin-top: 2px;
}
.p-addr {
  font-size: 12px;
  color: var(--vb-text-2);
  background: rgba(148, 163, 184, 0.12);
  padding: 2px 6px;
  border-radius: 4px;
}
.p-latency {
  font-size: 11px;
  color: var(--vb-text-3);
  margin-top: 2px;
}
.muted {
  color: var(--vb-text-3);
}
.proxy-proto {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 4px;
  background: var(--vb-primary-soft);
  color: var(--vb-primary);
  font-size: 11px;
  font-weight: 600;
  &.socks5 {
    background: rgba(13, 148, 136, 0.14);
    color: #0d9488;
  }
  &.https {
    background: rgba(217, 119, 6, 0.14);
    color: #b45309;
  }
}
.expired {
  color: #ef4444;
}
.proxy-hint {
  color: var(--vb-text-3);
}
.res-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 10px;
}
.res-stat {
  background: var(--vb-card);
  border: 1px solid var(--vb-border);
  border-radius: 10px;
  padding: 12px 14px;
}
.rs-label {
  font-size: 12px;
  color: var(--vb-text-3);
}
.rs-val {
  margin-top: 6px;
  font-size: 24px;
  font-weight: 700;
  color: var(--vb-text);
  &.green {
    color: #16a34a;
  }
  span {
    font-size: 12px;
    font-weight: 400;
    color: var(--vb-text-3);
    margin-left: 5px;
  }
}
.res-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 10px;
}
.res-card {
  padding: 14px 16px;
}
.rc-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--vb-text);
  margin-bottom: 10px;
}
.proto-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.proto-bar {
  flex: 1;
  height: 7px;
  background: rgba(148, 163, 184, 0.16);
  border-radius: 4px;
  overflow: hidden;
  i {
    display: block;
    height: 100%;
    background: var(--vb-primary);
    border-radius: 4px;
  }
}
.proto-count {
  width: 28px;
  text-align: right;
  font-size: 12px;
  color: var(--vb-text-2);
}
.res-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}
.rc-desc {
  font-size: 11px;
  color: var(--vb-text-3);
  line-height: 1.7;
  code {
    background: rgba(148, 163, 184, 0.14);
    padding: 1px 4px;
    border-radius: 3px;
  }
}
.res-doc {
  margin: 0;
  padding-left: 16px;
  font-size: 12px;
  color: var(--vb-text-2);
  line-height: 2;
  code {
    background: rgba(148, 163, 184, 0.14);
    padding: 1px 5px;
    border-radius: 3px;
  }
}
.res-empty {
  font-size: 12px;
  padding: 10px 0;
}
.import-tip {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--vb-text-3);
  line-height: 1.7;
  code {
    background: rgba(148, 163, 184, 0.14);
    padding: 1px 4px;
    border-radius: 3px;
  }
}
</style>
