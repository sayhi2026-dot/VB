<template>
  <div class="ext-page">
    <div class="ext-head card">
      <div class="ext-head-left">
        <span class="ext-ic"><i class="el-icon-s-grid" /></span>
        <div>
          <div class="ext-title">插件管理</div>
          <div class="ext-sub">已安装 {{ list.length }} 个扩展</div>
        </div>
      </div>
      <div class="ext-head-right">
        <button class="btn ghost" @click="openUrl('https://chromewebstore.google.com/')">Chrome 商店</button>
        <button class="btn ghost" @click="openUrl('https://microsoftedge.microsoft.com/addons/Microsoft-Edge-Extensions-Home')">Edge 商店</button>
        <button class="btn primary" :disabled="uploading" @click="pickFile">
          {{ uploading ? '安装中…' : '上传 CRX / ZIP' }}
        </button>
        <input ref="file" type="file" accept=".crx,.zip" style="display: none" @change="onFile" />
      </div>
    </div>

    <div class="ext-filter">
      <el-input v-model="keyword" class="search-input" size="small" clearable prefix-icon="el-icon-search" placeholder="搜索扩展名称、描述或 ID…" style="width: 260px" />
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
      <button class="btn primary" @click="pickFile">上传本地 CRX / ZIP 扩展</button>
    </div>

    <div v-else class="card ext-table">
      <el-table v-loading="loading" :data="filtered" style="width: 100%">
        <el-table-column label="扩展" min-width="240">
          <template slot-scope="{ row }">
            <div class="ext-name">
              <span class="ext-badge"><i class="el-icon-menu" /></span>
              <div>
                <div class="n">{{ row.name }}</div>
                <div class="d">{{ row.description || row.id }}</div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="版本" prop="version" width="110" />
        <el-table-column label="范围" width="150">
          <template slot-scope="{ row }">
            <el-tag v-if="!row.enabled || row.scope === 'disabled'" type="info" size="mini">已禁用</el-tag>
            <el-tag v-else-if="row.scope === 'envs'" type="warning" size="mini">定向环境 {{ row.envs.length }} 个</el-tag>
            <el-tag v-else type="success" size="mini">全局启用</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="启用" width="90" align="center">
          <template slot-scope="{ row }">
            <el-switch :value="row.enabled" @change="v => toggle(row, v)" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="190" align="center">
          <template slot-scope="{ row }">
            <el-button size="mini" @click="openScope(row)">定向环境</el-button>
            <el-button size="mini" type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog title="定向启用环境" :visible.sync="scopeVisible" width="520px">
      <div class="scope-tip">仅勾选的环境在启动时加载该扩展：</div>
      <el-checkbox-group v-model="scopeEnvIds">
        <el-checkbox v-for="env in envs" :key="env.id" :label="String(env.id)" class="scope-item">
          {{ env.name }} <span class="scope-group">{{ env.group }}</span>
        </el-checkbox>
      </el-checkbox-group>
      <div v-if="envs.length === 0" class="scope-empty">暂无环境，请先在环境工作台创建</div>
      <span slot="footer">
        <el-button @click="scopeVisible = false">取消</el-button>
        <el-button type="primary" @click="saveScope">保存</el-button>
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
      loading: false,
      uploading: false,
      list: [],
      envs: [],
      keyword: '',
      filter: 'all',
      scopeVisible: false,
      scopeExtId: '',
      scopeEnvIds: []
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
        return [x.name, x.description, x.id, x.version].join(' ').toLowerCase().includes(kw)
      })
    }
  },
  mounted() {
    this.load()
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
          scope: val ? row.scope === 'envs' ? 'envs' : 'global' : 'disabled'
        })
        await this.load()
      } catch (e) {
        this.$notify.error({ title: '更新失败', message: String((e && e.message) || e) })
      }
    },
    async openScope(row) {
      this.scopeExtId = row.id
      this.scopeEnvIds = (row.envs || []).map(String)
      try {
        this.envs = await getBrowserList()
      } catch (e) {
        this.envs = []
      }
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
    }
  }
}
</script>

<style lang="scss" scoped>
.card {
  background: var(--vb-card);
  border: 1px solid var(--vb-border);
  border-radius: 10px;
}
.ext-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  margin-bottom: 12px;
}
.ext-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.ext-ic {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--vb-primary-soft);
  color: var(--vb-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}
.ext-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--vb-text);
}
.ext-sub {
  font-size: 12px;
  color: var(--vb-text-3);
  margin-top: 3px;
}
.ext-head-right {
  display: flex;
  gap: 8px;
}
.btn {
  height: 32px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid var(--vb-border);
  background: var(--vb-card);
  color: var(--vb-text-2);
  cursor: pointer;
  font-size: 13px;
  &.primary {
    background: var(--vb-primary);
    border-color: var(--vb-primary);
    color: #fff;
  }
  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
}
.ext-filter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  flex-wrap: wrap;
  gap: 8px;
}
.seg {
  display: inline-flex;
  background: rgba(148, 163, 184, 0.14);
  border-radius: 8px;
  padding: 3px;
  span {
    padding: 5px 12px;
    border-radius: 6px;
    font-size: 12px;
    color: var(--vb-text-2);
    cursor: pointer;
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
.ext-table {
  padding: 6px 12px 10px;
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
  .ext-badge {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: rgba(148, 163, 184, 0.16);
    color: var(--vb-text-2);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .n {
    font-size: 13px;
    color: var(--vb-text);
    font-weight: 500;
  }
  .d {
    font-size: 11px;
    color: var(--vb-text-3);
    max-width: 300px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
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
