<script setup lang="ts">
import type { Range, TickerSeries } from '#shared/types'

useHead({ title: 'Stock — tracked prices' })

// The range lives in the URL so a timeframe can be linked and shared.
const route = useRoute()
const router = useRouter()

const range = computed<Range>({
  get: () => (route.query.range as Range) ?? '1m',
  set: (value) => router.replace({ query: { ...route.query, range: value } }),
})

const { data, status, error } = await useFetch<{ range: Range; series: TickerSeries[] }>(
  '/api/series',
  { query: { range }, watch: [range] },
)
</script>

<template>
  <main class="page">
    <div class="page-header">
      <h1>Tracked prices</h1>
      <NuxtLink to="/admin" class="muted admin-link">Manage tickers</NuxtLink>
    </div>
    <p class="subtitle">
      Daily closes collected once a day, shown in GBP. Non-sterling prices are converted at the rate
      for each bar's own date. Each chart has its own price axis — the values are not comparable
      across cards.
    </p>

    <div class="toolbar">
      <RangeSelector v-model="range" />
      <span v-if="status === 'pending'" class="muted">Loading…</span>
    </div>

    <p v-if="error" class="error">
      Could not load prices: {{ error.statusMessage ?? error.message }}
    </p>

    <div v-else-if="data" class="grid">
      <TickerCard
        v-for="series in data.series"
        :key="series.ticker.id"
        :series="series"
        :range="range"
      />
    </div>

    <p v-if="data && data.series.length === 0" class="muted">
      No tickers are being tracked yet. Add one from
      <NuxtLink to="/admin">Manage tickers</NuxtLink>.
    </p>
  </main>
</template>

<style scoped>
.admin-link {
  font-size: 13px;
}

.error {
  color: var(--delta-down);
}
</style>
