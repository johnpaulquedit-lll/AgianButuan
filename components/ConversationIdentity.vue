<script setup lang="ts">
import { MessageCircle, UserRound } from '@lucide/vue'
const props = defineProps<{ record: Record<string, any>; role: string }>()
const participant = computed(() => props.role === 'COORDINATOR'
  ? { name: props.record.touristName || props.record.tourist?.name || 'Tourist', role: 'Tourist', avatar: props.record.touristAvatar }
  : { name: props.record.coordinatorName || props.record.coordinator?.name || 'Assigned coordinator', role: 'Booking Coordinator', avatar: props.record.coordinatorAvatar })
const initials = computed(() => participant.value.name.split(/\s+/).slice(0, 2).map((part: string) => part[0]).join('').toUpperCase())
</script>
<template>
  <section class="ab-conversation-identity" aria-label="Conversation participant">
    <div class="ab-conversation-avatar">
      <img v-if="participant.avatar" :src="participant.avatar" :alt="participant.name">
      <span v-else>{{ initials || 'AB' }}</span>
    </div>
    <div class="min-w-0 flex-1">
      <p class="ab-conversation-eyebrow"><MessageCircle :size="13" /> Private conversation</p>
      <h3>{{ participant.name }}</h3>
      <p>{{ participant.role }}</p>
    </div>
    <span class="ab-private-label"><UserRound :size="13" /> Private</span>
  </section>
</template>
<style scoped>
.ab-conversation-identity{display:flex;align-items:center;gap:12px;padding:12px;border:1px solid #dce7ed;border-radius:12px;background:#f7fbfd}
.ab-conversation-avatar{display:grid;place-items:center;width:46px;height:46px;flex:none;overflow:hidden;border-radius:50%;background:#e3f3f9;color:#16445b;font-size:14px;font-weight:800}
.ab-conversation-avatar img{width:100%;height:100%;object-fit:cover}
.ab-conversation-eyebrow{display:flex;align-items:center;gap:5px;margin:0 0 3px;color:#687e89;font-size:10px;font-weight:700}
.ab-conversation-identity h3{margin:0;color:#0d2e3d;font-size:14px;font-weight:800}
.ab-conversation-identity p:last-child{margin:2px 0 0;color:#687e89;font-size:11px}
.ab-private-label{display:inline-flex;align-items:center;gap:4px;border:1px solid #cfe5ef;border-radius:99px;padding:5px 8px;color:#236781;font-size:10px;font-weight:700}
@media(max-width:480px){.ab-private-label{display:none}}
</style>
