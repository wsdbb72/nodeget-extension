import { buildControlScript, buildDeployScript, buildFetchPeerCertHashScript, buildGenerateRealityKeypairScript, buildGenerateRealityPublicKeyScript, buildGenerateSelfSignedCertScript, buildInstallXrayScript, buildReadLogsScript, buildReadStateScript, buildTestOutboundScript, buildUninstallScript } from './scripts.js'
import { extractBlock, parseControlOutput, parseDeployOutput, parseReadStateOutput } from './state.js'

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('aborted', 'AbortError'))
      return
    }
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new DOMException('aborted', 'AbortError'))
    }, { once: true })
  })
}

function stripTruncation(output) {
  return String(output || '')
    .split(/\r?\n/)
    .filter((line) => !/Output truncated/i.test(line))
    .join('\n')
}

function pickTaskId(result) {
  return result?.id || result?.task_id || result?.taskId || result?.data?.id
}

function findExecuteRecord(queryResult, taskId) {
  const candidates = [
    queryResult?.records,
    queryResult?.data,
    queryResult?.list,
    queryResult?.items,
    queryResult?.task_data,
    Array.isArray(queryResult) ? queryResult : null,
  ].find(Array.isArray)
  if (!candidates) return queryResult?.task_event_result ? queryResult : null
  return candidates.find((item) => String(item.task_id || item.id || item.taskId) === String(taskId)) || candidates[0]
}

function getExecuteOutput(record) {
  return stripTruncation(record?.task_event_result?.execute || record?.result?.execute || record?.output || '')
}

export class ExecuteTaskError extends Error {
  constructor(message, { output = '', record = null } = {}) {
    super(message)
    this.name = 'ExecuteTaskError'
    this.output = output
    this.record = record
  }
}

export async function listNodeUuids(client, token) {
  const result = await client.rpc('nodeget-server_list_all_agent_uuid', { token })
  return Array.isArray(result?.uuids) ? result.uuids : []
}

export async function listNodeNames(client, token, uuids) {
  if (!uuids.length) return {}
  const rows = await client.rpc('kv_get_multi_value', {
    token,
    namespace_key: uuids.map((uuid) => ({ namespace: uuid, key: 'metadata_name' })),
  })
  const names = {}

  for (const row of Array.isArray(rows) ? rows : []) {
    if (row?.namespace && row?.key === 'metadata_name' && row.value) {
      names[row.namespace] = String(row.value)
    }
  }

  return names
}

export async function runExecuteTask(client, token, targetUuid, command, args, options = {}) {
  const {
    timeoutMs = 120000,
    pollIntervalMs = 1200,
    signal,
  } = options

  const created = await client.rpc('task_create_task', {
    token,
    target_uuid: targetUuid,
    task_type: { execute: { cmd: command, args } },
  }, 15000)

  const taskId = pickTaskId(created)
  if (!taskId) throw new Error('task_create_task did not return a task id')

  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError')

    const result = await client.rpc('task_query', {
      token,
      task_data_query: { condition: [{ task_id: taskId }, { type: 'execute' }] },
    }, 15000).catch(async (error) => {
      if (!/method|not found|unknown/i.test(error.message)) throw error
      return client.rpc('task_data_query', {
        token,
        task_data_query: { condition: [{ task_id: taskId }, { type: 'execute' }] },
      }, 15000)
    })

    const record = findExecuteRecord(result, taskId)
    if (record?.success === true || record?.status === 'success' || record?.state === 'success') {
      return getExecuteOutput(record)
    }
    if (record?.success === false || record?.status === 'failed' || record?.state === 'failed') {
      const output = getExecuteOutput(record)
      throw new ExecuteTaskError(record?.error_message || record?.error || record?.message || `execute task failed: ${command}`, { output, record })
    }

    await sleep(pollIntervalMs, signal)
  }

  throw new ExecuteTaskError(`execute timeout: ${command}`, { output: '' })
}

async function runShell(client, token, uuid, script, options) {
  return runExecuteTask(client, token, uuid, 'bash', ['-lc', script], options)
}

export async function readNodeState(client, token, uuid, options) {
  const output = await runShell(client, token, uuid, buildReadStateScript(), { timeoutMs: 60000, ...options })
  return parseReadStateOutput(output)
}

