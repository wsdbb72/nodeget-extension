import { defaultForm, defaultOutboundForm } from './protocols.js'

const ADVANCED_RULE_KEYS = new Set([
  'domain', 'ip', 'port', 'sourcePort', 'network', 'source', 'user', 'protocol', 'attrs', 'balancerTag', 'domainMatcher', 'ruleTag', 'targetTag', 'domainStrategy', 'sourceTag', 'app', 'networkType', 'geoip', 'geosite',
])

function makeId(prefix, tag) {
  return `${prefix}-${tag || Math.random().toString(16).slice(2)}`.replace(/[^a-zA-Z0-9_.-]/g, '-')
}

function first(value) {
  return Array.isArray(value) ? value[0] : value
}

function normalizeTags(value) {
  if (!value) return []
  return Array.isArray(value) ? value.filter(Boolean) : [value]
}

function markImported(form) {
  return { ...form, _source: 'imported' }
}

export function extractRoutingInfo(routing) {
  const simpleRules = []
  const advancedRules = []
  const outboundMapping = {}
  const rules = Array.isArray(routing?.rules) ? routing.rules : []

  for (const rule of rules) {
    const inboundTags = normalizeTags(rule?.inboundTag)
    const hasAdvanced = Object.keys(rule || {}).some((key) => ADVANCED_RULE_KEYS.has(key))
    if (rule?.type === 'field' && inboundTags.length && rule.outboundTag && !hasAdvanced) {
      const normalized = { ...rule, inboundTag: inboundTags }
      simpleRules.push(normalized)
      for (const tag of inboundTags) outboundMapping[tag] = rule.outboundTag
    } else {
      advancedRules.push(rule)
    }
  }

  return { simpleRules, advancedRules, outboundMapping }
}

export function parseInbound(raw, routingMap = {}) {
  if (!raw?.protocol || !raw?.tag) return { recognizable: false, raw }
  const stream = raw.streamSettings || {}
  const settings = raw.settings || {}
  const tag = raw.tag
  const common = {
    id: makeId('import-in', tag),
    tag,
    remark: tag,
    listen: raw.listen || '0.0.0.0',
    port: Number(raw.port || 0),
    outboundTag: routingMap[tag] || 'direct',
  }

  if (raw.protocol === 'vless' && stream.security === 'reality') {
    const client = first(settings.clients) || {}
    const reality = stream.realitySettings || {}
    const form = markImported({
      ...defaultForm('vless-reality'),
      ...common,
      protocolId: 'vless-reality',
      uuid: client.id || '',
      clientName: client.email || 'nodeget',
      flow: client.flow || 'xtls-rprx-vision',
      sni: first(reality.serverNames) || '',
      dest: reality.dest || '',
      privateKey: reality.privateKey || '',
      publicKey: '',
      shortId: first(reality.shortIds) || '',
    })
    return { recognizable: true, tag, protocolId: 'vless-reality', form, raw }
  }

  if (raw.protocol === 'vmess' && stream.network === 'ws') {
    const client = first(settings.clients) || {}
    const ws = stream.wsSettings || {}
    const form = markImported({
      ...defaultForm('vmess-ws'),
      ...common,
      protocolId: 'vmess-ws',
      uuid: client.id || '',
      clientName: client.email || 'nodeget',
      path: ws.path || '/ws',
      host: ws.headers?.Host || ws.headers?.host || '',
    })
    return { recognizable: true, tag, protocolId: 'vmess-ws', form, raw }
  }

  if (raw.protocol === 'trojan' && stream.security === 'tls') {
    const client = first(settings.clients) || {}
    const cert = first(stream.tlsSettings?.certificates) || {}
    const form = markImported({
      ...defaultForm('trojan-tls'),
      ...common,
      protocolId: 'trojan-tls',
      password: client.password || '',
      clientName: client.email || 'nodeget',
      sni: stream.tlsSettings?.serverName || '',
      certPath: cert.certificateFile || '',
      keyPath: cert.keyFile || '',
    })
    return { recognizable: true, tag, protocolId: 'trojan-tls', form, raw }
  }

  if (raw.protocol === 'shadowsocks') {
    const form = markImported({
      ...defaultForm('shadowsocks'),
      ...common,
      protocolId: 'shadowsocks',
      method: settings.method || 'aes-128-gcm',
      password: settings.password || '',
    })
    return { recognizable: true, tag, protocolId: 'shadowsocks', form, raw }
  }

  return { recognizable: false, tag, raw }
}

