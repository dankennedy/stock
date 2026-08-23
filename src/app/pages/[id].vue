<script setup lang="ts">
import type { Range, TickerSeries } from '#shared/types'
import { RANGE_LABELS } from '#shared/types'
import { formatPrice } from '#shared/format'

const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id))

const range = computed<Range>({
  get: () => (route.query.range as Range) ?? '1y',
  set: (value) => router.replace({ query: { ...route.query, range: value } }),
})

const { data, error } = await useFetch<TickerSeries>(() => `/api/prices/${id.value}`, {
  query: { range },
  watch: [range],
})

useHead({ title: () => (data.value ? `${data.value.ticker.label} — Stock` : 'Stock') })
</script>

<template>
  <main class="page">
    <p class="back">
      <NuxtLink to="/">← All tickers</NuxtLink>
    </p>

    <p v-if="error" class="error">
      {{ error.statusMessage ?? error.message }}
    </p>

    <template v-else-if="data">
      <div class="page-header">
        <div>
          <h1>{{ data.ticker.label }}</h1>
          <p class="subtitle">
            {{ data.ticker.providerSymbol }} ·
            <template v-if="data.ticker.currency === data.displayCurrency">
              {{ data.displayCurrency }}
            </template>
            <template v-else>
              {{ data.ticker.currency }} → {{ data.displayCurrency }} at each date's rate
            </template>
            · {{ data.ticker.market }} · via {{ data.ticker.provider }}
          </p>
        </div>

        <div v-if="data.summary" class="stat">
          <span class="hero tabular">{{ formatPrice(data.summary.last) }}</span>
          <span class="delta-row">
            <DeltaBadge :percent="data.summary.changePercent" />
            <span class="muted">over {{ RANGE_LABELS[range] }}</span>
          </span>
        </div>
      </div>

      <div class="toolbar">
        <RangeSelector v-model="range" />
      </div>

      <div class="card">
        <PriceChart :bars="data.bars" :label="data.ticker.label" :width="1040" :height="340" />
      </div>

      <!-- The table is the accessible equivalent of the chart, not an extra. -->
      <details class="card table-card">
        <summary>Show the underlying data ({{ data.bars.length }} bars)</summary>
        <BarTable :bars="data.bars" :limit="120" />
      </details>
    </template>
  </main>
</template>

<style scoped>
.back {
  font-size: 13px;
  margin: 0 0 12px;
}

.stat {
  text-align: right;
}

.hero {
  display: block;
  font-size: 30px;
  font-weight: 650;
  letter-spacing: -0.02em;
}

.delta-row {
  display: inline-flex;
  gap: 8px;
  align-items: baseline;
  font-size: 13px;
}

.table-card {
  margin-top: 16px;
}

.error {
  color: var(--delta-down);
}
</style>
