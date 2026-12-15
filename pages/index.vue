<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type ObjectDirective } from 'vue'
import { ArrowRight, ShieldCheck, MapPin, Clock3, X } from '@lucide/vue'
import { imageTypes, money } from '~/utils/forms'
import { api } from '~/utils/http'

definePageMeta({ layout: 'legacy-public' })

const route = useRoute()
const checkout = route.query.checkout
if (checkout === 'returned' || checkout === 'cancelled') {
  await navigateTo({ path: '/workspace/coordination-cases', query: { checkout } }, { replace: true })
}

const categoryLabels = {
  ACCOMMODATION: 'Accommodation',
  FOOD_AND_DINING: 'Food & Dining',
  TOURS_AND_ACTIVITIES: 'Tours & Activities',
  TRANSPORTATION_AND_RENTALS: 'Transportation & Rentals',
} as const
type Category = keyof typeof categoryLabels
type Provider = {
  id: string
  name: string
  barangay: string
  address: string
  contact: string
  supportHours: string
  policy: string
  category: Category
  description?: string
  services: { id: string; name: string; description: string; priceCents: number | null; priceUnit: string | null }[]
}
const categoryImages: Record<Category, string> = {
  ACCOMMODATION: '/provider-0.webp',
  FOOD_AND_DINING: '/provider-1.webp',
  TOURS_AND_ACTIVITIES: '/provider-2.webp',
  TRANSPORTATION_AND_RENTALS: '/provider-3.webp',
}
const providers = ref<Provider[]>([])
const loadingProviders = ref(true)
const providerError = ref('')
const categories = ['All categories', ...Object.values(categoryLabels)]
const selectedCategory = ref('All categories')
const filteredProviders = computed(() => selectedCategory.value === 'All categories'
  ? providers.value
  : providers.value.filter(provider => categoryLabels[provider.category] === selectedCategory.value))
const selectedProvider = ref<Provider | null>(null)
const providerDialog = ref<HTMLDialogElement | null>(null)
const session = useSessionStore()
const ownPicture = ref<{ branchId: string; url: string }>()
let disposed = false
let scrollObserver: IntersectionObserver | undefined

const vReveal: ObjectDirective<HTMLElement> = {
  mounted(element) {
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    scrollObserver ??= new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('ab-scroll-entered')
        observer.unobserve(entry.target)
      }
    }, { rootMargin: '0px 0px -24px 0px' })
    scrollObserver.observe(element)
  },
  unmounted(element) {
    scrollObserver?.unobserve(element)
  },
}

async function loadProviders() {
  loadingProviders.value = true
  providerError.value = ''
  try {
    providers.value = await api<Provider[]>('/providers')
  } catch (error) {
    providers.value = []
    providerError.value = (error as Error).message
  } finally {
    loadingProviders.value = false
  }
}
async function loadOwnProviderPicture() {
  await session.restore()
  const account = session.user
  if (disposed || account?.role !== 'PROVIDER' || account.approval !== 'APPROVED' || !account.branch?.id) return
  const token = session.token
  const picture = await session.request<Blob>('/users/me/profile-picture', { binary: true }).catch(() => undefined)
  if (!disposed && token === session.token && picture && imageTypes.includes(picture.type)) {
    ownPicture.value = { branchId: account.branch.id, url: URL.createObjectURL(picture) }
  }
}

function clearOwnPicture() {
  if (ownPicture.value) URL.revokeObjectURL(ownPicture.value.url)
  ownPicture.value = undefined
}

function providerImage(provider: Provider) {
  const picture = ownPicture.value
  return picture?.branchId === provider.id ? picture.url : categoryImages[provider.category]
}

onMounted(() => {
  void loadProviders()
  void loadOwnProviderPicture()
})
onBeforeUnmount(() => {
  disposed = true
  scrollObserver?.disconnect()
  clearOwnPicture()
})

function showProvider(provider: Provider) {
  selectedProvider.value = provider
  providerDialog.value?.showModal()
}

function closeProviderDialog() {
  providerDialog.value?.close()
}

function clearSelectedProvider() {
  selectedProvider.value = null
}
</script>

