import { defineStore } from 'pinia'
export const useRecordsStore = defineStore('records', () => {
  const data = ref<Record<string, any[]>>({})
  function save(key: string, value: any) {
    data.value[key] = Array.isArray(value) ? value : value ? [value] : []
  }
  function clear() { data.value = {} }
  return { data, save, clear }
})
