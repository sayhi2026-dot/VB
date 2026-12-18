'use strict'

const fs = require('fs')
const path = require('path')

const DEFAULT_STATE = () => ({
  version: 1,
  browserList: [],
  globalData: {},
  geoByEnv: {},
  migration: {
    done: false,
    scanned: false,
    imported: false,
    at: '',
    source: '',
    keys: [],
    profileMap: {}
  }
})

function clone(v) {
  return JSON.parse(JSON.stringify(v))
}

/**
 * Small JSON state store with atomic writes and a single rolling backup.
 * A crash during write can therefore never leave a truncated state.json as
 * the only copy of the user's data.
 */
class Store {
  constructor(dataDir) {
    this.dataDir = dataDir
    this.file = path.join(dataDir, 'state.json')
    this.bakFile = this.file + '.bak'
    fs.mkdirSync(dataDir, { recursive: true })
    this.state = this._load()
  }

  _load() {
    const candidates = [this.file, this.bakFile]
    for (const file of candidates) {
      try {
        if (!fs.existsSync(file)) continue
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_STATE(), ...parsed }
        }
      } catch (e) {
        // try next candidate
      }
    }
    return DEFAULT_STATE()
  }

  save() {
    fs.mkdirSync(this.dataDir, { recursive: true })
    const text = JSON.stringify(this.state, null, 2)
    const tmp = this.file + '.tmp-' + process.pid
    const fd = fs.openSync(tmp, 'w')
    try {
      fs.writeFileSync(fd, text)
      fs.fsyncSync(fd)
    } finally {
      fs.closeSync(fd)
    }
    if (fs.existsSync(this.file)) {
      try {
        fs.copyFileSync(this.file, this.bakFile)
      } catch (e) {
        // best effort
      }
    }
    fs.renameSync(tmp, this.file)
  }

  get browserList() {
    return Array.isArray(this.state.browserList) ? this.state.browserList : []
  }

  get globalData() {
    return this.state.globalData && typeof this.state.globalData === 'object'
      ? this.state.globalData
      : {}
  }

  setBrowserList(list) {
    this.state.browserList = clone(list)
    this.save()
  }

  setGlobalData(data) {
    this.state.globalData = clone(data)
    this.save()
  }

  setGeo(envId, geo) {
    if (!this.state.geoByEnv) this.state.geoByEnv = {}
    this.state.geoByEnv[String(envId)] = geo
    this.save()
  }

  removeBrowser(id) {
    const idx = this.browserList.findIndex(it => String(it.id) === String(id))
    if (idx >= 0) {
      this.state.browserList.splice(idx, 1)
      this.save()
    }
    return idx >= 0
  }

  getBrowser(id) {
    return this.browserList.find(it => String(it.id) === String(id)) || null
  }
}

module.exports = { Store, DEFAULT_STATE }
