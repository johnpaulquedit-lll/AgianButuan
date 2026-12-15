<script setup lang="ts">
const route = useRoute()
const legacyPublic = computed(() => route.meta.layout === 'legacy-public')
</script>

<template>
  <FigmaAppRender v-if="!legacyPublic" />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
