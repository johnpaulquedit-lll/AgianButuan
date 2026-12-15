<script setup lang="ts">
import { X } from '@lucide/vue'

const props = defineProps<{ title: string; description?: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const heading = ref<HTMLElement>()
const content = ref<HTMLElement>()
onMounted(() => dialog.value?.showModal())
watch(() => props.title, async () => {
  await nextTick()
  if (content.value) content.value.scrollTop = 0
  if (dialog.value?.open) heading.value?.focus({ preventScroll: true })
})
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="work-dialog"
      :class="{ 'offer-dialog': /offer|arrangement/i.test(title) }"
      aria-labelledby="work-dialog-title"
      @close="emit('close')"
      @click.self="dialog?.close()"
    >
      <div class="work-dialog-inner">
        <header class="work-dialog-header">
          <div class="min-w-0">
            <h2 id="work-dialog-title" ref="heading" tabindex="-1" class="break-words text-lg font-bold text-[#172B52]">{{ title }}</h2>
            <p v-if="description" class="mt-1 text-xs leading-5 text-slate-600">{{ description }}</p>
          </div>
          <button type="button" autofocus class="work-icon-button" aria-label="Close dialog" @click="dialog?.close()"><X :size="19" /></button>
        </header>
        <div ref="content" class="work-dialog-content"><slot /></div>
      </div>
    </dialog>
  </Teleport>
</template>
