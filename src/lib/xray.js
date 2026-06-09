import { makeInboundTag } from './protocols.js'

export function stripInternalFields(value) {
  const cleaned = {}
  for (const [key, val] of Object.entries(value || {})) {
    if (!key.startsWith('_')) cleaned[key] = val
  }
  return cleaned
}

function cleanEntry(entry) {
  return {
    id: entry.id,
    tag: entry.tag,
    protocolId: entry.protocolId,
    form: stripInternalFields(entry.form),
  }
}

export function createEmptyConfig() {
  return {
    log: { loglevel: 'warning' },
    inbounds: [],
    outbounds: [
      { protocol: 'freedom', tag: 'direct' },
      { protocol: 'blackhole', tag: 'block' },
    ],
  }
}

export function createMeta(inbounds, outbounds = []) {
  return {
    version: 1,
    managedInboundTags: inbounds.map((item) => item.tag),
    managedOutboundTags: outbounds.map((item) => item.tag),
    managedRouteInboundTags: inbounds.map((item) => item.tag),
    inbounds: inbounds.map(cleanEntry),
    outbounds: outbounds.map(cleanEntry),
  }
}

export function normalizePanelInbounds(meta) {
  return (meta?.inbounds || []).map((item) => ({
    id: item.id || item.tag,
    tag: item.tag,
    protocolId: item.protocolId,
    form: item.form || {},
  }))
}

export function normalizePanelOutbounds(meta) {
  return (meta?.outbounds || []).map((item) => ({
    id: item.id || item.tag,
    tag: item.tag,
    protocolId: item.protocolId,
    form: item.form || {},
  }))
}

export function buildXrayInbound(entry) {
  const form = entry.form || entry
  const protocolId = entry.protocolId || form.protocolId
  const port = Number(form.port)
  const tag = form.tag || entry.tag || makeInboundTag(protocolId, port)
  const base = {
    tag,
    listen: form.listen || '0.0.0.0',
    port,
  }

  if (protocolId === 'vless-reality') {
    return {
      ...base,
      protocol: 'vless',
      settings: {
        clients: [
          {
            id: form.uuid,
            email: form.clientName || 'nodeget',
            flow: form.flow || 'xtls-rprx-vision',
          },
        ],
        decryption: 'none',
      },
      streamSettings: {
        network: 'tcp',
        security: 'reality',
        realitySettings: {
          show: false,
          dest: form.dest || `${form.sni || 'www.cloudflare.com'}:443`,
          xver: 0,
          serverNames: [form.sni || 'www.cloudflare.com'],
          privateKey: form.privateKey,
          shortIds: [form.shortId || ''],
        },
      },
      sniffing: { enabled: true, destOverride: ['http', 'tls', 'quic'] },
    }
  }

  if (protocolId === 'vmess-ws') {
    return {
      ...base,
      protocol: 'vmess',
      settings: {
        clients: [
          {
            id: form.uuid,
            alterId: 0,
            email: form.clientName || 'nodeget',
          },
        ],
      },
      streamSettings: {
        network: 'ws',
        wsSettings: {
          path: form.path || '/ws',
          headers: form.host ? { Host: form.host } : {},
        },
      },
    }
  }

  if (protocolId === 'trojan-tls') {
    return {
      ...base,
      protocol: 'trojan',
      settings: {
        clients: [{ password: form.password, email: form.clientName || 'nodeget' }],
      },
      streamSettings: {
        network: 'tcp',
        security: 'tls',
        tlsSettings: {
          serverName: form.sni || undefined,
          certificates: [
            {
              certificateFile: form.certPath,
              keyFile: form.keyPath,
            },
          ],
        },
      },
    }
  }

  if (protocolId === 'shadowsocks') {
    return {
      ...base,
      protocol: 'shadowsocks',
      settings: {
        method: form.method || 'aes-128-gcm',
        password: form.password,
        network: 'tcp,udp',
      },
    }
  }

  throw new Error(`Unsupported protocol: ${protocolId}`)
}

export function buildManagedEntry(form) {
  const cleaned = stripInternalFields(form)
  const port = Number(cleaned.port)
  const tag = cleaned.tag || makeInboundTag(cleaned.protocolId, port)
  return {
    id: cleaned.id || tag,
    tag,
    protocolId: cleaned.protocolId,
    form: { ...cleaned, port, tag, outboundTag: cleaned.outboundTag || 'direct' },
  }
}

export function buildManagedOutbound(form) {
  const cleaned = stripInternalFields(form)
  const tag = cleaned.tag || `ngp-out-${cleaned.protocolId}-${cleaned.address || cleaned.server || 'node'}`.replace(/[^a-zA-Z0-9_.-]/g, '-')
  return {
    id: cleaned.id || tag,
    tag,
    protocolId: cleaned.protocolId,
    form: { ...cleaned, tag },
  }
}

