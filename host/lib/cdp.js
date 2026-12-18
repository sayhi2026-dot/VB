'use strict'

const { EventEmitter } = require('events')
const WebSocket = require('ws')

/**
 * Minimal Chrome DevTools Protocol client over a browser-level WebSocket.
 * Supports flattened sessions (sessionId on messages).
 */
class CDP extends EventEmitter {
  constructor(wsUrl) {
    super()
    this.wsUrl = wsUrl
    this.nextId = 1
    this.pending = new Map()
    this.ws = null
    this.ready = null
  }

  connect() {
    if (this.ready) return this.ready
    this.ready = new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl, { perMessageDeflate: false })
      this.ws = ws
      ws.once('open', () => resolve(this))
      ws.once('error', err => reject(err))
      ws.on('message', raw => {
        let msg
        try {
          msg = JSON.parse(raw.toString())
        } catch (e) {
          return
        }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id)
          this.pending.delete(msg.id)
          if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)))
          else resolve(msg.result)
        } else if (msg.method) {
          this.emit('event', msg)
          this.emit(msg.method, msg.params || {}, msg.sessionId)
        }
      })
      ws.on('close', () => {
        this.emit('close')
        for (const { reject } of this.pending.values()) reject(new Error('CDP connection closed'))
        this.pending.clear()
      })
    })
    return this.ready
  }

  send(method, params = {}, sessionId) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('CDP not connected'))
    }
    const id = this.nextId++
    const payload = { id, method, params }
    if (sessionId) payload.sessionId = sessionId
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify(payload), err => {
        if (err) {
          this.pending.delete(id)
          reject(err)
        }
      })
    })
  }

  close() {
    try {
      if (this.ws) this.ws.close()
    } catch (e) {
      // ignore
    }
  }
}

module.exports = { CDP }
