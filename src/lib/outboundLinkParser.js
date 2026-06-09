import { defaultOutboundForm } from './protocols.js'

function decodeBase64Utf8(text) {
  const normalized = String(text || '').replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function stripBrackets(host) {
  return String(host || '').replace(/^\[/, '').replace(/\]$/, '')
}

function makeTag(protocolId, host, port) {
  return `ngp-out-${protocolId}-${host || 'node'}-${port || ''}`.replace(/[^a-zA-Z0-9_.-]/g, '-')
}

function readUrl(link) {
  try {
    return new URL(link)
  } catch {
    throw new Error('节点链接格式无效')
  }
}

export function parseOutboundShareLink(link) {
  const text = String(link || '').trim()
  if (!text) throw new Error('请粘贴节点链接')
  const scheme = text.split(':', 1)[0].toLowerCase()

  if (scheme === 'vless') return parseVless(text)
  if (scheme === 'trojan') return parseTrojan(text)
  if (scheme === 'ss') return parseShadowsocks(text)
  if (scheme === 'socks' || scheme === 'socks5') return parseSocks(text)
  if (scheme === 'http' || scheme === 'https') return parseHttp(text)
  if (scheme === 'vmess') throw new Error('当前出站暂不支持 vmess 节点链接，请使用 VLESS/Trojan/SS/SOCKS/HTTP')

  throw new Error(`暂不支持的节点链接协议：${scheme}`)
}

function parseVless(link) {
  const url = readUrl(link)
  const params = url.searchParams
  const host = stripBrackets(url.hostname)
  const port = Number(url.port || 443)
  const form = {
    ...defaultOutboundForm('vless'),
    tag: makeTag('vless', host, port),
    remark: decodeURIComponent(url.hash.replace(/^#/, '')) || 'VLESS',
    address: host,
    port,
    uuid: decodeURIComponent(url.username || ''),
    network: params.get('type') || params.get('network') || 'tcp',
    security: params.get('security') || 'none',
    sni: params.get('sni') || params.get('serverName') || host,
    publicKey: params.get('pbk') || params.get('publicKey') || '',
    shortId: params.get('sid') || params.get('shortId') || '',
    fingerprint: params.get('fp') || params.get('fingerprint') || 'chrome',
    flow: params.get('flow') || '',
    path: params.get('path') || '/',
    host: params.get('host') || '',
    pinnedPeerCertSha256: params.get('pinnedPeerCertSha256') || '',
  }
  return form
}

function parseTrojan(link) {
  const url = readUrl(link)
  const params = url.searchParams
  const host = stripBrackets(url.hostname)
  const port = Number(url.port || 443)
  return {
    ...defaultOutboundForm('trojan'),
    tag: makeTag('trojan', host, port),
    remark: decodeURIComponent(url.hash.replace(/^#/, '')) || 'Trojan',
    address: host,
    port,
    password: decodeURIComponent(url.username || ''),
    network: params.get('type') || params.get('network') || 'tcp',
    security: params.get('security') || 'tls',
    sni: params.get('sni') || params.get('peer') || host,
    path: params.get('path') || '/',
    host: params.get('host') || '',
    pinnedPeerCertSha256: params.get('pinnedPeerCertSha256') || '',
  }
}

function parseShadowsocks(link) {
  const rest = textAfterScheme(link)
  const [main, hash = ''] = rest.split('#')
  const [mainWithoutQuery] = main.split('?')
  const at = mainWithoutQuery.lastIndexOf('@')
  let userPart = ''
  let serverPart = ''
  if (at === -1) {
    const decoded = decodeBase64Utf8(mainWithoutQuery)
    const decodedAt = decoded.lastIndexOf('@')
    if (decodedAt === -1) throw new Error('SS 链接缺少服务器地址')
    userPart = decoded.slice(0, decodedAt)
    serverPart = decoded.slice(decodedAt + 1)
  } else {
    userPart = mainWithoutQuery.slice(0, at)
    serverPart = mainWithoutQuery.slice(at + 1)
  }
  const decodedUser = userPart.includes(':') ? decodeURIComponent(userPart) : decodeBase64Utf8(userPart)
  const sep = decodedUser.indexOf(':')
  if (sep === -1) throw new Error('SS 链接无法解析 method/password')
  const method = decodedUser.slice(0, sep)
  const password = decodedUser.slice(sep + 1)
  const { host, port } = splitHostPort(serverPart)
  return {
    ...defaultOutboundForm('shadowsocks'),
    tag: makeTag('shadowsocks', host, port),
    remark: decodeURIComponent(hash) || 'Shadowsocks',
    address: host,
    port,
    method,
    password,
  }
}

function parseSocks(link) {
  const url = readUrl(link.replace(/^socks5:/, 'socks:'))
  const host = stripBrackets(url.hostname)
  const port = Number(url.port || 1080)
  return {
    ...defaultOutboundForm('socks'),
    tag: makeTag('socks', host, port),
    remark: decodeURIComponent(url.hash.replace(/^#/, '')) || 'SOCKS5',
    address: host,
    port,
    username: decodeURIComponent(url.username || ''),
    password: decodeURIComponent(url.password || ''),
  }
}

function parseHttp(link) {
  const url = readUrl(link)
  const host = stripBrackets(url.hostname)
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 8080))
  return {
    ...defaultOutboundForm('http'),
    tag: makeTag('http', host, port),
    remark: decodeURIComponent(url.hash.replace(/^#/, '')) || 'HTTP',
    address: host,
    port,
    username: decodeURIComponent(url.username || ''),
    password: decodeURIComponent(url.password || ''),
  }
}

function textAfterScheme(link) {
  return String(link).replace(/^[a-z0-9+.-]+:\/\//i, '')
}

function splitHostPort(value) {
  const text = decodeURIComponent(value)
  if (text.startsWith('[')) {
    const end = text.indexOf(']')
    return { host: text.slice(1, end), port: Number(text.slice(end + 2) || 443) }
  }
  const index = text.lastIndexOf(':')
  if (index === -1) return { host: text, port: 443 }
  return { host: text.slice(0, index), port: Number(text.slice(index + 1) || 443) }
}
