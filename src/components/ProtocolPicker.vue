<script setup>
import { PROTOCOLS } from '../lib/protocols.js'

const emit = defineEmits(['add'])
</script>

<template>
  <section class="panel">
    <h2>新增协议</h2>
    <div class="protocol-grid">
      <button v-for="item in PROTOCOLS" :key="item.id" class="protocol-card" @click="emit('add', item.id)">
        <strong>{{ item.label }}</strong>
        <span>{{ item.description }}</span>
      </button>
    </div>
  </section>
</template>
