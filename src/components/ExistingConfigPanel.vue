<script setup>
import { protocolLabel } from '../lib/protocols.js'

defineProps({
  inbounds: { type: Array, default: () => [] },
  outbounds: { type: Array, default: () => [] },
  foreignInbounds: { type: Array, default: () => [] },
  foreignOutbounds: { type: Array, default: () => [] },
  advancedRules: { type: Array, default: () => [] },
})

const emit = defineEmits(['importInbound', 'importOutbound', 'importAll', 'cloneInbound', 'cloneOutbound', 'cloneStageInbound', 'cloneStageOutbound'])
</script>

<template>
  <section class="panel">
    <div class="panel-head">
      <h2>现有配置导入</h2>
      <button class="primary" :disabled="!inbounds.length && !outbounds.length" @click="emit('importAll')">全部导入可识别项</button>
    </div>

    <div v-if="!inbounds.length && !outbounds.length && !foreignInbounds.length && !foreignOutbounds.length && !advancedRules.length" class="muted">
      未发现未管理的现有配置，或当前节点还没有可解析的 Xray config。
    </div>

    <div v-if="inbounds.length" class="foreign-section">
      <h3>可导入入站</h3>
      <div v-for="item in inbounds" :key="item.tag" class="foreign-card">
        <div>
          <strong>{{ item.tag }}</strong>
          <span>{{ protocolLabel(item.protocolId) }} · :{{ item.form.port }} · → {{ item.form.outboundTag || 'direct' }}</span>
        </div>
        <div class="row-actions">
          <button @click="emit('cloneInbound', item)">克隆</button>
          <button @click="emit('cloneStageInbound', item)">克隆并暂存</button>
          <button @click="emit('importInbound', item)">导入</button>
        </div>
      </div>
    </div>

    <div v-if="outbounds.length" class="foreign-section">
      <h3>可导入出站</h3>
      <div v-for="item in outbounds" :key="item.tag" class="foreign-card">
        <div>
          <strong>{{ item.tag }}</strong>
          <span>{{ item.protocolId }} · {{ item.form.address || 'local' }}{{ item.form.port ? `:${item.form.port}` : '' }}</span>
        </div>
        <div class="row-actions">
          <button @click="emit('cloneOutbound', item)">克隆</button>
          <button @click="emit('cloneStageOutbound', item)">克隆并暂存</button>
          <button @click="emit('importOutbound', item)">导入</button>
        </div>
      </div>
    </div>

    <div v-if="foreignInbounds.length || foreignOutbounds.length" class="foreign-section">
      <h3>无法识别但会保留</h3>
      <div v-for="item in foreignInbounds" :key="`fi-${item.tag}`" class="foreign-card muted-card">
        <strong>入站 {{ item.tag || 'untagged' }}</strong>
        <span>{{ item.raw?.protocol || 'unknown' }} · 保留为外部配置</span>
      </div>
      <div v-for="item in foreignOutbounds" :key="`fo-${item.tag}`" class="foreign-card muted-card">
        <strong>出站 {{ item.tag || 'untagged' }}</strong>
        <span>{{ item.raw?.protocol || 'unknown' }} · 保留为外部配置</span>
      </div>
    </div>

    <div v-if="advancedRules.length" class="foreign-section">
      <h3>高级路由规则</h3>
      <div v-for="(rule, index) in advancedRules" :key="index" class="foreign-card muted-card">
        <strong>高级规则 #{{ index + 1 }}</strong>
        <span>包含域名/IP/端口/balancer 等高级匹配，将原样保留。</span>
      </div>
    </div>
  </section>
</template>
