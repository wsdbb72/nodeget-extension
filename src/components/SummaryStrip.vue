<script setup>
defineProps({ summary: { type: Object, default: () => ({}) } })
</script>

<template>
  <section class="summary grid-4">
    <div class="card"><span>Xray</span><strong>{{ summary.NGP_XRAY_VERSION || '-' }}</strong></div>
    <div class="card"><span>Active</span><strong :class="summary.NGP_SERVICE_ACTIVE === 'active' ? 'ok' : 'warn'">{{ summary.NGP_SERVICE_ACTIVE || '-' }}</strong></div>
    <div class="card"><span>Enabled</span><strong>{{ summary.NGP_SERVICE_ENABLED || '-' }}</strong></div>
    <div class="card"><span>Config</span><strong class="path">{{ summary.NGP_CONFIG_FILE || '-' }}</strong></div>
  </section>
</template>
