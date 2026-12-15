<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import type { LocationQueryRaw } from 'vue-router'

defineProps<{ title: string; subtitle: string; showHomeLink?: boolean; signInQuery?: LocationQueryRaw }>()
</script>

<template>
  <div class="auth-page">
    <aside class="cover-panel">
      <div class="cover-content">
        <h2>Travel assistance <span>in Butuan City</span></h2>
        <p class="cover-description">
          Get help with existing reservations when a road disruption changes your plans.
        </p>
      </div>
    </aside>

    <main id="main-content" class="form-panel">
      <header class="form-top">
        <NuxtLink class="brand" to="/">
          <img src="/agianbutuan-wordmark.png" alt="AgianButuan">
        </NuxtLink>
      </header>

      <div class="form-container">
        <section class="form-card">
          <header class="form-header">
            <h1 class="form-title">{{ title }}</h1>
            <p class="form-subtitle">{{ subtitle }}</p>
          </header>

          <slot />

          <footer v-if="signInQuery" class="auth-directory">
            <NuxtLink class="auth-back-link" :to="{ path: '/login', query: signInQuery }" aria-label="Back to Sign In">
              <ArrowLeft :size="20" aria-hidden="true" />
              <span aria-hidden="true">Back to Sign In</span>
            </NuxtLink>
          </footer>
          <footer v-if="showHomeLink" class="auth-directory">
            <NuxtLink class="auth-back-link" to="/" aria-label="Back to Homepage">
              <ArrowLeft :size="20" aria-hidden="true" />
              <span aria-hidden="true">Back to Homepage</span>
            </NuxtLink>
          </footer>
        </section>
      </div>
    </main>
  </div>
</template>

<style scoped>
.auth-page {
  background: radial-gradient(ellipse at 85% 12%, #dceff5 0, transparent 43%),
    linear-gradient(145deg, #f3f8fb, #edf5f8 78%, #e2eff4);
  color: var(--ab-deep);
}

.cover-panel {
  width: 44%;
  padding-inline: clamp(32px, 5vw, 96px);
}

.cover-content h2 {
  font-size: clamp(34px, 4.2vw, 68px);
  max-width: 14ch;
}

.cover-content h2 span {
  color: #b4d3ff;
  display: block;
}

.cover-description {
  margin-top: 24px;
  max-width: 39ch;
}

.form-panel {
  padding: clamp(28px, 5vh, 56px) clamp(24px, 5vw, 80px) 36px;
  background: transparent;
}

.form-top {
  justify-content: center;
}

.brand {
  font-size: clamp(22px, 2vw, 28px);
}

.form-container {
  padding-top: clamp(28px, 5vh, 64px);
  place-items: start center;
}

.form-card {
  width: min(100%, 460px);
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.form-header {
  text-align: center;
  margin-bottom: 30px;
}

.form-subtitle {
  font-size: 14px;
}

.form-card :deep(.form-input) {
  background: rgb(255 255 255 / .28);
}

.form-card :deep(.form-footer) {
  text-align: center;
  margin-top: 24px;
}

.auth-directory {
  margin-top: 24px;
  text-align: center;
}

.auth-back-link {
  display: inline-flex;
  min-width: 44px;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  padding-inline: 11px;
  color: var(--ab-brand);
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}

.auth-back-link span {
  max-width: 0;
  overflow: hidden;
  opacity: 0;
  white-space: nowrap;
  transition: max-width .2s ease, opacity .2s ease, margin-inline-start .2s ease;
}

.auth-back-link:is(:hover, :focus-visible) { background: #dceef4; }
.auth-back-link:is(:hover, :focus-visible) span { max-width: 140px; margin-inline-start: 7px; opacity: 1; }

@media (hover: none) {
  .auth-back-link span { max-width: 140px; margin-inline-start: 7px; opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .auth-back-link span { transition: none; }
}

@media (max-width: 767px) {
  .form-panel {
    padding-inline: 22px;
  }

  .form-container {
    padding-top: 36px;
  }
}
</style>