export function buildXrayOutbound(entry) {
  const form = entry.form || entry
  const protocolId = entry.protocolId || form.protocolId
  const tag = form.tag || entry.tag

  if (protocolId === 'freedom') {
    return {
      protocol: 'freedom',
      tag,
      settings: {
        domainStrategy: form.domainStrategy || 'AsIs',
      },
    }
  }
  if (protocolId === 'blackhole') return { protocol: 'blackhole', tag }

  if (protocolId === 'socks') {
    return {
      protocol: 'socks',
      tag,
      settings: {
        servers: [
          {
            address: form.address,
            port: Number(form.port),
            ...(form.username ? { users: [{ user: form.username, pass: form.password || '' }] } : {}),
          },
        ],
      },
    }
  }

  if (protocolId === 'http') {
    return {
      protocol: 'http',
      tag,
      settings: {
        servers: [
          {
            address: form.address,
            port: Number(form.port),
            ...(form.username ? { users: [{ user: form.username, pass: form.password || '' }] } : {}),
          },
        ],
      },
    }
  }

  if (protocolId === 'vless') {
    return {
      protocol: 'vless',
      tag,
      settings: {
        vnext: [
          {
            address: form.address,
            port: Number(form.port),
            users: [{ id: form.uuid, encryption: 'none', flow: form.flow || undefined }],
          },
        ],
      },
      streamSettings: buildOutboundStreamSettings(form),
    }
  }

  if (protocolId === 'trojan') {
    return {
      protocol: 'trojan',
      tag,
      settings: {
        servers: [{ address: form.address, port: Number(form.port), password: form.password }],
      },
      streamSettings: buildOutboundStreamSettings(form),
    }
  }

  if (protocolId === 'shadowsocks') {
    return {
      protocol: 'shadowsocks',
      tag,
      settings: {
        servers: [
          {
            address: form.address,
            port: Number(form.port),
            method: form.method || 'aes-128-gcm',
            password: form.password,
          },
        ],
      },
    }
  }

  throw new Error(`Unsupported outbound protocol: ${protocolId}`)
}

function buildOutboundStreamSettings(form) {
  const stream = { network: form.network || 'tcp' }
  if (form.security === 'tls') {
    stream.security = 'tls'
    stream.tlsSettings = {
      serverName: form.sni || form.address,
      ...(form.pinnedPeerCertSha256 ? { pinnedPeerCertSha256: String(form.pinnedPeerCertSha256).trim() } : {}),
      ...(form.alpn ? { alpn: String(form.alpn).split(',').map((item) => item.trim()).filter(Boolean) } : {}),
    }
  }
  if (form.security === 'reality') {
    stream.security = 'reality'
    stream.realitySettings = {
      serverName: form.sni || form.address,
      publicKey: form.publicKey,
      shortId: form.shortId || '',
      fingerprint: form.fingerprint || 'chrome',
    }
  }
  if (form.network === 'ws') {
    stream.wsSettings = { path: form.path || '/', headers: form.host ? { Host: form.host } : {} }
  }
  return stream
}

export function defaultOutbounds() {
  return [
    { id: 'direct', tag: 'direct', protocolId: 'freedom', form: { tag: 'direct', protocolId: 'freedom', remark: 'Direct', domainStrategy: 'AsIs' } },
    { id: 'block', tag: 'block', protocolId: 'blackhole', form: { tag: 'block', protocolId: 'blackhole', remark: 'Block' } },
  ]
}

export function buildXrayConfig(serverConfig, managedEntries, previousMeta, managedOutbounds = [], routingContext = {}) {
  const source = serverConfig && !serverConfig.parseError ? serverConfig : createEmptyConfig()
  const removedInboundTags = new Set(routingContext.removedInboundTags || [])
  const removedOutboundTags = new Set(routingContext.removedOutboundTags || [])
  const managedInboundTags = new Set([
    ...(previousMeta?.managedInboundTags || []),
    ...managedEntries.map((item) => item.tag),
    ...removedInboundTags,
  ])
  const managedOutboundTags = new Set([
    ...(previousMeta?.managedOutboundTags || []),
    ...managedOutbounds.map((item) => item.tag),
    ...removedOutboundTags,
  ])
  const foreignInbounds = Array.isArray(source.inbounds)
    ? source.inbounds.filter((inbound) => !managedInboundTags.has(inbound?.tag))
    : []
  const baseOutbounds = Array.isArray(source.outbounds) ? source.outbounds : []
  const foreignOutbounds = baseOutbounds.filter((outbound) => !managedOutboundTags.has(outbound?.tag))
  const managedOutboundObjects = managedOutbounds.map(buildXrayOutbound)
  const neededBuiltin = defaultOutbounds()
    .map(buildXrayOutbound)
    .filter((outbound) => !foreignOutbounds.some((item) => item.tag === outbound.tag) && !managedOutboundObjects.some((item) => item.tag === outbound.tag))
  const routing = mergeRouting(source.routing, previousMeta, managedEntries, routingContext)
  const config = {
    ...createEmptyConfig(),
    ...source,
    inbounds: [
      ...foreignInbounds,
      ...managedEntries.map(buildXrayInbound),
    ],
    outbounds: [
      ...foreignOutbounds,
      ...neededBuiltin,
      ...managedOutboundObjects,
    ],
    routing,
  }

  if (!Array.isArray(config.outbounds) || config.outbounds.length === 0) {
    config.outbounds = createEmptyConfig().outbounds
  }

  return config
}

