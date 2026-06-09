<script setup>
defineProps({ loading: Boolean })
const emit = defineEmits(['refresh', 'control', 'deploy', 'uninstall', 'cancel'])
</script>

<template>
  <div class="action-bar">
    <button :disabled="loading" @click="emit('refresh')">读取状态</button>
    <button :disabled="loading" @click="emit('control', 'start')">Start</button>
    <button :disabled="loading" @click="emit('control', 'stop')">Stop</button>
    <button :disabled="loading" @click="emit('control', 'restart')">Restart</button>
    <button class="primary" :disabled="loading" @click="emit('deploy')">部署配置</button>
    <button :disabled="!loading" @click="emit('cancel')">取消轮询</button>
    <button class="danger" :disabled="loading" @click="emit('uninstall')">卸载/停止</button>
  </div>
</template>