<template>
  <div class="public-site min-h-screen">
    <header class="ab-header">
      <div class="ab-container flex min-h-[68px] items-center justify-between gap-4">
        <NuxtLink to="/" class="ab-logo" aria-label="AgianButuan home">
          <img src="/agianbutuan-wordmark.png" alt="AgianButuan">
        </NuxtLink>
        <nav class="hidden items-center gap-6 text-sm font-semibold text-slate-600 md:flex" aria-label="Main navigation">
          <a href="#providers" class="hover:text-[#16445B]">Providers</a>
          <a href="#how-it-works" class="hover:text-[#16445B]">How it works</a>
        </nav>
        <div class="flex items-center gap-2">
          <NuxtLink to="/register" class="ab-button secondary">Create account</NuxtLink>
          <NuxtLink to="/login" class="ab-button">Sign in <ArrowRight :size="15" aria-hidden="true" /></NuxtLink>
        </div>
      </div>
    </header>

    <main id="main-content">
      <section class="ab-container ab-hero">
        <div class="ab-hero-backdrop">
          <img class="ab-hero-image" src="/road-butuan.webp" alt="Winding road through the greenery of Agusan del Norte">
        </div>
        <div class="ab-hero-content">
          <p class="ab-hero-location"><MapPin :size="14" /> Butuan City, Philippines</p>
          <h1>When the road changes your plans.</h1>
          <p class="ab-hero-description">Delayed on the way to Butuan? Get help coordinating changes to your existing bookings with local tourism providers.</p>
          <div class="ab-hero-actions">
            <NuxtLink to="#providers" class="ab-button">Browse providers <ArrowRight :size="16" /></NuxtLink>
          </div>
          <div class="ab-hero-benefits">
            <span><ShieldCheck :size="15" /> Private coordination</span>
            <span><Clock3 :size="15" /> Track progress</span>
          </div>
        </div>
        <span class="ab-hero-caption"><MapPin :size="13" /> Agusan del Norte</span>
      </section>

      <section id="how-it-works" class="ab-container ab-section">
        <div v-reveal>
          <p class="ab-eyebrow">From disruption to next steps</p>
          <h2>How AgianButuan works</h2>
          <p class="ab-section-description">Get back on track in three simple steps.</p>
        </div>
        <div class="ab-steps">
          <article v-reveal class="ab-step ab-scroll-card">
            <div class="ab-step-top"><span class="ab-step-icon"><Clock3 :size="17" /></span><span class="ab-step-number">01</span></div>
            <h3>Register an existing reservation</h3>
            <p>Add your confirmed booking with a participating Butuan provider. Your reservation stays with them.</p>
          </article>
          <article v-reveal class="ab-step ab-scroll-card">
            <div class="ab-step-top"><span class="ab-step-icon"><MapPin :size="17" /></span><span class="ab-step-number">02</span></div>
            <h3>Report a road disruption</h3>
            <p>Tell us what happened and which bookings are affected. Add private evidence if you have it.</p>
          </article>
          <article v-reveal class="ab-step ab-scroll-card">
            <div class="ab-step-top"><span class="ab-step-icon"><ShieldCheck :size="17" /></span><span class="ab-step-number">03</span></div>
            <h3>Request coordination</h3>
            <p>An approved coordinator contacts providers and brings options back to you. You decide what to accept.</p>
          </article>
        </div>
      </section>

      <section id="providers" class="ab-container ab-section ab-providers-section">
        <div v-reveal class="ab-section-heading">
          <div>
            <p class="ab-eyebrow">The local network</p>
            <h2>Explore approved providers</h2>
            <p class="ab-section-description">Find approved Butuan City branches that can help with an existing reservation.</p>
          </div>
          <label class="ab-provider-filter">
            <span class="sr-only">Filter providers by category</span>
            <select v-model="selectedCategory">
              <option v-for="category in categories" :key="category" :value="category">{{ category }}</option>
            </select>
          </label>
        </div>
        <div class="ab-grid">
          <article v-for="provider in filteredProviders" :key="provider.id" v-reveal class="ab-provider ab-scroll-card">
            <div class="ab-provider-image">
              <img :src="providerImage(provider)" alt="" @error="ownPicture?.branchId === provider.id && clearOwnPicture()">
              <span class="ab-approved"><ShieldCheck :size="13" /> Approved</span>
            </div>
            <div class="ab-provider-body">
              <p class="ab-provider-category">{{ categoryLabels[provider.category] }}</p>
              <h3>{{ provider.name }}</h3>
              <p class="ab-provider-location"><MapPin :size="13" /> {{ provider.address || provider.barangay }}</p>
              <button type="button" class="ab-provider-link" @click="showProvider(provider)">
                View provider <ArrowRight :size="14" />
              </button>
            </div>
          </article>
        </div>
        <p v-if="loadingProviders" class="ab-provider-empty" role="status">Loading providers…</p>
        <p v-else-if="providerError" class="ab-provider-empty" role="alert">
          {{ providerError }} <button type="button" class="work-link" @click="loadProviders">Retry</button>
        </p>
        <p v-else-if="!filteredProviders.length" class="ab-provider-empty" role="status">No approved providers are listed in this category yet.</p>

        <dialog
          ref="providerDialog"
          class="ab-provider-dialog"
          aria-labelledby="provider-dialog-title"
          @cancel.prevent="closeProviderDialog"
          @keydown.esc.prevent="closeProviderDialog"
          @close="clearSelectedProvider"
        >
          <div v-if="selectedProvider" class="ab-provider-dialog-content">
            <div class="ab-provider-dialog-image">
              <img :src="providerImage(selectedProvider)" alt="" @error="ownPicture?.branchId === selectedProvider.id && clearOwnPicture()">
              <button type="button" class="ab-provider-dialog-close" aria-label="Close provider details" @click="closeProviderDialog">
                <X :size="19" />
              </button>
            </div>
            <div class="ab-provider-dialog-body">
              <span class="ab-approved"><ShieldCheck :size="13" /> Approved</span>
              <h2 id="provider-dialog-title">{{ selectedProvider.name }}</h2>
              <p class="ab-provider-location"><MapPin :size="14" /> {{ categoryLabels[selectedProvider.category] }} · {{ selectedProvider.address || selectedProvider.barangay }}</p>
              <p v-if="selectedProvider.description" class="ab-provider-dialog-description">{{ selectedProvider.description }}</p>
              <dl class="ab-provider-details">
                <div><dt>Location</dt><dd>{{ selectedProvider.address }}</dd></div>
                <div><dt>Public contact</dt><dd>{{ selectedProvider.contact }}</dd></div>
                <div><dt>Support hours</dt><dd>{{ selectedProvider.supportHours || 'Not provided' }}</dd></div>
                <div><dt>Booking policy</dt><dd>{{ selectedProvider.policy || 'Not provided' }}</dd></div>
              </dl>
              <NuxtLink class="ab-button ab-provider-reserve" :to="{ path: '/workspace/register-reservation', query: { providerId: selectedProvider.id } }">
                Register existing reservation <ArrowRight :size="15" />
              </NuxtLink>
              <section class="ab-provider-services" aria-labelledby="provider-services-title">
                <h3 id="provider-services-title">Listed services</h3>
                <p v-if="!selectedProvider.services.length" class="ab-provider-service-empty">No services listed yet.</p>
                <div v-for="service in selectedProvider.services" :key="service.id" class="ab-provider-service">
                  <strong>{{ service.name }}</strong>
                  <span v-if="service.priceCents != null">Indicative {{ money(service.priceCents) }}<template v-if="service.priceUnit"> / {{ service.priceUnit }}</template></span>
                  <p>{{ service.description }}</p>
                </div>
              </section>
            </div>
          </div>
        </dialog>
      </section>

    </main>
    <footer class="ab-footer"><div class="ab-container flex flex-wrap items-center justify-between gap-3"><span class="ab-logo"><img src="/agianbutuan-wordmark.png" alt="AgianButuan"></span><p class="text-xs">Butuan City, Philippines · Road disruption coordination</p></div></footer>
  </div>
</template>
