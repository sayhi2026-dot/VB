<template>
  <section class="start-page">
    <header class="hero">
      <span class="mark">V</span>
      <div>
        <h1>Virtual Browser</h1>
        <p>环境启动页 · 出口网络与指纹信息</p>
      </div>
    </header>

    <main class="card">
      <div v-if="geo.ip" class="geo">
        <div class="ip-line">
          <span class="flag" v-if="geo.country_flag"><img :src="geo.country_flag" /></span>
          <h3>{{ geo.ip }}</h3>
        </div>
        <p class="location">
          {{ geo.country_name }} ({{ geo.country_code2 }})
          <template v-if="geo.city">/ {{ geo.city }}</template>
          <span class="only-tip">仅供参考</span>
        </p>
        <div class="grid">
          <div class="cell">
            <span class="k">Time Zone</span>
            <span class="v">{{ (geo.time_zone && geo.time_zone.name) || '-' }}</span>
          </div>
          <div class="cell">
            <span class="k">Coordinates</span>
            <span class="v">{{ geo.longitude }}, {{ geo.latitude }}</span>
          </div>
        </div>
      </div>
      <div v-else-if="fetching" class="hint">正在获取出口 IP 信息…</div>
      <div v-if="showLimitError" class="hint warn">
        IP 查询 API 返回受限/错误，可在控制台「IP查询API设置」中更换 API 链接。
      </div>
      <div v-if="networkErr" class="hint warn">
        无法访问出口 IP 查询服务（不影响浏览器使用；可在控制台配置 IP 查询 API）。
      </div>

      <div class="fp">
        <span class="k">Fingerprint Hash</span>
        <code v-if="visitorId">{{ visitorId }}</code>
        <span v-else class="v">计算中…</span>
      </div>

      <div class="links">
        <a href="https://www.google.com" target="_blank" rel="noreferrer">Google</a>
        <a href="https://www.bing.com" target="_blank" rel="noreferrer">Bing</a>
        <a href="https://duckduckgo.com" target="_blank" rel="noreferrer">DuckDuckGo</a>
      </div>
    </main>
  </section>
</template>

<script lang="ts" setup>
import { onMounted, ref } from 'vue'
import { chromeSend, getGlobalData } from '@/utils/native.js'
import random from 'random'
import { Thumbmark } from '@thumbmarkjs/thumbmarkjs'

// Open, key-free IP lookup used when the user has not configured an API link.
const DEFAULT_API_LINK = 'https://ipwho.is/'

const geo = ref({
  ip: '',
  country_flag: '',
  country_name: '',
  country_code2: '',
  city: '',
  time_zone: { name: '', offset_with_dst: 0 } as { name: string; offset_with_dst?: number },
  longitude: '',
  latitude: '',
  languages: ''
} as Record<string, any>)
const networkErr = ref(false)
const fetching = ref(true)
let apiLink = ref('')
const showLimitError = ref(false)
const visitorId = ref('')

function parseUtcOffsetHours(text: any): number {
  if (typeof text !== 'string') return 0
  const m = text.match(/^([+-])(\d{1,2}):?(\d{2})?/)
  if (!m) return 0
  const hours = Number(m[2]) + (m[3] ? Number(m[3]) / 60 : 0)
  return m[1] === '-' ? -hours : hours
}

