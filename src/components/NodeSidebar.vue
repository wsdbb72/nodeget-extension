<script setup>
defineProps({
  nodes: { type: Array, default: () => [] },
  selectedUuid: { type: String, default: '' },
  loading: Boolean,
})

const emit = defineEmits(['refresh', 'select'])
</script>

<template>
  <aside class="sidebar">
    <div class="sidebar-head">
      <div>
        <strong>节点</strong>
        <span>{{ nodes.length }} 台</span>
      </div>
      <button :disabled="loading" @click="emit('refresh')">刷新</button>
    </div>

    <button
      v-for="node in nodes"
      :key="node.uuid"
      class="node-item"
      :class="{ active: node.uuid === selectedUuid }"
      @click="emit('select', node.uuid)"
    >
      <span>{{ node.name || node.uuid.slice(0, 8) }}</span>
      <small>{{ node.uuid }}</small>
    </button>

    <p v-if="!nodes.length" class="muted">暂无节点，请确认扩展权限和 token。</p>
  </aside>
</template>
