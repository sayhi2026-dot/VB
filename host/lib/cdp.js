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

  _handleMessage(msg) {
    if (msg.id && this.pending.has(msg.id)) {
      const { resolve, reject } = this.pending.get(msg.id)
      this.pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)))
      else resolve(msg.result)
    } else if (msg.method) {
      this.emit('event', msg)
      this.emit(msg.method, msg.params || {}, msg.sessionId)
    }
  }

  _handleClose() {
    this.emit('close')
    for (const { reject } of this.pending.values()) reject(new Error('CDP connection closed'))
    this.pending.clear()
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
        this._handleMessage(msg)
      })
      ws.on('close', () => this._handleClose())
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

/**
 * DevTools Protocol over pipes (--remote-debugging-pipe).
 * Chrome reads commands from fd 3 and writes responses/events to fd 4;
 * messages are JSON separated by NUL bytes. No TCP listener is opened,
 * so Windows does not raise a firewall prompt and no port race is possible.
 */
class PipeCDP extends CDP {
  constructor(writeStream, readStream) {
    super('')
    this.writeStream = writeStream
    this.readStream = readStream
    this.buffer = ''
    this.connected = false
    this.closed = false
  }

  connect() {
    if (this.ready) return this.ready
    this.ready = new Promise((resolve, reject) => {
      if (!this.writeStream || !this.readStream) {
        reject(new Error('CDP pipes not available'))
        return
      }
      const onData = chunk => {
        this.buffer += chunk.toString('utf8')
        let idx
        while ((idx = this.buffer.indexOf('\0')) >= 0) {
          const text = this.buffer.slice(0, idx)
          this.buffer = this.buffer.slice(idx + 1)
          if (!text.trim()) continue
          let msg
          try {
            msg = JSON.parse(text)
          } catch (e) {
            continue
          }
          this._handleMessage(msg)
        }
      }
      this.readStream.on('data', onData)
      this.readStream.once('error', err => {
        if (this.closed) return
        this.closed = true
        this.connected = false
        this._handleClose()
        reject(err)
      })
      this.readStream.once('close', () => {
        if (this.closed) return
        this.closed = true
        this.connected = false
        this._handleClose()
      })
      this.writeStream.on('error', () => {
        // The close handler on the read side also cleans up pending requests.
      })
      this.connected = true
      resolve(this)
    })
    return this.ready
  }

  send(method, params = {}, sessionId) {
    if (!this.connected || this.closed) {
      return Promise.reject(new Error('CDP not connected'))
    }
    const id = this.nextId++
    const payload = { id, method, params }
    if (sessionId) payload.sessionId = sessionId
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      try {
        this.writeStream.write(JSON.stringify(payload) + '\0')
      } catch (e) {
        this.pending.delete(id)
        reject(e)
      }
    })
  }

  close() {
    if (this.closed) return
    this.closed = true
    this.connected = false
    try {
      this.writeStream.end()
    } catch (e) {
      // ignore
    }
    try {
      this.readStream.destroy()
    } catch (e) {
      // ignore
    }
    this._handleClose()
  }
}

module.exports = { CDP, PipeCDP }
