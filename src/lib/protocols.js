export const PROTOCOLS = [
  {
    id: 'vless-reality',
    label: 'VLESS + REALITY',
    description: '推荐的 Xray TCP + REALITY 入站。',
  },
  {
    id: 'vmess-ws',
    label: 'VMess + WebSocket',
    description: '兼容性较好的 VMess WebSocket 入站。',
  },
  {
    id: 'trojan-tls',
    label: 'Trojan + TLS',
    description: '需要节点已有证书文件。',
  },
  {
    id: 'shadowsocks',
    label: 'Shadowsocks',
    description: '轻量 Shadowsocks TCP/UDP 入站。',
  },
]

export function protocolLabel(id) {
  return PROTOCOLS.find((item) => item.id === id)?.label || id
}

export function defaultForm(protocolId) {
  const port = protocolId === 'vless-reality' ? 443 : protocolId === 'vmess-ws' ? 8443 : protocolId === 'trojan-tls' ? 443 : 8388
  const id = randomId()

  return {
    id,
    tag: `${makeInboundTag(protocolId, port)}-${randomHex(4)}`,
    protocolId,
    remark: protocolLabel(protocolId),
    port,
    uuid: randomId(),
    password: randomSecret(),
    method: 'aes-128-gcm',
    network: 'tcp',
    security: protocolId === 'vmess-ws' ? 'none' : '',
    listen: '0.0.0.0',
    path: '/ws',
    host: '',
    sni: 'www.cloudflare.com',
    dest: 'www.cloudflare.com:443',
    shortId: randomHex(8),
    privateKey: '',
    publicKey: '',
    flow: 'xtls-rprx-vision',
    certPath: '/etc/ssl/certs/fullchain.pem',
    keyPath: '/etc/ssl/private/privkey.pem',
    allowInsecure: false,
    clientName: 'nodeget',
    outboundTag: 'direct',
  }
}

export const OUTBOUND_PROTOCOLS = [
  { id: 'socks', label: 'SOCKS5' },
  { id: 'http', label: 'HTTP' },
  { id: 'shadowsocks', label: 'Shadowsocks' },
  { id: 'trojan', label: 'Trojan' },
  { id: 'vless', label: 'VLESS' },
]

export function defaultOutboundForm(protocolId = 'socks') {
  const id = randomId()
  const defaultPort = protocolId === 'http' ? 8080 : protocolId === 'trojan' || protocolId === 'vless' ? 443 : protocolId === 'shadowsocks' ? 8388 : 1080
  return {
    id,
    protocolId,
    tag: `ngp-out-${protocolId}-${randomHex(4)}`,
    remark: protocolId.toUpperCase(),
    address: '127.0.0.1',
    port: defaultPort,
    username: '',
    password: randomSecret(),
    method: 'aes-128-gcm',
    uuid: randomId(),
    network: 'tcp',
    security: protocolId === 'vless' || protocolId === 'trojan' ? 'tls' : 'none',
    sni: '',
    allowInsecure: false,
    pinnedPeerCertSha256: '',
    alpn: 'h2,http/1.1',
    publicKey: '',
    shortId: '',
    fingerprint: 'chrome',
    path: '/',
    host: '',
    flow: '',
  }
}

export function makeInboundTag(protocolId, port) {
  return `ngp-${protocolId}-${port}`.replace(/[^a-zA-Z0-9_.-]/g, '-')
}

export function randomHex(length) {
  const bytes = new Uint8Array(Math.ceil(length / 2))
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, length)
}

function randomSecret() {
  return randomHex(24)
}

function randomId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function encodeBase64Utf8(text) {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function encodeBase64UrlUtf8(text) {
  return encodeBase64Utf8(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function isIpv6Host(host) {
  const value = String(host || '').replace(/^\[/, '').replace(/\]$/, '')
  return /^[0-9a-f:]+$/i.test(value) && value.includes(':')
}

function formatHostForUri(host) {
  const value = String(host || '')
  if (value.startsWith('[') || !isIpv6Host(value)) return value
  return `[${value}]`
}

export function buildShareUri(entry, host = 'example.com', options = {}) {
  const form = entry.form || entry
  const suffix = options.remarkSuffix ? `-${options.remarkSuffix}` : ''
  const remark = options.remark || form.remark || entry.tag || form.tag || protocolLabel(entry.protocolId || form.protocolId)
  const tag = encodeURIComponent(`${remark}${suffix}`)
  const address = form.server || host || 'example.com'
  const uriAddress = formatHostForUri(address)

  if ((entry.protocolId || form.protocolId) === 'vless-reality') {
    const params = new URLSearchParams({
      type: 'tcp',
      security: 'reality',
      encryption: 'none',
      fp: 'chrome',
      sni: form.sni || 'www.cloudflare.com',
      pbk: form.publicKey || '',
      sid: form.shortId || '',
      flow: form.flow || 'xtls-rprx-vision',
    })
    return `vless://${form.uuid}@${uriAddress}:${form.port}?${params.toString()}#${tag}`
  }

  if ((entry.protocolId || form.protocolId) === 'vmess-ws') {
    const payload = {
      v: '2',
      ps: form.remark || entry.tag,
      add: address,
      port: String(form.port),
      id: form.uuid,
      aid: '0',
      scy: 'auto',
      net: 'ws',
      type: 'none',
      host: form.host || '',
      path: form.path || '/ws',
      tls: '',
    }
    return `vmess://${encodeBase64Utf8(JSON.stringify(payload))}`
  }

  if ((entry.protocolId || form.protocolId) === 'trojan-tls') {
    const params = new URLSearchParams({ security: 'tls', sni: form.sni || address, type: 'tcp' })
    if (form.allowInsecure) params.set('allowInsecure', '1')
    return `trojan://${encodeURIComponent(form.password)}@${uriAddress}:${form.port}?${params.toString()}#${tag}`
  }

  if ((entry.protocolId || form.protocolId) === 'shadowsocks') {
    const user = encodeBase64UrlUtf8(`${form.method}:${form.password}`)
    return `ss://${user}@${uriAddress}:${form.port}#${tag}`
  }

  return ''
}
