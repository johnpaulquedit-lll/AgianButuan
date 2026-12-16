<script setup lang="ts">
import { LocateFixed } from '@lucide/vue'

type Region = { code: string; name: string }
type Municipality = Region & { province: string; barangays: string[] }

const props = withDefaults(defineProps<{
  label: string
  name?: string
  maxLength?: number
  required?: boolean
  separateBarangay?: boolean
  placeholder?: string
  initialMode?: 'address' | 'select'
  butuanOnly?: boolean
  disabled?: boolean
}>(), { maxLength: 200, placeholder: 'Street address or nearby landmark', initialMode: 'address' })
const model = defineModel<string>({ default: '' })
const barangayValue = defineModel<string>('barangay', { default: '' })
const config = useRuntimeConfig()
const mode = ref(props.butuanOnly ? 'select' : model.value || barangayValue.value ? 'address' : props.initialMode)
const regions = shallowRef<Region[]>([])
const municipalities = shallowRef<Municipality[]>([])
const regionCode = ref('')
const municipalityCode = ref('')
const barangay = ref('')
const street = ref('')
const streetInput = ref<HTMLInputElement>()
const cityInput = ref<HTMLSelectElement>()
const busy = ref(false)
const locating = ref(false)
const error = ref('')
const retryLocation = ref(0)
let locationRequest = 0
let previousAddress = ''
let previousBarangay = ''
let initialButuanAddress = props.butuanOnly ? model.value : ''
let initialButuanBarangay = props.butuanOnly ? barangayValue.value : ''

const municipality = computed(() => municipalities.value.find(entry => entry.code === municipalityCode.value))
const selection = computed(() => {
  const region = props.butuanOnly ? { name: 'Region XIII (Caraga)' } : regions.value.find(entry => entry.code === regionCode.value)
  const city = municipality.value
  if (!region || !city || !barangay.value) return ''
  return [street.value.trim(), barangay.value, city.name, props.butuanOnly ? 'Agusan del Norte' : city.province, region.name].filter(Boolean).join(', ')
})
const tooLong = computed(() => selection.value.length > props.maxLength)

watch([selection, barangay], ([address, area]) => {
  if (mode.value !== 'select') return
  model.value = tooLong.value ? '' : address
  if (props.separateBarangay) barangayValue.value = area
})
watchEffect(() => {
  streetInput.value?.setCustomValidity(tooLong.value ? 'Shorten the street or landmark to fit the address.' : '')
  cityInput.value?.setCustomValidity(regionCode.value && !municipalities.value.length ? 'Wait for the municipalities to load or enter the address directly.' : '')
})

async function loadRegions() {
  if (regions.value.length || busy.value) return
  busy.value = true
  try {
    regions.value = await $fetch<Region[]>(`${config.app.baseURL}locations/regions.json`)
  } catch {
    if (mode.value === 'select') error.value = 'Regions could not load. Enter the address directly or try again.'
  } finally { busy.value = false }
}

function showPicker() {
  locationRequest++
  locating.value = false
  error.value = ''
  previousAddress = model.value
  previousBarangay = barangayValue.value
  mode.value = 'select'
  model.value = tooLong.value ? '' : selection.value
  if (props.separateBarangay) barangayValue.value = barangay.value
  void loadRegions()
}

watch([regionCode, retryLocation], async ([code], _, onCleanup) => {
  municipalityCode.value = ''
  barangay.value = ''
  municipalities.value = []
  error.value = ''
  if (!code) {
    busy.value = false
    return
  }
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  busy.value = true
  try {
    const cities = await $fetch<Municipality[]>(`${config.app.baseURL}locations/${code}.json`, { signal: controller.signal })
    municipalities.value = cities.sort((a, b) => a.name.localeCompare(b.name) || a.province.localeCompare(b.province))
    if (props.butuanOnly) {
      const butuan = cities.find(city => city.code === '1630400000')
      if (!butuan) throw new Error('Butuan location is missing.')
      municipalityCode.value = '1630400000'
      await nextTick()
      if (controller.signal.aborted) return
      const suffix = `${initialButuanBarangay}, City of Butuan, Agusan del Norte, Region XIII (Caraga)`
      if (initialButuanBarangay && butuan.barangays.includes(initialButuanBarangay) &&
          (initialButuanAddress === suffix || initialButuanAddress.endsWith(`, ${suffix}`))) {
        street.value = initialButuanAddress === suffix ? '' : initialButuanAddress.slice(0, -suffix.length - 2)
        barangay.value = initialButuanBarangay
      }
      initialButuanAddress = ''
      initialButuanBarangay = ''
    }
  } catch {
    if (!controller.signal.aborted) error.value = props.butuanOnly
      ? 'Butuan barangays could not load. Please try again.'
      : 'Cities and municipalities could not load. Choose the region again or enter the address directly.'
  } finally {
    if (!controller.signal.aborted) busy.value = false
  }
})
watch(municipalityCode, () => { barangay.value = '' })