export async function deployNodeState(client, token, uuid, config, meta, options) {
  const output = await runShell(client, token, uuid, buildDeployScript(config, meta), { timeoutMs: 360000, ...options })
  return parseDeployOutput(output)
}

export async function controlXrayService(client, token, uuid, action, options) {
  const output = await runShell(client, token, uuid, buildControlScript(action), { timeoutMs: 120000, ...options })
  return parseControlOutput(output)
}

export async function uninstallXray(client, token, uuid, options) {
  const output = await runShell(client, token, uuid, buildUninstallScript(), { timeoutMs: 120000, ...options })
  return parseDeployOutput(output)
}

export async function installXray(client, token, uuid, options) {
  const output = await runShell(client, token, uuid, buildInstallXrayScript(), { timeoutMs: 360000, ...options })
  return parseDeployOutput(output)
}

export async function generateRealityKeypair(client, token, uuid, options) {
  const output = await runShell(client, token, uuid, buildGenerateRealityKeypairScript(), { timeoutMs: 60000, ...options })
  const parsed = parseControlOutput(output)
  return {
    privateKey: parsed.scalars.NGP_REALITY_PRIVATE_KEY || parsed.scalars.NGP_REALITY_PRIVATE || '',
    publicKey: parsed.scalars.NGP_REALITY_PUBLIC_KEY || parsed.scalars.NGP_REALITY_PUBLIC || '',
    raw: output,
  }
}

export async function generateRealityPublicKey(client, token, uuid, privateKey, options) {
  const output = await runShell(client, token, uuid, buildGenerateRealityPublicKeyScript(privateKey), { timeoutMs: 60000, ...options })
  const parsed = parseControlOutput(output)
  return {
    privateKey: parsed.scalars.NGP_REALITY_PRIVATE_KEY || privateKey,
    publicKey: parsed.scalars.NGP_REALITY_PUBLIC_KEY || '',
    raw: output,
  }
}

export async function generateSelfSignedCert(client, token, uuid, sni, options) {
  const output = await runShell(client, token, uuid, buildGenerateSelfSignedCertScript(sni), { timeoutMs: 60000, ...options })
  const parsed = parseControlOutput(output)
  return {
    certPath: parsed.scalars.NGP_CERT_FILE || '',
    keyPath: parsed.scalars.NGP_KEY_FILE || '',
    sni: parsed.scalars.NGP_CERT_SNI || sni,
    raw: output,
  }
}

export async function fetchPeerCertHash(client, token, uuid, params, options) {
  const output = await runShell(client, token, uuid, buildFetchPeerCertHashScript(params), { timeoutMs: 60000, ...options })
  const parsed = parseControlOutput(output)
  return {
    hash: parsed.scalars.NGP_TLS_PEER_CERT_SHA256 || '',
    subject: parsed.scalars.NGP_TLS_PEER_CERT_SUBJECT || '',
    issuer: parsed.scalars.NGP_TLS_PEER_CERT_ISSUER || '',
    notAfter: parsed.scalars.NGP_TLS_PEER_CERT_NOT_AFTER || '',
    raw: output,
  }
}

export async function testOutboundConnectivity(client, token, uuid, outbound, options) {
  const output = await runShell(client, token, uuid, buildTestOutboundScript(outbound), { timeoutMs: 90000, ...options })
  const parsed = parseControlOutput(output)
  return {
    ok: parsed.scalars.NGP_OUTBOUND_TEST === 'ok',
    ip: parsed.scalars.NGP_OUTBOUND_TEST_IP || '',
    seconds: parsed.scalars.NGP_OUTBOUND_TEST_SECONDS || '',
    testOutput: extractBlock(output, 'NGP_OUTBOUND_TEST_OUTPUT'),
    xrayLog: extractBlock(output, 'NGP_XRAY_TEST_LOG'),
    raw: output,
  }
}

export async function readXrayLogs(client, token, uuid, lines = 300, options) {
  const output = await runShell(client, token, uuid, buildReadLogsScript(lines), { timeoutMs: 60000, ...options })
  return {
    raw: output,
    log: extractBlock(output, 'NGP_XRAY_LOG'),
    errors: extractBlock(output, 'NGP_XRAY_LOG_ERRORS'),
  }
}
