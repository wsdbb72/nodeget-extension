<script setup>
import { computed, ref, watch } from 'vue'
import { buildSubscriptionFromUris, buildUriRows } from '../lib/exporters.js'
import { protocolLabel } from '../lib/protocols.js'

const props = defineProps({
  inbounds: { type: Array, default: () => [] },
  hosts: { type: Array, default: () => [] },
  hostOverride: { type: String, default: '' },
  publicIpv4: { type: String, default: '' },
  publicIpv6: { type: String, default: '' },
})
const emit = defineEmits(['update:hostOverride'])

const selectedTag = ref(null)
const customNames = ref({})
const selectedInbound = computed(() => props.inbounds.find((entry) => entry.tag === selectedTag.value))
const rows = computed(() => buildUriRows(props.inbounds, props.hosts, selectedTag.value, customNames.value))
const ipv4Rows = computed(() => rows.value.filter((row) => row.hostKind === 'ipv4'))
const ipv6Rows = computed(() => rows.value.filter((row) => row.hostKind === 'ipv6'))
const customRows = computed(() => rows.value.filter((row) => row.hostKind === 'custom'))
const allUris = computed(() => rows.value.map((row) => row.uri))
const subscription = computed(() => buildSubscriptionFromUris(allUris.value))

watch(() => props.inbounds.map((entry) => entry.tag).join('|'), () => {
  if (selectedTag.value && !props.inbounds.some((entry) => entry.tag === selectedTag.value)) selectedTag.value = null
})

function labelFor(row) {
  return `${row.inboundTag} · ${row.hostLabel || row.hostKind}`
}
</script>

<template>
  <section class="panel uri-panel">
    <div class="panel-head">
      <div>
        <p class="section-kicker">Share links</p>
        <h2>节点链接 / 订阅</h2>
      </div>
    </div>

    <div class="uri-layout">
      <aside class="uri-selector">
        <button :class="['uri-select-item', { active: selectedTag === null }]" @click="selectedTag = null">
          <strong>全部链接</strong>
          <span>{{ inbounds.length }} 个入站</span>
        </button>
        <button
          v-for="entry in inbounds"
          :key="entry.tag"
          :class="['uri-select-item', { active: selectedTag === entry.tag }]"
          @click="selectedTag = entry.tag"
        >
          <strong>{{ customNames[entry.tag] || entry.form?.remark || entry.tag }}</strong>
          <span>{{ protocolLabel(entry.protocolId) }} · :{{ entry.form?.port }}</span>
          <small>{{ entry.tag }}</small>
        </button>
      </aside>

      <div class="uri-content">
        <div class="host-status">
          <span :class="['status-pill', publicIpv4 ? 'ok' : 'warn']">IPv4 {{ publicIpv4 || '未探测到' }}</span>
          <span :class="['status-pill', publicIpv6 ? 'ok' : 'warn']">IPv6 {{ publicIpv6 || '未探测到' }}</span>
        </div>
        <label>手动覆盖服务器地址 / 域名
          <input :value="hostOverride" placeholder="留空自动使用 IPv4/IPv6；可填域名或 IP" @input="emit('update:hostOverride', $event.target.value)" />
        </label>

        <div v-if="!inbounds.length" class="empty-state">请先添加或导入入站。</div>
        <div v-else-if="!hosts.length" class="empty-state">未能自动获取服务器地址，请手动输入域名或 IP。</div>

        <div v-if="selectedInbound" class="selected-card">
          当前显示：<strong>{{ selectedInbound.tag }}</strong> · {{ selectedInbound.form?.port }}
        </div>

        <div class="form-grid compact-uri-names">
          <label v-for="entry in (selectedTag ? [selectedInbound].filter(Boolean) : inbounds)" :key="entry.tag">
            {{ entry.form?.remark || entry.tag }} 的导出名称
            <input v-model="customNames[entry.tag]" :placeholder="entry.form?.remark || entry.tag" />
          </label>
        </div>

        <div v-if="ipv4Rows.length" class="uri-block">
          <h3>IPv4 链接</h3>
          <textarea readonly :rows="Math.min(6, ipv4Rows.length + 1)" :value="ipv4Rows.map((row) => `${labelFor(row)}\n${row.uri}`).join('\n\n')" />
        </div>
        <div v-if="ipv6Rows.length" class="uri-block">
          <h3>IPv6 链接</h3>
          <textarea readonly :rows="Math.min(6, ipv6Rows.length + 1)" :value="ipv6Rows.map((row) => `${labelFor(row)}\n${row.uri}`).join('\n\n')" />
        </div>
        <div v-if="customRows.length" class="uri-block">
          <h3>自定义地址链接</h3>
          <textarea readonly :rows="Math.min(6, customRows.length + 1)" :value="customRows.map((row) => `${labelFor(row)}\n${row.uri}`).join('\n\n')" />
        </div>

        <label v-if="allUris.length">合并链接<textarea readonly rows="7" :value="allUris.join('\n')" /></label>
        <label v-if="allUris.length">Base64 订阅<textarea readonly rows="4" :value="subscription" /></label>
      </div>
    </div>
  </section>
</template>
