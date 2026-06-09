<script setup>
defineProps({
  tabs: { type: Array, required: true },
  active: { type: String, required: true },
})
const emit = defineEmits(['update:active'])
</script>

<template>
  <nav class="tab-nav">
    <button
      v-for="tab in tabs"
      :key="tab.id"
      :class="['tab-button', { active: tab.id === active }]"
      @click="emit('update:active', tab.id)"
    >
      <span>{{ tab.icon }}</span>
      {{ tab.label }}
    </button>
  </nav>
</template>
