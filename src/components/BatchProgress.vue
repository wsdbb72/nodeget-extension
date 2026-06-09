<script setup>
defineProps({ items: { type: Array, default: () => [] } })
</script>

<template>
  <section class="panel">
    <h2>批量进度</h2>
    <p class="muted">第一版先提供单节点部署；这里预留批量部署状态展示。</p>
    <div v-for="item in items" :key="item.uuid" class="inbound-row">
      <strong>{{ item.name || item.uuid }}</strong>
      <span>{{ item.status }}</span>
    </div>
  </section>
</template>
