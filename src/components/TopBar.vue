<script setup>
import iconUrl from '../assets/icon.svg'

defineProps({
  nodeName: { type: String, default: '' },
  summary: { type: Object, default: () => ({}) },
  loading: Boolean,
  domainStrategy: { type: String, default: 'AsIs' },
})
const emit = defineEmits(['refresh', 'deploy', 'restart', 'install', 'cancel', 'update:domainStrategy'])
</script>

<template>
  <header class="topbar">
    <div class="brand-block">
      <div class="app-logo" aria-hidden="true">
        <img :src="iconUrl" alt="" />
      </div>
      <div>
        <p class="section-kicker">NodeGet Xray Panel</p>
        <h1>{{ nodeName || '请选择节点' }}</h1>
      </div>
      <div class="status-row">
        <span :class="['status-pill', summary.NGP_SERVICE_ACTIVE === 'active' ? 'ok' : 'warn']">{{ summary.NGP_SERVICE_ACTIVE || 'unknown' }}</span>
        <span class="status-pill">Xray {{ summary.NGP_XRAY_VERSION || '-' }}</span>
        <span class="status-pill mono">{{ summary.NGP_CONFIG_FILE || '未读取配置路径' }}</span>
      </div>
    </div>
    <div class="top-actions">
      <label class="inline-field">直连优先
        <select :value="domainStrategy" @change="emit('update:domainStrategy', $event.target.value)">
          <option value="AsIs">默认</option>
          <option value="UseIPv4">IPv4 优先</option>
          <option value="UseIPv6">IPv6 优先</option>
          <option value="ForceIPv4">仅 IPv4</option>
          <option value="ForceIPv6">仅 IPv6</option>
        </select>
      </label>
      <button :disabled="loading" @click="emit('refresh')">读取状态</button>
      <button :disabled="loading" @click="emit('install')">一键安装 Xray</button>
      <button :disabled="loading" @click="emit('restart')">重启 Xray</button>
      <button class="primary" :disabled="loading" @click="emit('deploy')">部署配置</button>
      <button :disabled="!loading" @click="emit('cancel')">取消</button>
    </div>
  </header>
</template>
