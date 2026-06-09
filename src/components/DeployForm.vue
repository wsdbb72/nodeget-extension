<script setup>
import { computed } from 'vue'
import { validateForm, validateFormWarnings } from '../lib/xray.js'

const props = defineProps({
  form: { type: Object, required: true },
  outbounds: { type: Array, default: () => [] },
  loading: Boolean,
})
const emit = defineEmits(['save', 'generateReality', 'deriveRealityPublicKey', 'generateTrojanCert'])

const errors = computed(() => validateForm(props.form))
const warnings = computed(() => validateFormWarnings(props.form))
const isReality = computed(() => props.form.protocolId === 'vless-reality')
const isVmess = computed(() => props.form.protocolId === 'vmess-ws')
const isTrojan = computed(() => props.form.protocolId === 'trojan-tls')
const isSs = computed(() => props.form.protocolId === 'shadowsocks')
</script>

<template>
  <section class="panel">
    <div class="panel-head">
      <h2>入站表单</h2>
      <button :disabled="loading || errors.length" class="primary" @click="emit('save')">保存到暂存</button>
    </div>

    <p v-if="form._pendingSave" class="notice warn">当前是克隆副本，确认参数后请点击“保存到暂存”。</p>

    <div class="form-grid">
      <label>备注<input v-model="form.remark" /></label>
      <label>端口<input v-model.number="form.port" type="number" min="1" max="65535" /></label>
      <label>监听地址<input v-model="form.listen" /></label>
      <label>Tag<input v-model="form.tag" /></label>
      <label>入站使用的出站
        <select v-model="form.outboundTag">
          <option v-for="outbound in outbounds" :key="outbound.tag" :value="outbound.tag">
            {{ outbound.tag }} · {{ outbound.protocolId }} · {{ outbound.form?.remark || '' }}
          </option>
        </select>
      </label>
    </div>

    <div v-if="isReality || isVmess" class="form-grid">
      <label>UUID<input v-model="form.uuid" /></label>
      <label>客户端名<input v-model="form.clientName" /></label>
    </div>

    <div v-if="isReality" class="stack">
      <div class="form-grid">
        <label>SNI<input v-model="form.sni" /></label>
        <label>Dest<input v-model="form.dest" placeholder="www.cloudflare.com:443" /></label>
        <label>Short ID<input v-model="form.shortId" /></label>
        <label>Flow<input v-model="form.flow" /></label>
        <label>Private Key<input v-model="form.privateKey" /></label>
        <label>Public Key<input v-model="form.publicKey" /></label>
      </div>
      <div class="row-actions">
        <button :disabled="loading" @click="emit('generateReality')">在节点生成 REALITY 密钥</button>
        <button :disabled="loading || !form.privateKey" @click="emit('deriveRealityPublicKey')">根据 Private Key 推导 Public Key</button>
      </div>
    </div>

    <div v-if="isVmess" class="form-grid">
      <label>WebSocket Path<input v-model="form.path" /></label>
      <label>Host Header<input v-model="form.host" /></label>
    </div>

    <div v-if="isTrojan" class="form-grid">
      <label>密码<input v-model="form.password" /></label>
      <label>SNI<input v-model="form.sni" placeholder="example.com" /></label>
      <label>证书路径<input v-model="form.certPath" /></label>
      <label>私钥路径<input v-model="form.keyPath" /></label>
      <label class="check-row"><input v-model="form.allowInsecure" type="checkbox" /> 分享链接允许不安全证书（不写入服务端）</label>
      <button :disabled="loading || !form.sni" @click="emit('generateTrojanCert')">按 SNI 生成自签名证书</button>
    </div>

    <div v-if="isSs" class="form-grid">
      <label>加密方法<input v-model="form.method" /></label>
      <label>密码<input v-model="form.password" /></label>
    </div>

    <ul v-if="errors.length" class="errors">
      <li v-for="err in errors" :key="err">{{ err }}</li>
    </ul>
    <ul v-if="warnings.length" class="warnings">
      <li v-for="warn in warnings" :key="warn">{{ warn }}</li>
    </ul>
  </section>
</template>
