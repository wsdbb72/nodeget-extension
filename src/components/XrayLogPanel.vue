<script setup>
import { computed } from 'vue'

const props = defineProps({
  logs: { type: Object, default: () => ({ log: '', errors: '', raw: '' }) },
  lines: { type: Number, default: 300 },
  loading: Boolean,
})
const emit = defineEmits(['refresh', 'update:lines'])

const errorLines = computed(() => String(props.logs.errors || '').split(/\r?\n/).filter(Boolean))
const allLog = computed(() => props.logs.log || '暂无远程 Xray 日志，请点击读取。')
</script>

<template>
  <section class="panel log-panel">
    <div class="panel-head">
      <div>
        <p class="section-kicker">Remote journal</p>
        <h2>Xray 远程日志</h2>
      </div>
      <div class="toolbar">
        <label class="inline-field">行数
          <input :value="lines" type="number" min="50" max="2000" @input="emit('update:lines', Number($event.target.value))" />
        </label>
        <button class="primary" :disabled="loading" @click="emit('refresh', lines)">读取日志</button>
      </div>
    </div>

    <div class="log-summary">
      <div class="metric-card danger-soft">
        <span>关键报错</span>
        <strong>{{ errorLines.length }}</strong>
      </div>
      <div class="metric-card">
        <span>来源</span>
        <strong>journalctl -u xray</strong>
      </div>
    </div>

    <div v-if="errorLines.length" class="error-list">
      <h3>筛选出的关键错误 / 警告</h3>
      <pre class="error-output">{{ errorLines.join('\n') }}</pre>
    </div>

    <details open class="log-details">
      <summary>完整日志</summary>
      <pre>{{ allLog }}</pre>
    </details>
  </section>
</template>
