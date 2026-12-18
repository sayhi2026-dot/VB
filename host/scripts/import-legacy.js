#!/usr/bin/env node
'use strict'

/**
 * Manually import data from an original VirtualBrowser installation directory.
 * Usage: node scripts/import-legacy.js --data-dir=<vb data dir> --legacy-dir=<old app data dir>
 */
const path = require('path')
const { Store } = require('../lib/store')
const { discoverAndImport } = require('../lib/migration')

function arg(name) {
  const prefix = `--${name}=`
  const hit = process.argv.find(a => a.startsWith(prefix))
  if (hit) return hit.slice(prefix.length)
  const idx = process.argv.indexOf(`--${name}`)
  if (idx >= 0) return process.argv[idx + 1]
  return undefined
}

async function main() {
  const dataDir = path.resolve(arg('data-dir') || process.env.VB_DATA_DIR || path.join(__dirname, '..', 'data'))
  const legacyDirs = []
  const legacy = arg('legacy-dir') || process.env.VB_LEGACY_DIR
  if (legacy) legacyDirs.push(legacy)
  const store = new Store(dataDir)
  const summary = await discoverAndImport({ dataDir, store, extraDirs: legacyDirs })
  console.log(JSON.stringify(summary, null, 2))
  if (!summary.found) {
    console.log('未找到原版数据（可用 --legacy-dir 指定原版用户数据目录）')
    process.exit(1)
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