// Normalize ipwho.is / ip-api / ipapi.co / ipinfo.io style responses into the
// shape the UI expects.
function normalizeIpResponse(res: any) {
  if (!res || typeof res !== 'object') return null
  if (res.success === false) {
    throw new Error(res.message || 'IP 查询失败')
  }
  if (res.country_code2 && res.country_name && res.time_zone && typeof res.time_zone === 'object') {
    return {
      ...res,
      languages: res.languages || ''
    }
  }
  const hasSecond = res.country_code || res.timezone || res.country || res.loc
  if (hasSecond) {
    const code = String(res.country_code || res.country_code2 || res.country || '').toUpperCase()
    let tzName = ''
    let offset = 0
    if (typeof res.timezone === 'string') {
      tzName = res.timezone
    } else if (res.timezone && typeof res.timezone === 'object') {
      tzName = res.timezone.id || res.timezone.name || ''
      offset =
        typeof res.timezone.offset === 'number'
          ? res.timezone.offset / 3600
          : parseUtcOffsetHours(res.timezone.utc)
    } else if (res.time_zone && res.time_zone.name) {
      tzName = res.time_zone.name
      offset = Number(res.time_zone.offset_with_dst) || 0
    }
    if (!offset && (res.utc_offset || res.utc_offset_sec)) {
      offset = res.utc_offset_sec
        ? Number(res.utc_offset_sec) / 3600
        : parseUtcOffsetHours(res.utc_offset)
    }
    let lat = res.latitude
    let lon = res.longitude
    if (
      (lat === undefined || lon === undefined) &&
      typeof res.loc === 'string' &&
      res.loc.includes(',')
    ) {
      const parts = res.loc.split(',').map(Number)
      lat = parts[0]
      lon = parts[1]
    }
    const langs = Array.isArray(res.languages)
      ? res.languages
          .map((l: any) => l.code || l.name || '')
          .filter(Boolean)
          .join(',')
      : res.languages || ''
    return {
      ip: res.ip || '',
      country_name: res.country_name || res.country || '',
      country_code2: code,
      city: res.city || '',
      country_flag: code ? `https://flagcdn.com/w40/${code.toLowerCase()}.png` : '',
      time_zone: {
        name: tzName,
        offset_with_dst: offset
      },
      longitude: lon,
      latitude: lat,
      languages: typeof langs === 'string' ? langs : ''
    }
  }
  return res
}

async function loadFingerprint() {
  try {
    // Open-source (MIT) local fingerprint. Logging/beacon are disabled so no
    // request is ever sent to a third-party server.
    const tm = new Thumbmark({ logging: false, collect_beacon: false })
    const result = await tm.get()
    visitorId.value = result.thumbmark || ''
  } catch (e) {
    console.warn('fingerprint failed', e)
    visitorId.value = 'unavailable'
  }
}

const FALLBACK_API_LINKS = ['https://ipwho.is/', 'https://ipapi.co/json/', 'https://ipinfo.io/json']

async function loadIpGeo() {
  const urls = []
  if (apiLink.value) urls.push(apiLink.value)
  for (const u of FALLBACK_API_LINKS) {
    if (!urls.includes(u)) urls.push(u)
  }
  networkErr.value = false
  showLimitError.value = false
  let res: any = null
  let sawLimit = false
  let sawNetwork = false
  for (const url of urls) {
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), 5000)
    try {
      const req = await fetch(url, { signal: ac.signal })
      if (!req.ok) throw new Error('HTTP ' + req.status)
      const raw: any = await req.json()
      if (
        raw.code === -13 ||
        raw.success === false ||
        (raw.msg && String(raw.msg).includes('limit')) ||
        (raw.message && String(raw.message).includes('limit'))
      ) {
        sawLimit = true
        throw new Error((raw && (raw.message || raw.msg)) || 'limit')
      }
      const normalized = normalizeIpResponse(raw)
      if (!normalized || !normalized.ip) throw new Error('IP 响应缺少地址')
      res = normalized
      break
    } catch (err) {
      sawNetwork = true
    } finally {
      clearTimeout(timer)
    }
  }
  if (!res) {
    if (sawLimit) showLimitError.value = true
    else if (sawNetwork) networkErr.value = true
    fetching.value = false
    return
  }
  geo.value = res
  fetching.value = false

  const langValue =
    String(res.languages || '').split(',')[0] ||
    (navigator.languages && navigator.languages[0]) ||
    navigator.language ||
    ''
  const ipGeo = {
    'time-zone': {
      zone: getZone(res.time_zone?.offset_with_dst || 0),
      locale: langValue,
      utc: res.time_zone?.name || ''
    },
    location: {
      longitude: parseFloat(res.longitude),
      latitude: parseFloat(res.latitude),
      precision: random.int(10, 5000)
    },
    'ua-language': {
      value: langValue
    }
  }

  await chromeSend('setIpGeo', ipGeo).catch((err: Error) => {
    console.warn(err)
  })
}

