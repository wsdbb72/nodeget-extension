import prelude from './scripts/_prelude.sh?raw'
import readState from './scripts/read_state.sh?raw'
import deploy from './scripts/deploy.sh?raw'
import control from './scripts/control.sh?raw'
import uninstall from './scripts/uninstall.sh?raw'
import installXray from './scripts/install_xray.sh?raw'
import generateRealityKeypair from './scripts/generate_reality_keypair.sh?raw'
import generateRealityPublicKey from './scripts/generate_reality_public_key.sh?raw'
import generateSelfSignedCert from './scripts/generate_self_signed_cert.sh?raw'
import readLogs from './scripts/read_logs.sh?raw'
import testOutbound from './scripts/test_outbound.sh?raw'
import fetchPeerCertHash from './scripts/fetch_peer_cert_hash.sh?raw'

function shellQuote(value) {
  return `'${String(value ?? '').replace(/'/g, `'\\''`)}'`
}

export function utf8ToBase64(value) {
  const bytes = new TextEncoder().encode(String(value ?? ''))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export function jsonToBase64(value) {
  return utf8ToBase64(JSON.stringify(value, null, 2))
}

export function assemble(env, body) {
  const exports = Object.entries(env || {})
    .map(([key, value]) => `export ${key}=${shellQuote(value)}`)
    .join('\n')
  return [prelude.trim(), exports, body.trim(), ''].filter(Boolean).join('\n\n')
}

export function buildReadStateScript() {
  return assemble({}, readState)
}

export function buildDeployScript(config, meta) {
  return assemble({
    NGP_CONFIG_B64: jsonToBase64(config),
    NGP_META_B64: jsonToBase64(meta),
  }, deploy)
}

export function buildControlScript(action) {
  return assemble({ NGP_ACTION: action }, control)
}

export function buildUninstallScript() {
  return assemble({}, uninstall)
}

export function buildInstallXrayScript() {
  return assemble({}, installXray)
}

export function buildGenerateRealityKeypairScript() {
  return assemble({}, generateRealityKeypair)
}

export function buildGenerateRealityPublicKeyScript(privateKey) {
  return assemble({ NGP_REALITY_PRIVATE_KEY: privateKey }, generateRealityPublicKey)
}

export function buildReadLogsScript(lines = 300) {
  return assemble({ NGP_LOG_LINES: lines }, readLogs)
}

export function buildGenerateSelfSignedCertScript(sni) {
  return assemble({ NGP_CERT_SNI: sni }, generateSelfSignedCert)
}

export function buildTestOutboundScript(outbound) {
  return assemble({ NGP_OUTBOUND_B64: jsonToBase64(outbound) }, testOutbound)
}

export function buildFetchPeerCertHashScript({ host, port, sni }) {
  return assemble({ NGP_TLS_HOST: host, NGP_TLS_PORT: port || 443, NGP_TLS_SNI: sni || host }, fetchPeerCertHash)
}
