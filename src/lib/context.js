export function parseHashContext(hash = window.location.hash) {
  const text = hash.replace(/^#/, '')
  const params = new URLSearchParams(text)

  return {
    token: params.get('token') || '',
    nodeUuid: params.get('node') || '',
    theme: params.get('theme') || 'auto',
  }
}

export function resolveWsOrigin() {
  if (import.meta.env.VITE_WS_ORIGIN) return import.meta.env.VITE_WS_ORIGIN

  const { protocol, host } = window.location
  return `${protocol === 'https:' ? 'wss:' : 'ws:'}//${host}`
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme || 'auto'
}