onMounted(async () => {
  // Fingerprint does not depend on the external IP lookup.
  loadFingerprint()
  try {
    const store = await getGlobalData()
    if (store && store.apiLink) apiLink.value = store.apiLink
  } catch (e) {
    // ignore
  }
  if (!apiLink.value) apiLink.value = DEFAULT_API_LINK
  await loadIpGeo()
})

const getZone = (offset: number) => {
  const sign = offset > 0 ? '+' : '-'
  const hours = Math.floor(Math.abs(offset))
  const decimal = Math.abs(offset) - hours
  const minutes = Math.round(decimal * 60)
  const paddedMinutes = minutes < 10 ? '0' + minutes : minutes.toString()
  return `UTC${sign}${hours}:${paddedMinutes}`
}
</script>

<style lang="scss">
html,
body {
  margin: 0;
  background: #f5f6fa;
  color: #303133;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Microsoft YaHei',
    'PingFang SC', sans-serif;
}
.start-page {
  max-width: 760px;
  margin: 0 auto;
  padding: 64px 20px 40px;

  .hero {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    margin-bottom: 24px;

    .mark {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-size: 22px;
      font-weight: 800;
      font-family: Arial, sans-serif;
      background: linear-gradient(145deg, #60a5fa, #2563eb);
      box-shadow: 0 3px 10px rgba(37, 99, 235, 0.35);
    }
    h1 {
      margin: 0;
      font-size: 22px;
      font-weight: 600;
      color: #1f2937;
      line-height: 1.2;
    }
    p {
      margin: 4px 0 0;
      font-size: 12px;
      color: #8a93a6;
    }
  }

  .card {
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 28px 30px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
  }

  .geo {
    text-align: center;
    .ip-line {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
    }
    .flag img {
      height: 28px;
      vertical-align: middle;
      border-radius: 3px;
    }
    h3 {
      font-size: 34px;
      margin: 4px 0;
      color: #1f2937;
      letter-spacing: 0.5px;
    }
    .location {
      margin: 0 0 18px;
      color: #6759f7;
      font-weight: 500;
      font-size: 14px;
      .only-tip {
        margin-left: 8px;
        color: #9ca3af;
        font-weight: 400;
        font-size: 12px;
      }
    }
    .grid {
      display: flex;
      gap: 12px;
      justify-content: center;
      flex-wrap: wrap;
    }
    .cell {
      background: #f8fafc;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      padding: 10px 16px;
      min-width: 210px;
      text-align: left;
      .k {
        display: block;
        font-size: 11px;
        color: #8a93a6;
        margin-bottom: 3px;
      }
      .v {
        font-size: 13px;
        color: #303133;
      }
    }
  }

  .hint {
    text-align: center;
    color: #6b7280;
    font-size: 13px;
    padding: 12px 0;
    &.warn {
      color: #b45309;
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-radius: 8px;
      padding: 10px 14px;
      margin: 8px 0;
    }
  }

  .fp {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px dashed #e5e7eb;
    text-align: center;
    .k {
      display: block;
      font-size: 11px;
      color: #8a93a6;
      margin-bottom: 6px;
    }
    code {
      display: inline-block;
      max-width: 100%;
      word-break: break-all;
      padding: 6px 10px;
      border-radius: 6px;
      background: #f3f4f6;
      color: #4338ca;
      font-size: 13px;
    }
  }

  .links {
    display: flex;
    justify-content: center;
    gap: 18px;
    margin-top: 22px;
    a {
      color: #6759f7;
      text-decoration: none;
      font-size: 13px;
      &:hover {
        text-decoration: underline;
      }
    }
  }
}
</style>
