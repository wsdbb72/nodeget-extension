function makeId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export class WsRpcClient {
  constructor(origin, { path = '/ws' } = {}) {
    this.url = `${origin.replace(/\/$/, '')}${path}`
    this.ws = null
    this.pending = new Map()
    this.openPromise = null
  }

  async connect() {
    if (this.ws?.readyState === WebSocket.OPEN) return
    if (this.openPromise) return this.openPromise

    this.ws = new WebSocket(this.url)
    this.ws.addEventListener('message', (event) => this.handleMessage(event))
    this.ws.addEventListener('close', () => this.rejectAll(new Error('WebSocket closed')))
    this.ws.addEventListener('error', () => this.rejectAll(new Error('WebSocket error')))

    this.openPromise = new Promise((resolve, reject) => {
      const cleanup = () => {
        this.ws?.removeEventListener('open', onOpen)
        this.ws?.removeEventListener('error', onError)
        this.openPromise = null
      }
      const onOpen = () => {
        cleanup()
        resolve()
      }
      const onError = () => {
        cleanup()
        reject(new Error(`failed to connect ${this.url}`))
      }
      this.ws.addEventListener('open', onOpen)
      this.ws.addEventListener('error', onError)
    })

    return this.openPromise
  }

  async rpc(method, params = {}, timeoutMs = 15000) {
    await this.connect()
    const id = makeId()
    const payload = { jsonrpc: '2.0', method, params, id }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`RPC timeout: ${method}`))
      }, timeoutMs)

      this.pending.set(id, { resolve, reject, timer })
      this.ws.send(JSON.stringify(payload))
    })
  }

  handleMessage(event) {
    let data
    try {
      data = JSON.parse(event.data)
    } catch {
      return
    }

    if (!data || data.id == null) return
    const entry = this.pending.get(data.id)
    if (!entry) return

    this.pending.delete(data.id)
    clearTimeout(entry.timer)

    if (data.error) {
      const message = data.error.message || data.error.data || `JSON-RPC error ${data.error.code || ''}`
      entry.reject(new Error(message))
      return
    }

    entry.resolve(data.result)
  }

  rejectAll(error) {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer)
      entry.reject(error)
      this.pending.delete(id)
    }
  }

  close() {
    this.rejectAll(new Error('WebSocket closed'))
    this.ws?.close()
  }
}
