<template>
  <div class="api-page">
    <div class="api-head card">
      <div class="api-head-left">
        <span class="api-ic"><i class="el-icon-connection" /></span>
        <div>
          <div class="api-title">本地 API</div>
          <div class="api-sub">自动化接口，仅监听本机，不连接任何作者服务器</div>
        </div>
      </div>
      <button class="btn ghost" @click="loadKey">刷新密钥</button>
    </div>

    <div class="api-grid">
      <div class="card api-block">
        <div class="block-title">接入信息</div>
        <div class="row">
          <span class="k">Base URL</span>
          <code class="val">{{ baseUrl }}</code>
          <el-button size="mini" @click="copy(baseUrl)">复制</el-button>
        </div>
        <div class="row">
          <span class="k">API Key</span>
          <code class="val">{{ key || '加载中…' }}</code>
          <el-button size="mini" type="primary" plain @click="copy(key)">复制</el-button>
          <el-button size="mini" type="warning" plain @click="rotateKey">重置密钥</el-button>
        </div>
        <div class="tip">
          请求头携带 <code>X-API-Key: {{ key }}</code>，也可用查询参数 <code>?api_key=...</code>。重置密钥后旧密钥立即失效。
        </div>
      </div>

      <div class="card api-block">
        <div class="block-title">接口列表</div>
        <table class="api-table">
          <thead>
            <tr><th>方法</th><th>路径</th><th>说明</th></tr>
          </thead>
          <tbody>
            <tr v-for="ep in endpoints" :key="ep.method + ep.path">
              <td><span class="method" :class="ep.method.toLowerCase()">{{ ep.method }}</span></td>
              <td><code>{{ ep.path }}</code></td>
              <td>{{ ep.desc }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="card api-block">
      <div class="block-title">调用示例</div>
      <pre class="code"># 查看环境列表
curl -H "X-API-Key: {{ key }}" {{ baseUrl }}/environments

# 启动环境 1
curl -X POST -H "X-API-Key: {{ key }}" {{ baseUrl }}/environments/1/launch

# 关闭环境 1
curl -X POST -H "X-API-Key: {{ key }}" {{ baseUrl }}/environments/1/close

# 当前运行中的环境
curl -H "X-API-Key: {{ key }}" {{ baseUrl }}/running</pre>
      <div class="tip">返回格式统一为 <code>{ "ok": true, "data": ... }</code>；启动接口为异步，返回 202 后可轮询 <code>/running</code> 或 <code>/environments/:id</code>。</div>
    </div>
  </div>
</template>

<script>
import { chromeSend } from '@/api/native'

export default {
  name: 'ApiPage',
  data() {
    return {
      key: '',
      endpoints: [
        { method: 'GET', path: '/ping', desc: '连通性检查' },
        { method: 'GET', path: '/environments', desc: '环境列表' },
        { method: 'GET', path: '/environments/:id', desc: '环境详情' },
        { method: 'POST', path: '/environments/:id/launch', desc: '启动环境（异步）' },
        { method: 'POST', path: '/environments/:id/close', desc: '关闭环境' },
        { method: 'GET', path: '/running', desc: '当前运行中的环境 ID' }
      ]
    }
  },
  computed: {
    baseUrl() {
      const origin = window.location.origin || 'http://localhost:17888'
      return origin + '/api/v1'
    }
  },
  mounted() {
    this.loadKey()
  },
  methods: {
    async loadKey() {
      try {
        const ret = await chromeSend('getApiKey')
        this.key = ret && ret.data !== undefined ? ret.data : String(ret || '')
      } catch (e) {
        this.key = ''
      }
    },
    async rotateKey() {
      try {
        await this.$confirm('重置后旧 API Key 将立即失效，确定继续吗？', '重置 API Key', { type: 'warning' })
      } catch (e) {
        return
      }
      try {
        const ret = await chromeSend('rotateApiKey')
        this.key = ret && ret.data !== undefined ? ret.data : String(ret || '')
        this.$notify({ title: '已重置', message: '新的 API Key 已生成', type: 'success', duration: 2000 })
      } catch (e) {
        this.$notify.error({ title: '重置失败', message: String((e && e.message) || e) })
      }
    },
    async copy(text) {
      try {
        await navigator.clipboard.writeText(String(text || ''))
        this.$notify({ title: '已复制', message: '已复制到剪贴板', type: 'success', duration: 1500 })
      } catch (e) {
        this.$message.warning('复制失败，请手动选择复制')
      }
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
.api-page {
  max-width: 1020px;
}
.api-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  margin-bottom: 12px;
}
.api-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.api-ic {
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
.api-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--vb-text);
}
.api-sub {
  font-size: 12px;
  color: var(--vb-text-3);
  margin-top: 3px;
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
}
.api-grid {
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  gap: 12px;
  margin-bottom: 12px;
}
.api-block {
  padding: 16px 18px;
}
.block-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--vb-text);
  margin-bottom: 12px;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  flex-wrap: wrap;
  .k {
    width: 76px;
    font-size: 12px;
    color: var(--vb-text-3);
  }
  .val {
    flex: 1;
    min-width: 180px;
    background: rgba(148, 163, 184, 0.12);
    border-radius: 6px;
    padding: 6px 9px;
    font-size: 12px;
    color: var(--vb-text);
    word-break: break-all;
  }
}
.tip {
  font-size: 12px;
  color: var(--vb-text-3);
  line-height: 1.8;
  code {
    background: rgba(148, 163, 184, 0.14);
    padding: 1px 5px;
    border-radius: 4px;
  }
}
.api-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  th {
    text-align: left;
    color: var(--vb-text-3);
    font-weight: 500;
    padding: 6px 4px;
    border-bottom: 1px solid var(--vb-border);
  }
  td {
    padding: 7px 4px;
    color: var(--vb-text-2);
    border-bottom: 1px solid var(--vb-border);
    code {
      color: var(--vb-text);
    }
  }
  tr:last-child td {
    border-bottom: 0;
  }
}
.method {
  display: inline-block;
  min-width: 42px;
  text-align: center;
  border-radius: 4px;
  padding: 2px 6px;
  font-size: 11px;
  font-weight: 600;
  &.get {
    background: #e8f3ff;
    color: #2563eb;
  }
  &.post {
    background: #eaf7ee;
    color: #16a34a;
  }
}
.code {
  margin: 0 0 10px;
  background: #0f172a;
  color: #dbe6ff;
  border-radius: 8px;
  padding: 14px 16px;
  font-size: 12px;
  line-height: 1.8;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
}
@media (max-width: 860px) {
  .api-grid {
    grid-template-columns: 1fr;
  }
}
</style>