export function parseOutbound(raw) {
  if (!raw?.protocol || !raw?.tag) return { recognizable: false, raw }
  const tag = raw.tag
  const common = { id: makeId('import-out', tag), tag, remark: tag }

  if (raw.protocol === 'freedom') {
    return { recognizable: true, tag, protocolId: 'freedom', form: markImported({ ...common, protocolId: 'freedom', domainStrategy: raw.settings?.domainStrategy || 'AsIs' }), raw }
  }
  if (raw.protocol === 'blackhole') {
    return { recognizable: true, tag, protocolId: 'blackhole', form: markImported({ ...common, protocolId: 'blackhole' }), raw }
  }

  if (raw.protocol === 'socks' || raw.protocol === 'http') {
    const server = first(raw.settings?.servers) || {}
    const user = first(server.users) || {}
    const protocolId = raw.protocol === 'socks' ? 'socks' : 'http'
    const form = markImported({
      ...defaultOutboundForm(protocolId),
      ...common,
      protocolId,
      address: server.address || '',
      port: Number(server.port || 0),
      username: user.user || '',
      password: user.pass || '',
    })
    return { recognizable: true, tag, protocolId, form, raw }
  }

  if (raw.protocol === 'shadowsocks') {
    const server = first(raw.settings?.servers) || {}
    const form = markImported({
      ...defaultOutboundForm('shadowsocks'),
      ...common,
      protocolId: 'shadowsocks',
      address: server.address || '',
      port: Number(server.port || 0),
      method: server.method || raw.settings?.method || 'aes-128-gcm',
      password: server.password || raw.settings?.password || '',
    })
    return { recognizable: true, tag, protocolId: 'shadowsocks', form, raw }
  }

  if (raw.protocol === 'trojan') {
    const server = first(raw.settings?.servers) || {}
    const stream = raw.streamSettings || {}
    const form = markImported({
      ...defaultOutboundForm('trojan'),
      ...common,
      protocolId: 'trojan',
      address: server.address || '',
      port: Number(server.port || 0),
      password: server.password || '',
      network: stream.network || 'tcp',
      security: stream.security || 'tls',
      sni: stream.tlsSettings?.serverName || stream.realitySettings?.serverName || '',
      allowInsecure: Boolean(stream.tlsSettings?.allowInsecure),
      pinnedPeerCertSha256: stream.tlsSettings?.pinnedPeerCertSha256 || '',
      alpn: Array.isArray(stream.tlsSettings?.alpn) ? stream.tlsSettings.alpn.join(',') : '',
      publicKey: stream.realitySettings?.publicKey || '',
      shortId: stream.realitySettings?.shortId || '',
      fingerprint: stream.realitySettings?.fingerprint || 'chrome',
      path: stream.wsSettings?.path || '/',
      host: stream.wsSettings?.headers?.Host || '',
    })
    return { recognizable: true, tag, protocolId: 'trojan', form, raw }
  }

  if (raw.protocol === 'vless') {
    const server = first(raw.settings?.vnext) || {}
    const user = first(server.users) || {}
    const stream = raw.streamSettings || {}
    const form = markImported({
      ...defaultOutboundForm('vless'),
      ...common,
      protocolId: 'vless',
      address: server.address || '',
      port: Number(server.port || 0),
      uuid: user.id || '',
      flow: user.flow || '',
      network: stream.network || 'tcp',
      security: stream.security || 'tls',
      sni: stream.tlsSettings?.serverName || stream.realitySettings?.serverName || '',
      allowInsecure: Boolean(stream.tlsSettings?.allowInsecure),
      pinnedPeerCertSha256: stream.tlsSettings?.pinnedPeerCertSha256 || '',
      alpn: Array.isArray(stream.tlsSettings?.alpn) ? stream.tlsSettings.alpn.join(',') : '',
      publicKey: stream.realitySettings?.publicKey || '',
      shortId: stream.realitySettings?.shortId || '',
      fingerprint: stream.realitySettings?.fingerprint || 'chrome',
      path: stream.wsSettings?.path || '/',
      host: stream.wsSettings?.headers?.Host || '',
    })
    return { recognizable: true, tag, protocolId: 'vless', form, raw }
  }

  return { recognizable: false, tag, raw }
}

export function parseXrayConfig(config, meta = {}) {
  const { simpleRules, advancedRules, outboundMapping } = extractRoutingInfo(config?.routing)
  const managedInboundTags = new Set(meta?.managedInboundTags || [])
  const managedOutboundTags = new Set(meta?.managedOutboundTags || [])
  const importedInbounds = []
  const importedOutbounds = []
  const foreignInbounds = []
  const foreignOutbounds = []

  for (const inbound of Array.isArray(config?.inbounds) ? config.inbounds : []) {
    if (managedInboundTags.has(inbound?.tag)) continue
    const parsed = parseInbound(inbound, outboundMapping)
    if (parsed.recognizable) importedInbounds.push(parsed)
    else foreignInbounds.push(parsed)
  }

  for (const outbound of Array.isArray(config?.outbounds) ? config.outbounds : []) {
    if (managedOutboundTags.has(outbound?.tag)) continue
    const parsed = parseOutbound(outbound)
    if (parsed.recognizable) importedOutbounds.push(parsed)
    else foreignOutbounds.push(parsed)
  }

  return {
    importedInbounds,
    importedOutbounds,
    foreignInbounds,
    foreignOutbounds,
    simpleRules,
    advancedRules,
    outboundMapping,
  }
}
