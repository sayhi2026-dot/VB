<template>
  <section class="container">
    <header>
      <img src="./assets/96.png" />
      <h1>VB</h1>
    </header>
    <main>
      <div class="geo" v-show="geo.ip">
        <h3>{{ geo.ip }}</h3>
        <p>
          <span class="item country">
            <span>(For reference only)</span>
            <span>
              <img :src="geo.country_flag" />
              {{ geo.country_name }}({{ geo.country_code2 }})
            </span>
            {{ geo.city ? '/' : '' }}
            <span>{{ geo.city }}</span>
          </span>
        </p>
        <p>
          <span class="item">
            <span>
              <b>Time Zone:</b>
              {{ geo.time_zone.name }}
            </span>
            <span>
              <b>Coordinates:</b>
              {{ geo.longitude }}/{{ geo.latitude }}
            </span>
          </span>
        </p>
        <p>
          <span class="item">
            <span>
              <b>Fingerprint Hash:</b>
              {{ visitorId }}
            </span>
          </span>
        </p>
      </div>
      <div v-if="!geo.ip && fetching" class="api-link-hint">
        <p>正在查询当前出口 IP…</p>
      </div>
      <div class="network-error" v-if="networkErr">
        <h1>未连接到互联网</h1>
        <p>请检查您的网络或代理设置</p>
      </div>
      <div v-if="showLimitError" class="LimitError">
        <h2>IP查询Key超出限制</h2>
        <p>请检查您的API Key</p>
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

// Normalize both the ipwho.is response and the common ip-api style response
// into the shape the UI expects.
function normalizeIpResponse(res: any) {
  if (!res || typeof res !== 'object') return null
  if (res.success === false) {
    throw new Error(res.message || 'IP 查询失败')
  }
  if (res.country_code2 || res.country_name || (res.time_zone && res.time_zone.name)) {
    return {
      ...res,
      languages: res.languages || ''
    }
  }
  if (res.country_code || res.timezone) {
    const tz = res.timezone || {}
    const code = String(res.country_code || '').toUpperCase()
    return {
      ip: res.ip || '',
      country_name: res.country || '',
      country_code2: code,
      city: res.city || '',
      country_flag:
        (res.flag && res.flag.img) ||
        (code ? `https://flagcdn.com/w40/${code.toLowerCase()}.png` : ''),
      time_zone: {
        name: tz.id || '',
        offset_with_dst:
          typeof tz.offset === 'number' ? tz.offset / 3600 : parseUtcOffsetHours(tz.utc)
      },
      longitude: res.longitude,
      latitude: res.latitude,
      languages: typeof res.languages === 'string' ? res.languages : res.languages?.code || ''
    }
  }
  return res
}

onMounted(async () => {
  const store = await getGlobalData()
  const storedApiLink = store.apiLink
  if (storedApiLink) {
    apiLink.value = storedApiLink
  }
  if (!apiLink.value) {
    apiLink.value = DEFAULT_API_LINK
  }
  let req = await fetch(apiLink.value).catch(err => {
    console.log(err)
    networkErr.value = true
  })
  if (!req) {
    fetching.value = false
    return
  }

  const raw = await req.json()
  if (
    raw.code === -13 ||
    (raw.msg && raw.msg.includes('limit')) ||
    (raw.message && raw.message.includes('limit'))
  ) {
    showLimitError.value = true
    fetching.value = false
    return
  }
  let res: any
  try {
    res = normalizeIpResponse(raw)
  } catch (err) {
    showLimitError.value = true
    fetching.value = false
    return
  }
  if (!res) {
    fetching.value = false
    return
  }
  geo.value = res
  fetching.value = false

  const ipGeo = {
    'time-zone': {
      zone: getZone(res.time_zone?.offset_with_dst || 0),
      locale: String(res.languages || '').split(',')[0] || '',
      utc: res.time_zone?.name || ''
    },
    location: {
      longitude: parseFloat(res.longitude),
      latitude: parseFloat(res.latitude),
      precision: random.int(10, 5000)
    },
    'ua-language': {
      value: String(res.languages || '').split(',')[0] || ''
    }
  }

  await chromeSend('setIpGeo', ipGeo).catch((err: Error) => {
    console.warn(err)
  })

  try {
    // Open-source (MIT) local fingerprint. Logging/beacon are disabled so no
    // request is ever sent to a third-party server.
    const tm = new Thumbmark({ logging: false, collect_beacon: false })
    const result = await tm.get()
    visitorId.value = result.thumbmark || ''
  } catch (e) {
    console.warn('fingerprint failed', e)
  }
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
.container {
  width: 1000px;
  margin: auto;

  header {
    display: flex;
    align-items: center;
    justify-content: center;

    & > * {
      margin: 10px 10px 15px;
    }
  }

  main {
    border: 1px solid #dcdfe6;
    border-radius: 4px;
    padding: 15px 30px 20px;

    .geo {
      text-align: center;

      h3 {
        font-size: 36px;
        margin: 5px;
      }
      code {
        padding: 0.2em 0.4em;
        margin: 0;
        font-family: ui-monospace, SFMono-Regular, SF Mono, Menlo, Consolas, Liberation Mono,
          monospace;
        font-size: 120%;
        white-space: break-spaces;
        background-color: rgba(175, 184, 193, 0.2);
        border-radius: 6px;
      }
      .item {
        border: 1px dashed rgba(128, 128, 128, 0.4);
        border-radius: 6px;
        line-height: 30px;
        padding: 5px 10px;

        span {
          margin: 0 5px;
        }

        &.country {
          color: #2c9100;
          font-weight: bold;

          img {
            height: 31px;
            vertical-align: top;
          }
        }
      }
    }

    .network-error {
      max-width: 200px;
      margin: auto;

      h1 {
        color: rgb(32, 33, 36);
        font-weight: 500;
      }
      p {
        color: rgb(95, 99, 104);
      }
    }
  }
}
</style>