function showAddress() {
  if (mode.value === 'select' && !model.value) {
    model.value = previousAddress
    if (props.separateBarangay) barangayValue.value = previousBarangay
  }
  mode.value = 'address'
  error.value = ''
}

function locate() {
  showAddress()
  if (!navigator.geolocation) {
    error.value = 'Location is unavailable on this device. Enter the address manually.'
    return
  }
  locating.value = true
  const request = ++locationRequest
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    if (request !== locationRequest) return
    model.value = `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
    locating.value = false
  }, () => {
    if (request !== locationRequest) return
    error.value = 'Your location could not be obtained. Check your location permission or enter the address manually.'
    locating.value = false
  }, { timeout: 10000, maximumAge: 60000 })
}

onMounted(() => {
  if (props.butuanOnly) regionCode.value = '1600000000'
  else if (mode.value === 'select') void loadRegions()
})
onBeforeUnmount(() => { locationRequest++ })
</script>

<template>
  <fieldset class="location-field" :disabled="disabled">
    <legend>{{ label }}</legend>
    <div v-if="!butuanOnly" class="location-actions">
      <button type="button" :disabled="locating" @click="locate"><LocateFixed :size="16" aria-hidden="true" /> {{ locating ? 'Finding location…' : 'Use my location' }}</button>
      <button v-if="mode === 'address'" type="button" @click="showPicker">Select an address</button>
      <button v-else type="button" @click="showAddress">Enter address directly</button>
    </div>
    <template v-if="mode === 'select'">
      <div class="location-grid">
        <label v-if="!butuanOnly">Region<select v-model="regionCode" :required="required || !!street">
          <option value="">Choose a region</option>
          <option v-for="region in regions" :key="region.code" :value="region.code">{{ region.name }}</option>
        </select></label>
        <label v-if="!butuanOnly">City or municipality<select ref="cityInput" v-model="municipalityCode" :required="required || !!regionCode" :disabled="!regionCode">
          <option value="">Choose a city or municipality</option>
          <option v-for="city in municipalities" :key="city.code" :value="city.code">{{ city.name }}{{ city.province ? ` (${city.province})` : '' }}</option>
        </select></label>
        <label>Barangay<select v-model="barangay" :required="required || !!municipalityCode" :disabled="!municipality">
          <option value="">Choose a barangay</option>
          <option v-for="(area, index) in municipality?.barangays" :key="index">{{ area }}</option>
        </select></label>
        <label>Street or landmark (optional)<input ref="streetInput" v-model="street" :maxlength="maxLength" :aria-invalid="tooLong" autocomplete="street-address"></label>
      </div>
      <input v-if="name" type="hidden" :name="name" :value="tooLong ? '' : model">
      <p v-if="selection && !tooLong" class="location-selection">{{ selection }}</p>
      <p v-if="tooLong" class="location-error" role="alert">Shorten the street or landmark to fit the address.</p>
      <p v-if="busy" class="location-selection" role="status">Loading locations…</p>
    </template>
    <div v-else class="location-grid">
      <label class="location-address"><span>{{ placeholder }}</span><input v-model="model" :name="name" :maxlength="maxLength" :required="required" autocomplete="street-address" @input="locationRequest++; locating = false"></label>
      <label v-if="separateBarangay">Barangay<input v-model="barangayValue" :maxlength="maxLength" :required="required" autocomplete="address-level3"></label>
    </div>
    <p v-if="error" class="location-error" role="alert">{{ error }}</p>
    <button v-if="butuanOnly && error" type="button" class="location-retry" @click="retryLocation++">Retry loading barangays</button>
  </fieldset>
</template>

<style scoped>
.location-field { display: grid; min-width: 0; gap: 10px; }
.location-field legend { margin-bottom: 8px; font-weight: 750; }
.location-actions { display: flex; flex-wrap: wrap; gap: 6px 10px; }
.location-actions button { display: inline-flex; min-height: 40px; align-items: center; gap: 6px; border: 1px solid #c5d7e0; border-radius: 8px; padding: 6px 11px; color: #16445b; font-size: .84rem; font-weight: 700; }
.location-actions button:hover:not(:disabled) { background: #e3f1f7; }
.location-grid { display: grid; gap: 10px; }
.location-grid label { display: grid; min-width: 0; gap: 5px; font-size: .84rem; font-weight: 700; }
.location-grid :is(input, select) { width: 100%; min-width: 0; min-height: 42px; border: 1px solid #c5d7e0; border-radius: 8px; padding: 7px 10px; background: rgb(255 255 255 / .32); color: #0d2e3d; }
.location-grid :is(input, select):focus-visible { outline: 2px solid #236781; outline-offset: 2px; }
.location-grid select:disabled { opacity: .58; }
.location-address { grid-column: 1 / -1; }
.location-selection, .location-error { font-size: .84rem; overflow-wrap: anywhere; }
.location-selection { color: #4c6572; }
.location-error { color: #952328; }
.location-retry { justify-self: start; color: #16445b; font-size: .84rem; font-weight: 700; text-decoration: underline; }
@media (min-width: 600px) { .location-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
