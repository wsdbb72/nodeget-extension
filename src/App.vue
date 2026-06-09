<script setup>
import { onMounted, ref } from 'vue'
import { useXrayPanel } from './composables/useXrayPanel.js'
import AiNormalizePanel from './components/AiNormalizePanel.vue'
import DeployForm from './components/DeployForm.vue'
import ExistingConfigPanel from './components/ExistingConfigPanel.vue'
import InboundBar from './components/InboundBar.vue'
import LogPanel from './components/LogPanel.vue'
import NodeSidebar from './components/NodeSidebar.vue'
import OutboundPanel from './components/OutboundPanel.vue'
import ProtocolPicker from './components/ProtocolPicker.vue'
import TabNav from './components/TabNav.vue'
import TopBar from './components/TopBar.vue'
import UriPanel from './components/UriPanel.vue'
import XrayLogPanel from './components/XrayLogPanel.vue'

const panel = useXrayPanel()
const activeTab = ref('overview')
const tabs = [
  { id: 'overview', label: '概览', icon: '◎' },
  { id: 'inbounds', label: '入站', icon: '↓' },
  { id: 'outbounds', label: '出站', icon: '↑' },
  { id: 'existing', label: '现有配置', icon: '□' },
  { id: 'ai', label: 'AI 规范化', icon: '◇' },
  { id: 'logs', label: '日志', icon: '≡' },
]

onMounted(async () => {
  await panel.refreshNodes()
  if (panel.selectedUuid.value) await panel.refreshState()
})
</script>

<template>
  <div class="app-shell k2-shell">
    <NodeSidebar
      :nodes="panel.nodes.value"
      :selected-uuid="panel.selectedUuid.value"
      :loading="panel.loading.value"
      @refresh="panel.refreshNodes"
      @select="panel.selectNode"
    />

    <main class="main k2-main">
      <TopBar
        :node-name="panel.selectedNode.value?.name || panel.selectedUuid.value"
        :summary="panel.summary.value"
        :loading="panel.loading.value"
        v-model:domain-strategy="panel.directDomainStrategy.value"
        @refresh="panel.refreshState"
        @restart="() => panel.control('restart')"
        @install="panel.installOfficialXray"
        @deploy="panel.deploy"
        @cancel="panel.stopPending"
      />

      <p v-if="panel.error.value" class="alert">{{ panel.error.value }}</p>

      <TabNav v-model:active="activeTab" :tabs="tabs" />

      <section v-if="activeTab === 'overview'" class="dashboard-grid">
        <div class="panel hero-panel">
          <p class="section-kicker">Routing overview</p>
          <h2>入站 → 出站流向</h2>
          <div v-if="!panel.inbounds.value.length" class="empty-state">还没有管理中的入站。可以从“现有配置”导入，或在“入站”中新建。</div>
          <div v-for="entry in panel.inbounds.value" :key="entry.tag" class="flow-row">
            <span class="flow-node">{{ entry.tag }}<small>:{{ entry.form?.port }}</small></span>
            <span class="flow-arrow">→</span>
            <span class="flow-node out">{{ entry.form?.outboundTag || 'direct' }}</span>
          </div>
        </div>
        <UriPanel
          :inbounds="panel.inbounds.value"
          :hosts="panel.effectiveHosts.value"
          :host-override="panel.hostOverride.value"
          :public-ipv4="panel.publicIpv4.value"
          :public-ipv6="panel.publicIpv6.value"
          @update:host-override="(value) => { panel.hostOverride.value = value }"
        />
      </section>

      <section v-else-if="activeTab === 'inbounds'" class="workspace-grid">
        <div class="stack-col">
          <ProtocolPicker @add="panel.addProtocol" />
          <DeployForm
            :form="panel.activeForm.value"
            :outbounds="panel.outbounds.value"
            :loading="panel.loading.value"
            @save="panel.saveActiveForm"
            @generate-reality="panel.generateReality"
            @derive-reality-public-key="panel.deriveRealityPublicKey"
            @generate-trojan-cert="panel.generateTrojanCert"
          />
        </div>
        <InboundBar
          :inbounds="panel.inbounds.value"
          :outbounds="panel.outbounds.value"
          :listen-info="panel.listenInfo.value"
          @edit="panel.editInbound"
          @delete="panel.deleteInbound"
          @set-outbound="panel.setInboundOutbound"
          @save-route="panel.saveInboundRoute"
          @clone="panel.cloneInbound"
        />
      </section>

      <section v-else-if="activeTab === 'outbounds'" class="workspace-grid single-wide">
        <OutboundPanel
          :outbounds="panel.outbounds.value"
          :usage="panel.outboundUsage.value"
          :test-results="panel.outboundTestResults.value"
          :form="panel.activeOutboundForm.value"
          @add="panel.addOutbound"
          @import-link="panel.importOutboundFromLink"
          @edit="panel.editOutbound"
          @save="panel.saveOutboundForm"
          @delete="panel.deleteOutbound"
          @clone="panel.cloneOutbound"
          @test="panel.testOutbound"
          @fill-pinned="panel.fillPinnedPeerCert"
        />
      </section>

      <section v-else-if="activeTab === 'existing'" class="workspace-grid single-wide">
        <ExistingConfigPanel
          :inbounds="panel.importableInbounds.value"
          :outbounds="panel.importableOutbounds.value"
          :foreign-inbounds="panel.foreignInbounds.value"
          :foreign-outbounds="panel.foreignOutbounds.value"
          :advanced-rules="panel.advancedRules.value"
          @import-inbound="panel.importExistingInbound"
          @import-outbound="panel.importExistingOutbound"
          @import-all="panel.importAllExisting"
          @clone-inbound="panel.cloneInbound"
          @clone-outbound="panel.cloneOutbound"
          @clone-stage-inbound="panel.cloneAndStageInbound"
          @clone-stage-outbound="panel.cloneAndStageOutbound"
        />
      </section>

      <section v-else-if="activeTab === 'ai'" class="workspace-grid single-wide">
        <AiNormalizePanel
          :settings="panel.aiSettings.value"
          :preview="panel.aiPreview.value"
          :analysis="panel.aiAnalysis.value"
          :loading="panel.loading.value"
          @save-settings="panel.saveAiSettings"
          @analyze="panel.analyzeConfigWithAi"
          @normalize="panel.normalizeConfigWithAi"
          @apply="panel.applyAiNormalizedConfig"
        />
      </section>

      <section v-else class="workspace-grid single-wide">
        <XrayLogPanel
          v-model:lines="panel.xrayLogLines.value"
          :logs="panel.xrayLogs.value"
          :loading="panel.loading.value"
          @refresh="panel.refreshXrayLogs"
        />
        <LogPanel :logs="panel.logs.value" />
      </section>
    </main>
  </div>
</template>
