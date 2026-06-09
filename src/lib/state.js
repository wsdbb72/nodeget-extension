export function parseScalars(output) {
  const scalars = {}
  for (const line of String(output || '').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (match) scalars[match[1]] = match[2]
  }
  return scalars
}

export function extractBlock(output, name) {
  const text = String(output || '')
  const start = `${name}_BEGIN`
  const end = `${name}_END`
  const startIndex = text.indexOf(start)
  if (startIndex === -1) return ''
  const contentStart = text.indexOf('\n', startIndex)
  if (contentStart === -1) return ''
  const endIndex = text.indexOf(end, contentStart + 1)
  if (endIndex === -1) return text.slice(contentStart + 1).trim()
  return text.slice(contentStart + 1, endIndex).trim()
}

function safeJsonParse(text, fallback) {
  if (!text || !text.trim()) return fallback
  try {
    return JSON.parse(text)
  } catch (error) {
    return { ...fallback, parseError: error.message, raw: text }
  }
}

export function hasCompleteBlock(output, name) {
  const text = String(output || '')
  return text.includes(`${name}_BEGIN`) && text.includes(`${name}_END`)
}

export function normalizeMeta(meta) {
  const inbounds = Array.isArray(meta?.inbounds) ? meta.inbounds : []
  const outbounds = Array.isArray(meta?.outbounds) ? meta.outbounds : []
  const inboundTags = Array.isArray(meta?.managedInboundTags)
    ? meta.managedInboundTags
    : inbounds.map((item) => item.tag).filter(Boolean)
  const outboundTags = Array.isArray(meta?.managedOutboundTags)
    ? meta.managedOutboundTags
    : outbounds.map((item) => item.tag).filter(Boolean)

  return {
    version: 1,
    managedInboundTags: inboundTags,
    managedOutboundTags: outboundTags,
    managedRouteInboundTags: Array.isArray(meta?.managedRouteInboundTags) ? meta.managedRouteInboundTags : inboundTags,
    inbounds,
    outbounds,
    parseError: meta?.parseError || '',
    missing: Boolean(meta?.missing),
  }
}

export function parseReadStateOutput(output) {
  const scalars = parseScalars(output)
  const configText = extractBlock(output, 'NGP_CONFIG')
  const metaText = extractBlock(output, 'NGP_META')

  const metaParsed = safeJsonParse(metaText, { version: 1, managedInboundTags: [], managedOutboundTags: [], inbounds: [], outbounds: [] })
  const meta = normalizeMeta(metaParsed)
  if (!metaText) meta.parseError = ''
  if (metaText && !hasCompleteBlock(output, 'NGP_META')) meta.parseError = meta.parseError || 'NGP_META block is incomplete'

  return {
    raw: output,
    scalars,
    configText,
    metaText,
    listenTcp: extractBlock(output, 'NGP_LISTEN_TCP'),
    listenUdp: extractBlock(output, 'NGP_LISTEN_UDP'),
    truncated: /Output truncated/i.test(String(output || '')),
    config: safeJsonParse(configText, { inbounds: [], outbounds: [] }),
    meta,
  }
}

export function parseDeployOutput(output) {
  return {
    raw: output,
    scalars: parseScalars(output),
    testOutput: extractBlock(output, 'NGP_TEST_OUTPUT'),
  }
}

export const parseControlOutput = parseDeployOutput