function mergeRouting(sourceRouting, previousMeta, managedEntries, routingContext = {}) {
  const managedRouteTags = new Set([
    ...(previousMeta?.managedRouteInboundTags || previousMeta?.managedInboundTags || []),
    ...managedEntries.map((item) => item.tag),
    ...(routingContext.removedInboundTags || []),
  ])
  const base = sourceRouting && typeof sourceRouting === 'object' ? sourceRouting : {}
  const rules = Array.isArray(base.rules) ? base.rules : []
  const contextRules = [...(routingContext.advancedRules || []), ...(routingContext.simpleRules || [])]
  const sourceRules = contextRules.length ? contextRules : rules
  const foreignRules = sourceRules.filter((rule) => {
    const tags = Array.isArray(rule?.inboundTag) ? rule.inboundTag : rule?.inboundTag ? [rule.inboundTag] : []
    return !tags.some((tag) => managedRouteTags.has(tag))
  })
  const managedRules = managedEntries
    .filter((entry) => entry.form?.outboundTag)
    .map((entry) => ({
      type: 'field',
      inboundTag: [entry.tag],
      outboundTag: entry.form.outboundTag,
    }))

  return { ...base, rules: [...managedRules, ...foreignRules] }
}

export function validateForm(form) {
  const errors = []
  const port = Number(form.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push('端口必须是 1-65535 的整数')
  if (!form.tag) errors.push('入站 tag 不能为空')
  if (form.tag && !/^[a-zA-Z0-9_.-]+$/.test(form.tag)) errors.push('入站 tag 只能包含字母、数字、下划线、点和横线')

  if (form.protocolId === 'vless-reality') {
    if (!form.uuid) errors.push('VLESS UUID 不能为空')
    if (!form.privateKey) errors.push('REALITY private key 不能为空，请先生成密钥')
    if (!form.publicKey) errors.push('REALITY public key 不能为空，请生成密钥或根据 Private Key 推导')
    if (!form.sni) errors.push('REALITY SNI 不能为空')
    if (!form.dest) errors.push('REALITY dest 不能为空')
  }

  if (form.protocolId === 'vmess-ws' && !form.uuid) errors.push('VMess UUID 不能为空')
  if (form.protocolId === 'trojan-tls') {
    if (!form.password) errors.push('Trojan 密码不能为空')
    if (!form.certPath || !form.keyPath) errors.push('Trojan TLS 证书和私钥路径不能为空')
  }
  if (form.protocolId === 'shadowsocks') {
    if (!form.method) errors.push('Shadowsocks 加密方法不能为空')
    if (!form.password) errors.push('Shadowsocks 密码不能为空')
  }

  return errors
}

export function validateFormWarnings(form) {
  const warnings = []
  if (form.protocolId === 'vless-reality' && Number(form.port) !== 443) {
    warnings.push('REALITY 监听非 443 端口可能被干扰；如客户端 TCPing 正常但无法握手，请优先使用 443。')
  }
  return warnings
}

export function validateOutboundForm(form) {
  const errors = []
  if (!form.tag) errors.push('出站 tag 不能为空')
  if (!/^[a-zA-Z0-9_.-]+$/.test(form.tag || '')) errors.push('出站 tag 只能包含字母、数字、下划线、点和横线')

  if (form.protocolId !== 'freedom' && form.protocolId !== 'blackhole') {
    if (!form.address) errors.push('中转服务器地址不能为空')
    const port = Number(form.port)
    if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push('中转端口必须是 1-65535 的整数')
  }

  if (form.protocolId === 'vless' && !form.uuid) errors.push('VLESS 出站 UUID 不能为空')
  if ((form.protocolId === 'trojan' || form.protocolId === 'shadowsocks') && !form.password) errors.push('出站密码不能为空')
  if (form.protocolId === 'shadowsocks' && !form.method) errors.push('Shadowsocks 出站加密方法不能为空')

  return errors
}
