<script setup lang="ts">
import type { Range, TickerSeries } from '#shared/types'
import { RANGE_LABELS } from '#shared/types'
import { formatPrice } from '#shared/format'

defineProps<{ series: TickerSeries; range: Range }>()
</script>

<template>
  <article class="card">
    <header class="head">
      <div>
        <!-- Single series per chart, so the title carries identity; no legend. -->
        <h2>
          <NuxtLink :to="`/${series.ticker.id}`">{{ series.ticker.label }}</NuxtLink>
        </h2>
        <p class="symbol muted">
          {{ series.ticker.providerSymbol }} · {{ series.ticker.currency }}
        </p>
      </div>

      <div v-if="series.summary" class="stat">
        <span class="hero tabular">{{
          formatPrice(series.summary.last, series.ticker.currency)
        }}</span>
        <span class="delta-row">
          <DeltaBadge :percent="series.summary.changePercent" />
          <span class="muted window">over {{ RANGE_LABELS[range] }}</span>
        </span>
      </div>
    </header>

    <PriceChart
      :bars="series.bars"
      :currency="series.ticker.currency"
      :label="series.ticker.label"
    />

    <footer v-if="series.summary" class="range-row muted">
      Low {{ formatPrice(series.summary.low, series.ticker.currency) }} · High
      {{ formatPrice(series.summary.high, series.ticker.currency) }} · {{ series.bars.length }} bars
    </footer>
  </article>
</template>

<style scoped>
.head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 4px;
}

h2 {
  font-size: 16px;
  font-weight: 600;
  margin: 0;
}

h2 a {
  text-decoration: none;
}

h2 a:hover {
  text-decoration: underline;
}

.symbol {
  font-size: 12px;
  margin: 2px 0 0;
}

.stat {
  text-align: right;
}

.hero {
  display: block;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.01em;
}

.delta-row {
  display: inline-flex;
  gap: 6px;
  align-items: baseline;
}

.window {
  font-size: 12px;
}

.range-row {
  font-size: 12px;
  padding-top: 6px;
  border-top: 1px solid var(--gridline);
}
</style>
