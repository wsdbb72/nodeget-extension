import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { applyTheme, parseHashContext, resolveWsOrigin } from '../lib/context.js'
import { WsRpcClient } from '../lib/wsRpcClient.js'
import { controlXrayService, deployNodeState, fetchPeerCertHash, generateRealityKeypair, generateSelfSignedCert, installXray, listNodeNames, listNodeUuids, readNodeState, readXrayLogs, testOutboundConnectivity, uninstallXray } from '../lib/nodeget.js'
import { buildManagedEntry, buildManagedOutbound, buildXrayConfig, buildXrayOutbound, createMeta, defaultOutbounds, normalizePanelInbounds, normalizePanelOutbounds, stripInternalFields, validateForm, validateOutboundForm } from '../lib/xray.js'
import { defaultForm, defaultOutboundForm } from '../lib/protocols.js'
import { parseOutboundShareLink } from '../lib/outboundLinkParser.js'
import { analyzeXrayConfigWithAi, normalizeXrayConfigWithAi } from '../lib/aiNormalize.js'
import { deriveRealityPublicKey as deriveRealityPublicKeyLocal } from '../lib/reality.js'
import { parseXrayConfig } from '../lib/xrayParser.js'

export function useXrayPanel() {
  const context = ref(parseHashContext())
  const client = shallowRef(null)
  const nodes = ref([])
  const selectedUuid = ref(context.value.nodeUuid)
  const loading = ref(false)
  const error = ref('')
  const logs = ref([])
  const xrayLogs = ref({ log: '', errors: '', raw: '' })
  const xrayLogLines = ref(300)
  const state = ref(null)
  const parsedConfig = ref(null)
  const importableInbounds = ref([])
  const importableOutbounds = ref([])
  const foreignInbounds = ref([])
  const foreignOutbounds = ref([])
  const advancedRules = ref([])
  const simpleRules = ref([])
  const inbounds = ref([])
  const outbounds = ref(defaultOutbounds())
  const removedInboundTags = ref([])
  const removedOutboundTags = ref([])
  const outboundTestResults = ref({})
  const activeForm = ref(defaultForm('vless-reality'))
  const activeOutboundForm = ref(defaultOutboundForm('socks'))
  const hostOverride = ref('')
  const savedAiSettings = (() => {
    try { return JSON.parse(localStorage.getItem('nodeget-xray-panel:ai-settings') || '{}') } catch { return {} }
  })()
  const aiSettings = ref({ baseUrl: savedAiSettings.baseUrl || '', apiKey: savedAiSettings.apiKey || '', model: savedAiSettings.model || '' })
  const aiPreview = ref(null)
  const aiAnalysis = ref(null)
  const pendingAbort = ref(null)

  const selectedNode = computed(() => nodes.value.find((node) => node.uuid === selectedUuid.value))
  const canUseRemote = computed(() => Boolean(context.value.token && selectedUuid.value && client.value))
  const summary = computed(() => state.value?.scalars || {})
  const publicIpv4 = computed(() => state.value?.scalars?.NGP_PUBLIC_IPV4 || '')
  const publicIpv6 = computed(() => state.value?.scalars?.NGP_PUBLIC_IPV6 || '')
  const effectiveHosts = computed(() => {
    const override = hostOverride.value.trim()
    if (override) return [{ kind: 'custom', value: override, label: '自定义' }]
    const hosts = []
    if (publicIpv4.value) hosts.push({ kind: 'ipv4', value: publicIpv4.value, label: 'IPv4' })
    if (publicIpv6.value) hosts.push({ kind: 'ipv6', value: publicIpv6.value, label: 'IPv6' })
    return hosts
  })
  const directDomainStrategy = computed({
    get() { return outbounds.value.find((item) => item.tag === 'direct')?.form?.domainStrategy || 'AsIs' },
    set(value) {
      const index = outbounds.value.findIndex((item) => item.tag === 'direct')
      const direct = { id: 'direct', tag: 'direct', protocolId: 'freedom', form: { tag: 'direct', protocolId: 'freedom', remark: 'Direct', domainStrategy: value } }
      if (index >= 0) outbounds.value.splice(index, 1, { ...outbounds.value[index], form: { ...outbounds.value[index].form, domainStrategy: value } })
      else outbounds.value.unshift(direct)
    },
  })
  const inboundRoutingMap = computed(() => Object.fromEntries(inbounds.value.map((entry) => [entry.tag, entry.form?.outboundTag || 'direct'])))
  const listenInfo = computed(() => {
    const text = `${state.value?.listenTcp || ''}\n${state.value?.listenUdp || ''}`
    return Object.fromEntries(inbounds.value.map((entry) => {
      const port = String(entry.form?.port || '')
      return [entry.tag, port ? new RegExp(`[:.]${port}\\b`).test(text) : false]
    }))
  })
  const outboundUsage = computed(() => {
    const usage = {}
    for (const entry of inbounds.value) {
      const tag = entry.form?.outboundTag || 'direct'
      if (!usage[tag]) usage[tag] = []
      usage[tag].push(entry.tag)
    }
    return usage
  })

  function log(kind, text, raw) {
    logs.value.unshift({ id: `${Date.now()}-${Math.random()}`, ts: new Date().toLocaleString(), kind, text, raw })
    logs.value = logs.value.slice(0, 80)
  }

  function logError(text, err) {
    const remoteOutput = err?.output || err?.raw || ''
    const detail = remoteOutput ? `${err.message}\n\n--- 远端输出 ---\n${remoteOutput}` : err.message
    log('error', text, detail)
  }

  function newAbortController() {
    pendingAbort.value?.abort()
    const controller = new AbortController()
    pendingAbort.value = controller
    return controller
  }

  function init() {
    applyTheme(context.value.theme)
    client.value = new WsRpcClient(resolveWsOrigin())
    window.addEventListener('hashchange', handleHashChange)
    window.addEventListener('message', handleMessage)
  }

  function handleHashChange() {
    context.value = parseHashContext()
    applyTheme(context.value.theme)
    if (context.value.nodeUuid) selectedUuid.value = context.value.nodeUuid
  }

  function handleMessage(event) {
    if (event.data?.type === 'theme-change') applyTheme(event.data.theme)
  }

  async function refreshNodes() {
    if (!context.value.token) {
      error.value = '缺少 NodeGet token：请从 Dashboard 扩展入口打开。'
      return
    }
    loading.value = true
    error.value = ''
    try {
      const uuids = await listNodeUuids(client.value, context.value.token)
      const names = await listNodeNames(client.value, context.value.token, uuids)
      nodes.value = uuids.map((uuid) => ({ uuid, name: names[uuid] || uuid.slice(0, 8) }))
      if (!selectedUuid.value && nodes.value[0]) selectedUuid.value = nodes.value[0].uuid
      log('ok', `已加载 ${nodes.value.length} 个节点`)
    } catch (err) {
      error.value = err.message
      logError('加载节点失败', err)
    } finally {
      loading.value = false
    }
  }

  async function refreshState() {
    if (!canUseRemote.value) return
    loading.value = true
    error.value = ''
    const controller = newAbortController()
    try {
      const next = await readNodeState(client.value, context.value.token, selectedUuid.value, { signal: controller.signal })
      state.value = next
      const parsed = parseXrayConfig(next.config, next.meta)
      parsedConfig.value = parsed
      importableInbounds.value = parsed.importedInbounds
      importableOutbounds.value = parsed.importedOutbounds.filter((item) => item.tag !== 'direct' && item.tag !== 'block')
      foreignInbounds.value = parsed.foreignInbounds
      foreignOutbounds.value = parsed.foreignOutbounds
      advancedRules.value = parsed.advancedRules
      simpleRules.value = parsed.simpleRules
      if (next.meta.parseError || next.truncated) {
        error.value = `远端 meta 读取异常，已保留当前暂存状态：${next.meta.parseError || '输出被截断'}`
        log('warn', '远端 meta 读取异常，保留当前暂存状态', next.raw)
      } else {
        const remoteInbounds = normalizePanelInbounds(next.meta)
        const remoteOutbounds = normalizePanelOutbounds(next.meta)
        const remoteInboundKeys = new Set(remoteInbounds.map((item) => item.id || item.tag))
        const remoteOutboundKeys = new Set(remoteOutbounds.map((item) => item.id || item.tag))
        const stagedInbounds = inbounds.value.filter((item) => !remoteInboundKeys.has(item.id || item.tag))
        const stagedOutbounds = outbounds.value.filter((item) => !remoteOutboundKeys.has(item.id || item.tag))
        inbounds.value = [...remoteInbounds, ...stagedInbounds]
        outbounds.value = remoteOutbounds.length ? [...remoteOutbounds, ...stagedOutbounds.filter((item) => item.tag !== 'direct' && item.tag !== 'block')] : outbounds.value
        if (!outbounds.value.some((item) => item.tag === 'direct')) outbounds.value.unshift(defaultOutbounds()[0])
        if (!outbounds.value.some((item) => item.tag === 'block')) outbounds.value.push(defaultOutbounds()[1])
        log('ok', '读取节点状态成功', next.raw)
      }
    } catch (err) {
      error.value = err.message
      logError('读取节点状态失败', err)
    } finally {
      loading.value = false
    }
  }

  function selectNode(uuid) {
    if (uuid === selectedUuid.value) return
    selectedUuid.value = uuid
    state.value = null
    parsedConfig.value = null
    importableInbounds.value = []
    importableOutbounds.value = []
    foreignInbounds.value = []
    foreignOutbounds.value = []
    advancedRules.value = []
    simpleRules.value = []
    removedInboundTags.value = []
    removedOutboundTags.value = []
    hostOverride.value = ''
    inbounds.value = []
    outbounds.value = defaultOutbounds()
    refreshState()
  }

  function editInbound(entry) {
    activeForm.value = { ...entry.form, id: entry.id, tag: entry.tag, protocolId: entry.protocolId }
  }

  function addProtocol(protocolId) {
    activeForm.value = defaultForm(protocolId)
  }

  function saveActiveForm() {
    const errors = validateForm(activeForm.value)
    if (errors.length) {
      error.value = errors.join('；')
      return false
    }

    const entry = buildManagedEntry(activeForm.value)
    const index = inbounds.value.findIndex((item) => item.id === entry.id || item.tag === entry.tag)
    if (index >= 0) {
      const oldTag = inbounds.value[index].tag
      if (oldTag && oldTag !== entry.tag && !removedInboundTags.value.includes(oldTag)) removedInboundTags.value.push(oldTag)
      inbounds.value.splice(index, 1, entry)
    } else {
      inbounds.value.push(entry)
    }
    removedInboundTags.value = removedInboundTags.value.filter((tag) => tag !== entry.tag)
    activeForm.value = { ...entry.form }
    log('ok', `已暂存入站 ${entry.tag}`)
    return true
  }

  function deleteInbound(tag) {
    inbounds.value = inbounds.value.filter((item) => item.tag !== tag)
    if (tag && !removedInboundTags.value.includes(tag)) removedInboundTags.value.push(tag)
    log('ok', `已删除暂存入站 ${tag}，点击部署配置后会从远端移除`)
  }

  function addOutbound(protocolId) {
    activeOutboundForm.value = defaultOutboundForm(protocolId)
  }

  function importOutboundFromLink(link) {
    try {
      activeOutboundForm.value = parseOutboundShareLink(link)
      log('ok', `已从节点链接识别出站：${activeOutboundForm.value.tag}`)
      return true
    } catch (err) {
      error.value = err.message
      logError('识别出站节点链接失败', err)
      return false
    }
  }

  function editOutbound(entry) {
    activeOutboundForm.value = { ...entry.form, id: entry.id, tag: entry.tag, protocolId: entry.protocolId }
  }

  function saveOutboundForm() {
    const errors = validateOutboundForm(activeOutboundForm.value)
    if (errors.length) {
      error.value = errors.join('；')
      return false
    }
    const entry = buildManagedOutbound(activeOutboundForm.value)
    const index = outbounds.value.findIndex((item) => item.id === entry.id || item.tag === entry.tag)
    if (index >= 0) {
      const oldTag = outbounds.value[index].tag
      if (oldTag && oldTag !== entry.tag && !removedOutboundTags.value.includes(oldTag)) removedOutboundTags.value.push(oldTag)
      outbounds.value.splice(index, 1, entry)
    } else {
      outbounds.value.push(entry)
    }
    removedOutboundTags.value = removedOutboundTags.value.filter((tag) => tag !== entry.tag)
    activeOutboundForm.value = { ...entry.form }
    log('ok', `已保存出站 ${entry.tag}`)
    return true
  }

  function deleteOutbound(tag) {
    if (tag === 'direct' || tag === 'block') return
    outbounds.value = outbounds.value.filter((item) => item.tag !== tag)
    if (tag && !removedOutboundTags.value.includes(tag)) removedOutboundTags.value.push(tag)
    inbounds.value = inbounds.value.map((item) => item.form?.outboundTag === tag
      ? { ...item, form: { ...item.form, outboundTag: 'direct' } }
      : item)
    log('ok', `已删除出站 ${tag}，点击部署配置后会从远端移除`)
  }

  async function fillPinnedPeerCert(entry = null) {
    if (!canUseRemote.value) return
    const form = entry?.form || activeOutboundForm.value
    if (!form.address) {
      error.value = '请先填写目标代理地址'
      return
    }
    loading.value = true
    try {
      const result = await fetchPeerCertHash(client.value, context.value.token, selectedUuid.value, {
        host: form.address,
        port: form.port || 443,
        sni: form.sni || form.address,
      })
      if (entry?.form) {
        entry.form.pinnedPeerCertSha256 = result.hash
        activeOutboundForm.value = { ...entry.form, id: entry.id, tag: entry.tag, protocolId: entry.protocolId }
      } else {
        activeOutboundForm.value.pinnedPeerCertSha256 = result.hash
      }
      log('ok', `已获取 ${form.address}:${form.port || 443} 证书指纹`, `${result.hash}\n${result.subject}\n${result.issuer}\n${result.notAfter}`)
    } catch (err) {
      error.value = err.message
      logError('获取目标证书指纹失败', err)
    } finally {
      loading.value = false
    }
  }

  async function testOutbound(entry) {
    if (!canUseRemote.value) return
    if (entry.tag === 'direct' || entry.tag === 'block') {
      outboundTestResults.value = { ...outboundTestResults.value, [entry.tag]: { ok: false, message: '内置 direct/block 不需要测试' } }
      return
    }
    loading.value = true
    try {
      const outbound = buildXrayOutbound(entry)
      const result = await testOutboundConnectivity(client.value, context.value.token, selectedUuid.value, outbound)
      outboundTestResults.value = { ...outboundTestResults.value, [entry.tag]: result }
      log(result.ok ? 'ok' : 'error', `出站 ${entry.tag} 连通性测试${result.ok ? '成功' : '失败'}`, result.raw)
    } catch (err) {
      outboundTestResults.value = { ...outboundTestResults.value, [entry.tag]: { ok: false, message: err.message, raw: err.output || err.message } }
      error.value = err.message
      logError(`出站 ${entry.tag} 连通性测试失败`, err)
    } finally {
      loading.value = false
    }
  }

  function importExistingInbound(item) {
    const entry = buildManagedEntry(item.form)
    if (!outbounds.value.some((outbound) => outbound.tag === entry.form.outboundTag)) entry.form.outboundTag = 'direct'
    const index = inbounds.value.findIndex((current) => current.tag === entry.tag)
    if (index >= 0) inbounds.value.splice(index, 1, entry)
    else inbounds.value.push(entry)
    importableInbounds.value = importableInbounds.value.filter((candidate) => candidate.tag !== item.tag)
    log('ok', `已导入现有入站 ${entry.tag}`)
  }

  function importExistingOutbound(item) {
    const entry = buildManagedOutbound(item.form)
    const index = outbounds.value.findIndex((current) => current.tag === entry.tag)
    if (index >= 0) outbounds.value.splice(index, 1, entry)
    else outbounds.value.push(entry)
    importableOutbounds.value = importableOutbounds.value.filter((candidate) => candidate.tag !== item.tag)
    log('ok', `已导入现有出站 ${entry.tag}`)
  }

  function importAllExisting() {
    for (const item of [...importableOutbounds.value]) importExistingOutbound(item)
    for (const item of [...importableInbounds.value]) importExistingInbound(item)
  }

  function knownInboundTags() {
    return [
      ...inbounds.value.map((item) => item.tag),
      ...importableInbounds.value.map((item) => item.tag),
      ...(state.value?.config?.inbounds || []).map((item) => item.tag),
    ].filter(Boolean)
  }

  function knownOutboundTags() {
    return [
      ...outbounds.value.map((item) => item.tag),
      ...importableOutbounds.value.map((item) => item.tag),
      ...(state.value?.config?.outbounds || []).map((item) => item.tag),
    ].filter(Boolean)
  }

  function nextCloneTag(tag, tags) {
    const base = `${tag || 'item'}-clone`
    const set = new Set(tags)
    if (!set.has(base)) return base
    let index = 2
    while (set.has(`${base}-${index}`)) index += 1
    return `${base}-${index}`
  }

  function nextAvailablePort(port) {
    const used = new Set([
      ...inbounds.value.map((item) => Number(item.form?.port)),
      ...importableInbounds.value.map((item) => Number(item.form?.port)),
      ...(state.value?.config?.inbounds || []).map((item) => Number(item.port)),
    ].filter(Boolean))
    let next = Number(port) || 10000
    for (let i = 0; i < 500; i += 1) {
      next += i === 0 ? 1 : 1
      if (next > 65535) next = 10000
      if (!used.has(next)) return next
    }
    return Number(port) || 10000
  }

  async function cloneInbound(item, { stage = false } = {}) {
    const source = item.form ? item : { form: item }
    const cleanForm = stripInternalFields(source.form)
    const tag = nextCloneTag(source.tag || cleanForm.tag || 'inbound', knownInboundTags())
    const port = nextAvailablePort(cleanForm.port)
    activeForm.value = {
      ...cleanForm,
      id: crypto.randomUUID?.() || `${Date.now()}`,
      tag,
      port,
      remark: `${cleanForm.remark || source.tag || 'inbound'} 副本`,
      _pendingSave: !stage,
    }
    if (activeForm.value.protocolId === 'vless-reality' && activeForm.value.privateKey && !activeForm.value.publicKey) {
      await deriveRealityPublicKey()
    }
    if (stage) saveActiveForm()
    log('ok', `已克隆入站：${tag}，端口 ${port}${stage ? '，已暂存' : '，修改后点击保存到暂存'}`)
  }

  function cloneOutbound(item, { stage = false } = {}) {
    const source = item.form ? item : { form: item }
    const cleanForm = stripInternalFields(source.form)
    const tag = nextCloneTag(source.tag || cleanForm.tag || 'outbound', knownOutboundTags())
    activeOutboundForm.value = {
      ...cleanForm,
      id: crypto.randomUUID?.() || `${Date.now()}`,
      tag,
      remark: `${cleanForm.remark || source.tag || 'outbound'} 副本`,
      _pendingSave: !stage,
    }
    if (stage) saveOutboundForm()
    log('ok', `已克隆出站：${tag}${stage ? '，已暂存' : '，修改后点击保存出站'}`)
  }

  function cloneAndStageInbound(item) {
    cloneInbound(item, { stage: true })
  }

  function cloneAndStageOutbound(item) {
    cloneOutbound(item, { stage: true })
  }

  function setInboundOutbound(inboundTag, outboundTag) {
    inbounds.value = inbounds.value.map((item) => item.tag === inboundTag
      ? { ...item, form: { ...item.form, outboundTag } }
      : item)
  }

  function saveInboundRoute(inboundTag, outboundTag) {
    setInboundOutbound(inboundTag, outboundTag)
    log('ok', `已暂存路由映射 ${inboundTag} → ${outboundTag}，点击部署配置后生效`)
  }

  function deriveRealityPublicKey() {
    if (!activeForm.value.privateKey) {
      error.value = '请先填写 REALITY Private Key'
      return
    }
    try {
      const publicKey = deriveRealityPublicKeyLocal(activeForm.value.privateKey)
      activeForm.value.publicKey = publicKey
      log('ok', '已根据 REALITY Private Key 本地推导 Public Key', publicKey)
    } catch (err) {
      error.value = err.message
      logError('推导 REALITY Public Key 失败', err)
    }
  }

  async function generateTrojanCert() {
    if (!canUseRemote.value) return
    const sni = activeForm.value.sni || activeForm.value.host || ''
    if (!sni) {
      error.value = '请先填写 Trojan 入站 SNI'
      return
    }
    loading.value = true
    try {
      const result = await generateSelfSignedCert(client.value, context.value.token, selectedUuid.value, sni)
      activeForm.value.certPath = result.certPath
      activeForm.value.keyPath = result.keyPath
      activeForm.value.sni = result.sni
      log('ok', `已为 ${result.sni} 生成自签名证书`, result.raw)
    } catch (err) {
      error.value = err.message
      logError('生成自签名证书失败', err)
    } finally {
      loading.value = false
    }
  }

  async function generateReality() {
    if (!canUseRemote.value) return
    loading.value = true
    try {
      const result = await generateRealityKeypair(client.value, context.value.token, selectedUuid.value)
      activeForm.value.privateKey = result.privateKey
      activeForm.value.publicKey = result.publicKey
      log('ok', 'REALITY 密钥生成成功', result.raw)
    } catch (err) {
      error.value = err.message
      logError('REALITY 密钥生成失败', err)
    } finally {
      loading.value = false
    }
  }

  async function deploy() {
    if (!canUseRemote.value) return
    const stagedInbounds = inbounds.value.slice()
    const stagedOutbounds = outbounds.value.slice()
    if (!state.value) {
      await refreshState()
      inbounds.value = stagedInbounds
      outbounds.value = stagedOutbounds
    }
    loading.value = true
    error.value = ''
    const controller = newAbortController()
    try {
      const meta = createMeta(inbounds.value, outbounds.value)
      const config = buildXrayConfig(state.value?.config, inbounds.value, state.value?.meta, outbounds.value, { advancedRules: advancedRules.value, simpleRules: simpleRules.value, removedInboundTags: removedInboundTags.value, removedOutboundTags: removedOutboundTags.value })
      const result = await deployNodeState(client.value, context.value.token, selectedUuid.value, config, meta, { signal: controller.signal })
      removedInboundTags.value = []
      removedOutboundTags.value = []
      log('ok', '部署成功', result.raw)
      await refreshState()
    } catch (err) {
      error.value = err.message
      logError('部署失败', err)
    } finally {
      loading.value = false
    }
  }

  async function control(action) {
    if (!canUseRemote.value) return
    loading.value = true
    try {
      const result = await controlXrayService(client.value, context.value.token, selectedUuid.value, action)
      log('ok', `${action} 执行完成`, result.raw)
      await refreshState()
    } catch (err) {
      error.value = err.message
      logError(`${action} 执行失败`, err)
    } finally {
      loading.value = false
    }
  }

  function saveAiSettings() {
    localStorage.setItem('nodeget-xray-panel:ai-settings', JSON.stringify(aiSettings.value))
    log('ok', 'AI 模型配置已保存，所有节点共用这一份配置')
  }

  function ensureAiSettings() {
    if (!aiSettings.value.baseUrl || !aiSettings.value.model) {
      error.value = '请填写 AI Base URL 和模型名称'
      return false
    }
    saveAiSettings()
    return true
  }

  async function analyzeConfigWithAi() {
    if (!state.value?.config || !ensureAiSettings()) return
    loading.value = true
    try {
      const result = await analyzeXrayConfigWithAi({ ...aiSettings.value, config: state.value.config })
      aiAnalysis.value = result
      log('ok', 'AI 已完成现有配置分析', result.text)
    } catch (err) {
      error.value = err.message
      logError('AI 分析失败', err)
    } finally {
      loading.value = false
    }
  }

  async function normalizeConfigWithAi() {
    if (!state.value?.config || !ensureAiSettings()) return
    loading.value = true
    try {
      const result = await normalizeXrayConfigWithAi({ ...aiSettings.value, config: state.value.config })
      aiPreview.value = result
      log('ok', 'AI 已生成规范化配置，请检查后应用', result.text)
    } catch (err) {
      error.value = err.message
      logError('AI 规范化失败', err)
    } finally {
      loading.value = false
    }
  }

  function applyAiNormalizedConfig() {
    if (!aiPreview.value?.config) return
    const parsed = parseXrayConfig(aiPreview.value.config, { managedInboundTags: [], managedOutboundTags: [] })
    state.value = { ...(state.value || {}), config: aiPreview.value.config, meta: { managedInboundTags: [], managedOutboundTags: [], inbounds: [], outbounds: [] } }
    importableInbounds.value = parsed.importedInbounds
    importableOutbounds.value = parsed.importedOutbounds.filter((item) => item.tag !== 'direct' && item.tag !== 'block')
    foreignInbounds.value = parsed.foreignInbounds
    foreignOutbounds.value = parsed.foreignOutbounds
    advancedRules.value = parsed.advancedRules
    simpleRules.value = parsed.simpleRules
    log('ok', '已应用 AI 规范化配置到导入面板，请导入/克隆后再部署')
  }

  async function refreshXrayLogs(lines = xrayLogLines.value) {
    if (!canUseRemote.value) return
    loading.value = true
    try {
      xrayLogLines.value = Number(lines) || 300
      const result = await readXrayLogs(client.value, context.value.token, selectedUuid.value, xrayLogLines.value)
      xrayLogs.value = result
      log('ok', `已读取 Xray 最近 ${xrayLogLines.value} 行日志`, result.errors || result.log)
    } catch (err) {
      error.value = err.message
      logError('读取 Xray 日志失败', err)
    } finally {
      loading.value = false
    }
  }

  async function installOfficialXray() {
    if (!canUseRemote.value) return
    if (!confirm('确认在远程节点执行 Xray 官方安装脚本？该操作会联网下载并安装/更新 Xray。')) return
    loading.value = true
    try {
      const result = await installXray(client.value, context.value.token, selectedUuid.value)
      log('ok', 'Xray 官方安装脚本执行完成', result.raw)
      await refreshState()
    } catch (err) {
      error.value = err.message
      logError('Xray 官方安装脚本执行失败', err)
    } finally {
      loading.value = false
    }
  }

  async function uninstall() {
    if (!canUseRemote.value) return
    if (!confirm('确认卸载/停止 Xray 并清理插件 meta？此操作会影响节点代理服务。')) return
    loading.value = true
    try {
      const result = await uninstallXray(client.value, context.value.token, selectedUuid.value)
      log('ok', '卸载命令执行完成', result.raw)
      await refreshState()
    } catch (err) {
      error.value = err.message
      logError('卸载失败', err)
    } finally {
      loading.value = false
    }
  }

  function stopPending() {
    pendingAbort.value?.abort()
    pendingAbort.value = null
    log('warn', '已取消前端轮询')
  }

  onBeforeUnmount(() => {
    window.removeEventListener('hashchange', handleHashChange)
    window.removeEventListener('message', handleMessage)
    pendingAbort.value?.abort()
    client.value?.close()
  })

  init()

  return {
    context,
    nodes,
    selectedUuid,
    selectedNode,
    loading,
    error,
    logs,
    xrayLogs,
    xrayLogLines,
    state,
    parsedConfig,
    importableInbounds,
    importableOutbounds,
    foreignInbounds,
    foreignOutbounds,
    advancedRules,
    directDomainStrategy,
    inboundRoutingMap,
    listenInfo,
    outboundUsage,
    summary,
    inbounds,
    outbounds,
    outboundTestResults,
    activeForm,
    activeOutboundForm,
    hostOverride,
    publicIpv4,
    publicIpv6,
    effectiveHosts,
    aiSettings,
    aiPreview,
    aiAnalysis,
    refreshNodes,
    refreshState,
    selectNode,
    addProtocol,
    editInbound,
    saveActiveForm,
    deleteInbound,
    addOutbound,
    importOutboundFromLink,
    editOutbound,
    saveOutboundForm,
    deleteOutbound,
    fillPinnedPeerCert,
    testOutbound,
    importExistingInbound,
    importExistingOutbound,
    importAllExisting,
    cloneInbound,
    cloneOutbound,
    cloneAndStageInbound,
    cloneAndStageOutbound,
    setInboundOutbound,
    saveInboundRoute,
    generateReality,
    deriveRealityPublicKey,
    generateTrojanCert,
    deploy,
    control,
    installOfficialXray,
    refreshXrayLogs,
    saveAiSettings,
    analyzeConfigWithAi,
    normalizeConfigWithAi,
    applyAiNormalizedConfig,
    uninstall,
    stopPending,
  }
}
