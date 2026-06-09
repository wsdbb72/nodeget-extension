<script setup>
import { computed, ref } from 'vue'
import { OUTBOUND_PROTOCOLS } from '../lib/protocols.js'
import { validateOutboundForm } from '../lib/xray.js'

const props = defineProps({
  outbounds: { type: Array, default: () => [] },
  usage: { type: Object, default: () => ({}) },
  testResults: { type: Object, default: () => ({}) },
  form: { type: Object, required: true },
})
const emit = defineEmits(['add', 'importLink', 'edit', 'save', 'delete', 'clone', 'test', 'fillPinned'])

const errors = computed(() => validateOutboundForm(props.form))
const needsServer = computed(() => props.form.protocolId !== 'freedom' && props.form.protocolId !== 'blackhole')
const needsAuth = computed(() => props.form.protocolId === 'socks' || props.form.protocolId === 'http')
const needsPassword = computed(() => props.form.protocolId === 'trojan' || props.form.protocolId === 'shadowsocks')
const needsUuid = computed(() => props.form.protocolId === 'vless')
const needsTls = computed(() => props.form.protocolId === 'vless' || props.form.protocolId === 'trojan')
const needsWs = computed(() => props.form.network === 'ws')
const linkText = ref('')
</script>

<template>
  <section class="panel">
    <div class="panel-head">
      <h2>中转出站</h2>
      <button class="primary" :disabled="errors.length" @click="emit('save')">保存出站</button>
    </div>

    <div class="protocol-grid compact">
      <button v-for="item in OUTBOUND_PROTOCOLS" :key="item.id" @click="emit('add', item.id)">
        {{ item.label }}
      </button>
    </div>

    <div class="link-import-row">
      <input v-model="linkText" placeholder="粘贴 VLESS / Trojan / SS / SOCKS / HTTP 节点链接，自动识别为出站" />
      <button @click="emit('importLink', linkText)">识别节点链接</button>
    </div>

    <div class="form-grid">
      <label>协议
        <select v-model="form.protocolId">
          <option v-for="item in OUTBOUND_PROTOCOLS" :key="item.id" :value="item.id">{{ item.label }}</option>
        </select>
      </label>
      <label>Tag<input v-model="form.tag" /></label>
      <label v-if="needsServer">地址<input v-model="form.address" /></label>
      <label v-if="needsServer">端口<input v-model.number="form.port" type="number" min="1" max="65535" /></label>
      <label v-if="needsAuth">用户名（可空）<input v-model="form.username" /></label>
      <label v-if="needsAuth">密码（可空）<input v-model="form.password" /></label>
      <label v-if="needsPassword">密码<input v-model="form.password" /></label>
      <label v-if="form.protocolId === 'shadowsocks'">加密方法<input v-model="form.method" /></label>
      <label v-if="needsUuid">UUID<input v-model="form.uuid" /></label>
      <label v-if="needsTls">传输安全
        <select v-model="form.security">
          <option value="none">none</option>
          <option value="tls">tls</option>
          <option value="reality">reality</option>
        </select>
      </label>
      <label v-if="needsTls">SNI / ServerName<input v-model="form.sni" placeholder="example.com" /></label>
      <label v-if="needsTls && form.security === 'tls'">ALPN<input v-model="form.alpn" placeholder="h2,http/1.1" /></label>
      <label v-if="needsTls && form.security === 'tls'">pinnedPeerCertSha256<input v-model="form.pinnedPeerCertSha256" placeholder="证书 SHA-256 指纹，多个用逗号分隔" /></label>
      <button v-if="needsTls && form.security === 'tls'" :disabled="!form.address" @click="emit('fillPinned')">自动获取并填写证书指纹</button>
      <label v-if="needsTls && form.security === 'tls'" class="muted">新版 Xray 已移除 allowInsecure；要“跳过普通 CA 校验”，请填写目标证书的 SHA-256 指纹到 pinnedPeerCertSha256。</label>
      <label v-if="form.security === 'reality'">REALITY Public Key<input v-model="form.publicKey" /></label>
      <label v-if="form.security === 'reality'">Short ID<input v-model="form.shortId" /></label>
      <label v-if="needsTls">网络
        <select v-model="form.network">
          <option value="tcp">tcp</option>
          <option value="ws">ws</option>
        </select>
      </label>
      <label v-if="needsWs">WS Path<input v-model="form.path" /></label>
      <label v-if="needsWs">WS Host<input v-model="form.host" /></label>
    </div>

    <ul v-if="errors.length" class="errors">
      <li v-for="err in errors" :key="err">{{ err }}</li>
    </ul>

    <div class="outbound-list">
      <div v-for="entry in outbounds" :key="entry.tag" class="inbound-row">
        <div>
          <strong>{{ entry.form?.remark || entry.tag }}</strong>
          <span>{{ entry.protocolId }} · {{ entry.form?.address || 'local' }}{{ entry.form?.port ? `:${entry.form.port}` : '' }}</span>
          <small>{{ entry.tag }}</small>
          <div class="usage-list">
            <template v-if="usage[entry.tag]?.length">
              <span v-for="inbound in usage[entry.tag]" :key="inbound" class="usage-chip">← {{ inbound }}</span>
            </template>
            <span v-else class="muted">未被入站使用</span>
          </div>
          <div v-if="testResults[entry.tag]" class="usage-list">
            <span :class="['usage-chip', testResults[entry.tag].ok ? '' : 'danger-chip']">
              测试{{ testResults[entry.tag].ok ? `成功 ${testResults[entry.tag].ip || ''}` : '失败' }}
            </span>
          </div>
        </div>
        <div class="row-actions">
          <button :disabled="entry.tag === 'direct' || entry.tag === 'block'" @click="emit('test', entry)">测试连通</button>
          <button v-if="entry.protocolId === 'trojan' || entry.protocolId === 'vless'" @click="emit('fillPinned', entry)">取证书指纹</button>
          <button @click="emit('clone', entry)">克隆</button>
          <button @click="emit('edit', entry)">编辑</button>
          <button class="danger ghost" :disabled="entry.tag === 'direct' || entry.tag === 'block'" @click="emit('delete', entry.tag)">删除</button>
        </div>
      </div>
    </div>
  </section>
</template>
