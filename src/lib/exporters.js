import { buildShareUri } from './protocols.js'

export function normalizeHosts(hosts) {
  if (!hosts) return []
  if (typeof hosts === 'string') return hosts ? [{ kind: 'custom', value: hosts, label: '自定义' }] : []
  if (!Array.isArray(hosts)) return []
  return hosts
    .map((host) => typeof host === 'string' ? { kind: 'custom', value: host, label: '自定义' } : host)
    .filter((host) => host?.value)
}

function isIpHost(host) {
  const value = String(host || '').replace(/^\[/, '').replace(/\]$/, '')
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(value) || (/^[0-9a-f:]+$/i.test(value) && value.includes(':'))
}

export function buildUriRows(inbounds, hosts, selectedTag = null, customNames = {}) {
  const hostList = normalizeHosts(hosts)
  const entries = selectedTag ? inbounds.filter((entry) => entry.tag === selectedTag) : inbounds
  const rows = []

  for (const entry of entries) {
    for (const host of hostList) {
      const isIp = isIpHost(host.value)
      const suffix = isIp ? (host.kind === 'ipv6' ? 'v6' : 'v4') : ''
      const customName = customNames[entry.tag]?.trim()
      const uri = buildShareUri(entry, host.value, { remark: customName || undefined, remarkSuffix: suffix })
      if (uri) rows.push({ inboundTag: entry.tag, hostKind: host.kind || 'custom', hostLabel: host.label || host.kind || '', host: host.value, uri })
    }
  }

  return rows
}

export function buildUriList(inbounds, hosts, selectedTag = null, customNames = {}) {
  return buildUriRows(inbounds, hosts, selectedTag, customNames).map((row) => row.uri)
}

export function buildSubscriptionFromUris(uris) {
  const text = uris.filter(Boolean).join('\n')
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export function buildSubscription(inbounds, hosts, selectedTag = null) {
  return buildSubscriptionFromUris(buildUriList(inbounds, hosts, selectedTag))
}
