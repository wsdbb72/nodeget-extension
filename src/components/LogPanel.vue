<script setup>
defineProps({ logs: { type: Array, default: () => [] } })
</script>

<template>
  <section class="panel logs">
    <h2>运行日志</h2>
    <div v-if="!logs.length" class="muted">暂无操作日志。</div>
    <details v-for="item in logs" :key="item.id" :open="item.kind === 'error'">
      <summary :class="item.kind">{{ item.ts }} · {{ item.text }}</summary>
      <pre v-if="item.raw" :class="{ 'error-output': item.kind === 'error' }">{{ item.raw }}</pre>
    </details>
  </section>
</template>
