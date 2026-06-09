const NORMALIZE_PROMPT = `你是 Xray 配置规范化助手。请把用户提供的 Xray config.json 规范化为严格 JSON，要求：
1. 只输出 JSON，不要 markdown，不要解释。
2. 输出必须是完整 Xray 配置对象，顶层至少包含 log、inbounds、outbounds、routing。
3. 保留所有可识别的 inbound/outbound/tag/端口/UUID/密码/REALITY/TLS/WS 等关键字段。
4. 为没有 tag 的 inbound/outbound 补充稳定 tag；tag 只能包含字母、数字、点、下划线、横线。
5. routing.rules 使用标准 Xray field rule；简单入站到出站关系用 inboundTag + outboundTag。
6. 不要生成注释，不要使用 trailing comma。
7. 必须兼容 NodeGet Xray Panel：inbounds/outbounds 必须是数组，每个可路由对象必须有 tag。
8. 不要编造不存在的密钥；缺失字段保持为空字符串或省略。
9. 新版 Xray 已移除 tlsSettings.allowInsecure，绝对不要输出 allowInsecure；如原配置有 allowInsecure，请删除它并保留/生成 pinnedPeerCertSha256 字段为空字符串等待用户填写。
10. Trojan/VLESS 出站 TLS 如需跳过普通 CA 校验，只能使用 pinnedPeerCertSha256。
`

const ANALYZE_PROMPT = `你是 Xray 配置审计助手。请分析用户提供的 Xray config.json，并只输出严格 JSON，不要 markdown。输出结构：
{
  "summary": "一句话总结",
  "inbounds": [{"tag":"","protocol":"","port":0,"suggestion":""}],
  "outbounds": [{"tag":"","protocol":"","target":"","suggestion":""}],
  "routing": [{"inboundTag":"","outboundTag":"","risk":"","suggestion":""}],
  "problems": ["发现的问题"],
  "pluginImportAdvice": ["哪些配置适合导入/克隆到插件管理"]
}
重点检查：routing 顺序是否导致直连覆盖代理；出站 TLS 是否使用被移除的 allowInsecure；REALITY publicKey/pbk 是否可能缺失；Trojan 证书路径/权限；tag 是否重复。不要编造密钥或私密信息。`

function stripFence(text) {
  return String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
}

export function parseAiJson(text) {
  const stripped = stripFence(text)
  const start = stripped.indexOf('{')
  const end = stripped.lastIndexOf('}')
  const json = start >= 0 && end >= start ? stripped.slice(start, end + 1) : stripped
  return JSON.parse(json)
}

function sanitizeConfig(config) {
  const copy = JSON.parse(JSON.stringify(config || {}))
  for (const outbound of copy.outbounds || []) {
    const tls = outbound?.streamSettings?.tlsSettings
    if (tls && Object.prototype.hasOwnProperty.call(tls, 'allowInsecure')) delete tls.allowInsecure
  }
  return copy
}

async function chat({ baseUrl, apiKey, model, system, config, temperature = 0.1 }) {
  const url = `${String(baseUrl || '').replace(/\/$/, '')}/chat/completions`
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify({
      model,
      temperature,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: JSON.stringify(config, null, 2) },
      ],
    }),
  })

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`AI 请求失败：${response.status} ${text}`)
  }

  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text || ''
  if (!content) throw new Error('AI 响应为空')
  return { text: content, json: parseAiJson(content) }
}

export async function normalizeXrayConfigWithAi({ baseUrl, apiKey, model, config }) {
  const result = await chat({ baseUrl, apiKey, model, config, system: NORMALIZE_PROMPT, temperature: 0.1 })
  return { text: result.text, config: sanitizeConfig(result.json) }
}

export async function analyzeXrayConfigWithAi({ baseUrl, apiKey, model, config }) {
  const result = await chat({ baseUrl, apiKey, model, config, system: ANALYZE_PROMPT, temperature: 0.2 })
  return { text: result.text, analysis: result.json }
}
