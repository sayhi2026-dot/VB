<template>
  <div class="proxy-page">
    <div class="filter-container">
      <div class="proxy-left">
        <el-button type="primary" icon="el-icon-circle-plus" @click="openCreate">
          新增代理
        </el-button>
        <el-button icon="el-icon-upload2" @click="openImport">
          批量导入
        </el-button>
      </div>
      <div class="proxy-right">
        <el-button icon="el-icon-refresh" @click="load">刷新</el-button>
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索代理地址、备注或状态"
          style="width: 230px"
          prefix-icon="el-icon-search"
        />
      </div>
    </div>

    <el-table v-loading="loading" :data="filtered" border fit style="width: 100%">
      <el-table-column type="index" label="#" width="56" align="center" />
      <el-table-column label="名称" prop="name" min-width="130" show-overflow-tooltip />
      <el-table-column label="协议" width="90" align="center">
        <template slot-scope="{ row }">
          <span class="proxy-proto">{{ row.protocol }}</span>
        </template>
      </el-table-column>
      <el-table-column label="代理地址" min-width="190" show-overflow-tooltip>
        <template slot-scope="{ row }">{{ row.host }}:{{ row.port }}</template>
      </el-table-column>
      <el-table-column label="账号" min-width="120" show-overflow-tooltip>
        <template slot-scope="{ row }">{{ row.user || '-' }}</template>
      </el-table-column>
      <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip />
      <el-table-column label="状态" width="100" align="center">
        <template slot-scope="{ row }">
          <el-tag :type="statusType(row.status)" size="mini">{{ statusText(row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="210" align="center">
        <template slot-scope="{ row }">
          <el-button size="mini" :loading="row._checking" @click="check(row)">检测</el-button>
          <el-button size="mini" type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button size="mini" type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="vb-page-footer">
      <span>共 {{ filtered.length }} 个代理（全部 {{ list.length }} 个）</span>
      <span class="proxy-hint">支持单个新增与按行批量导入：protocol://user:pass@host:port</span>
    </div>

    <el-dialog
      :title="editingId ? '编辑代理' : '新增代理'"
      :visible.sync="dialogVisible"
      width="520px"
      :close-on-click-modal="false"
    >
      <el-form ref="proxyForm" :model="form" label-width="80px" size="small">
        <el-form-item label="名称" prop="name">
          <el-input v-model="form.name" placeholder="例如：美国-住宅-01" />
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
        <el-form-item label="备注">
          <el-input v-model="form.remark" placeholder="可选" />
        </el-form-item>
      </el-form>
      <span slot="footer" class="dialog-footer">
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveForm">保存</el-button>
      </span>
    </el-dialog>

    <el-dialog title="批量导入代理" :visible.sync="importVisible" width="600px">
      <p class="import-tip">
        每行一个代理，支持 <code>host:port</code>、<code>host:port:账号:密码</code>、
        <code>protocol://host:port</code>、<code>protocol://账号:密码@host:port</code>。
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
import { getGlobalData, setGlobalData, chromeSendTimeout } from '@/api/native'

function newId() {
  return 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

export default {
  name: 'ProxyManagement',
  data() {
    return {
      loading: false,
      keyword: '',
      list: [],
      dialogVisible: false,
      importVisible: false,
      importText: '',
      editingId: null,
      form: {
        name: '',
        protocol: 'HTTP',
        host: '',
        port: '',
        user: '',
        pass: '',
        remark: ''
      }
    }
  },
  computed: {
    filtered() {
      const kw = (this.keyword || '').trim().toLowerCase()
      if (!kw) return this.list
      return this.list.filter(p => {
        const text = [p.name, p.protocol, p.host, p.port, p.user, p.remark, this.statusText(p.status)]
          .filter(v => v !== undefined && v !== null)
          .join(' ')
          .toLowerCase()
        return text.includes(kw)
      })
    }
  },
  mounted() {
    this.load()
  },
  methods: {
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
    async load() {
      this.loading = true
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
        this.list = (Array.isArray(arr) ? arr : []).map(p => ({
          ...p,
          protocol: String(p.protocol || 'HTTP').toUpperCase()
        }))
      } catch (e) {
        this.list = []
      }
      this.loading = false
    },
    async persist() {
      const clean = this.list.map(({ _checking, ...p }) => ({
        id: p.id,
        name: p.name || '',
        protocol: p.protocol || 'HTTP',
        host: p.host || '',
        port: String(p.port || ''),
        user: p.user || '',
        pass: p.pass || '',
        remark: p.remark || '',
        status: p.status || ''
      }))
      await setGlobalData('proxies', clean)
    },
    resetForm() {
      this.form = {
        name: '',
        protocol: 'HTTP',
        host: '',
        port: '',
        user: '',
        pass: '',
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
        protocol: row.protocol || 'HTTP',
        host: row.host || '',
        port: String(row.port || ''),
        user: row.user || '',
        pass: row.pass || '',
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
      if (this.editingId) {
        const idx = this.list.findIndex(p => p.id === this.editingId)
        if (idx >= 0) {
          this.$set(this.list, idx, {
            ...this.list[idx],
            ...this.form,
            port,
            protocol: (this.form.protocol || 'HTTP').toUpperCase(),
            status: ''
          })
        }
      } else {
        this.list.unshift({
          id: newId(),
          ...this.form,
          port,
          protocol: (this.form.protocol || 'HTTP').toUpperCase(),
          status: ''
        })
      }
      await this.persist()
      this.dialogVisible = false
      this.$notify({ title: '保存成功', message: '代理已保存', type: 'success', duration: 2000 })
    },
    async remove(row) {
      try {
        await this.$confirm(`确定删除代理「${row.name || row.host}」吗？`, '提示', {
          type: 'warning'
        })
      } catch (e) {
        return
      }
      this.list = this.list.filter(p => p.id !== row.id)
      await this.persist()
    },
    buildUrl(row) {
      const proto = String(row.protocol || 'HTTP').toLowerCase()
      let auth = ''
      if (row.user) auth = row.user + (row.pass ? ':' + row.pass : '') + '@'
      return `${proto}://${auth}${row.host}:${row.port}`
    },
    async check(row) {
      this.$set(row, '_checking', true)
      let ok = false
      try {
        ok = !!(await chromeSendTimeout('checkProxy', 10000, this.buildUrl(row)))
      } catch (e) {
        ok = false
      }
      this.$set(row, 'status', ok ? 'ok' : 'fail')
      this.$set(row, '_checking', false)
      await this.persist()
      this.$notify({
        title: '检测结果',
        message: ok ? '代理可连接' : '代理连接失败',
        type: ok ? 'success' : 'error',
        duration: 2500
      })
    },
    openImport() {
      this.importText = ''
      this.importVisible = true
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
      return {
        id: newId(),
        name: `代理 ${this.list.length + index + 1}`,
        protocol,
        host,
        port,
        user,
        pass,
        remark: '',
        status: ''
      }
    },
    async doImport() {
      const lines = String(this.importText || '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean)
      const added = []
      lines.forEach((line, idx) => {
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
  .proxy-left,
  .proxy-right {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .proxy-proto {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 4px;
    background: #eeecff;
    color: #6759f7;
    font-size: 12px;
  }
  .proxy-hint {
    color: #9ca3af;
  }
  .import-tip {
    margin: 0 0 10px;
    font-size: 12px;
    color: #6b7280;
    line-height: 1.7;
    code {
      background: #f3f4f6;
      padding: 1px 4px;
      border-radius: 3px;
    }
  }
}
</style>
