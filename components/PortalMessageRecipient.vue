<script setup lang="ts">
const props = defineProps<{ name: string }>()
const initials = computed(() => props.name.trim().split(/\s+/).slice(0, 2)
  .map(word => Array.from(word)[0]).join('').toUpperCase())
</script>

<template>
  <div class="message-action">
    <div class="message-recipient">
      <span class="portal-avatar" aria-hidden="true">
        {{ initials }}
      </span>
      <strong>{{ name }}</strong>
    </div>
    <slot />
  </div>
</template>

<style scoped>
.message-action { display: flex; max-width: 100%; min-width: 0; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.message-recipient { display: flex; min-width: 0; align-items: center; gap: 8px; color: var(--color-navy); font-size: .875rem; overflow-wrap: anywhere; }
.message-recipient .portal-avatar { width: 34px; height: 34px; font-size: .75rem; }
</style>
