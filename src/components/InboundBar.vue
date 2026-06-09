<script setup>
import { protocolLabel } from '../lib/protocols.js'

defineProps({
  inbounds: { type: Array, default: () => [] },
  outbounds: { type: Array, default: () => [] },
  listenInfo: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['edit', 'delete', 'setOutbound', 'saveRoute', 'clone'])

function outboundLabel(tag, outbounds) {
  const outbound = outbounds.find((item) => item.tag === tag)
  if (!outbound) return tag || 'direct'
  return `${outbound.tag} · ${outbound.protocolId}`
}
</script>

<template>
  <section class="panel">
    <h2>插件管理的入站</h2>
    <div v-if="!inbounds.length" class="muted">还没有入站，先选择协议并保存表单，或从现有配置导入。</div>
    <div v-for="entry in inbounds" :key="entry.tag" class="inbound-row">
      <div class="route-main">
        <strong>{{ entry.form?.remark || entry.tag }}</strong>
        <span>{{ protocolLabel(entry.protocolId) }} · :{{ entry.form?.port }}</span>
        <small>{{ entry.tag }}</small>
        <span :class="['status-pill', listenInfo[entry.tag] ? 'ok' : 'warn']">{{ listenInfo[entry.tag] ? '端口监听中' : '未检测到监听' }}</span>
        <div class="route-line">
          <span class="source-chip">入站</span>
          <span class="route-arrow">→</span>
          <span class="route-chip">{{ outboundLabel(entry.form?.outboundTag || 'direct', outbounds) }}</span>
        </div>
      </div>
      <div class="row-actions route-actions">
        <select :value="entry.form?.outboundTag || 'direct'" @change="emit('setOutbound', entry.tag, $event.target.value)">
          <option v-for="outbound in outbounds" :key="outbound.tag" :value="outbound.tag">
            {{ outbound.tag }} · {{ outbound.protocolId }}
          </option>
        </select>
        <button @click="emit('saveRoute', entry.tag, entry.form?.outboundTag || 'direct')">保存映射</button>
        <button @click="emit('clone', entry)">克隆</button>
        <button @click="emit('edit', entry)">编辑</button>
        <button class="danger ghost" @click="emit('delete', entry.tag)">删除</button>
      </div>
    </div>
  </section>
</template>
