<script setup>
defineProps({
  settings: { type: Object, required: true },
  preview: { type: Object, default: null },
  analysis: { type: Object, default: null },
  loading: Boolean,
})
const emit = defineEmits(['saveSettings', 'analyze', 'normalize', 'apply'])
</script>

<template>
  <section class="panel ai-panel">
    <div class="panel-head">
      <div>
        <p class="section-kicker">AI normalize</p>
        <h2>AI 分析 / 规范化配置</h2>
      </div>
      <div class="row-actions">
        <button :disabled="loading" @click="emit('saveSettings')">保存模型配置</button>
        <button :disabled="loading" @click="emit('analyze')">分析现有配置</button>
        <button class="primary" :disabled="loading" @click="emit('normalize')">生成规范化草稿</button>
      </div>
    </div>

    <p class="muted">模型配置只在这里配置一次，所有节点共用。填写兼容 OpenAI Chat Completions 的 Provider 地址、API Key 和模型名。配置会发送到你填写的 Provider，请确认你信任该服务。</p>

    <div class="form-grid">
      <label>Provider Base URL<input v-model="settings.baseUrl" placeholder="https://api.openai.com/v1" /></label>
      <label>模型名称<input v-model="settings.model" placeholder="kimi-k2.6 / gpt-4.1 / ..." /></label>
      <label>API Key<input v-model="settings.apiKey" type="password" placeholder="sk-..." /></label>
    </div>

    <div v-if="analysis" class="preview-box">
      <h3>AI 分析结果</h3>
      <pre>{{ JSON.stringify(analysis.analysis, null, 2) }}</pre>
    </div>

    <div v-if="preview" class="preview-box">
      <div class="panel-head compact-head">
        <h3>AI 规范化配置草稿</h3>
        <button @click="emit('apply')">应用到导入面板</button>
      </div>
      <pre>{{ JSON.stringify(preview.config, null, 2) }}</pre>
    </div>
  </section>
</template>
