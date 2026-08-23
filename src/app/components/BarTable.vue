<script setup lang="ts">
import type { PriceBar } from '#shared/types'
import { formatDate, formatPrice } from '#shared/format'

const props = defineProps<{ bars: PriceBar[]; currency: string; limit?: number }>()

/** Newest first, because the recent end is what people check. */
const rows = computed(() => props.bars.toReversed().slice(0, props.limit ?? 30))
</script>

<template>
  <div class="scroll-x">
    <table>
      <caption class="sr-only">
        Daily closing prices, most recent first
      </caption>
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col">Open</th>
          <th scope="col">High</th>
          <th scope="col">Low</th>
          <th scope="col">Close</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="bar in rows" :key="bar.date">
          <td>{{ formatDate(bar.date) }}</td>
          <td>{{ bar.open === null ? '—' : formatPrice(bar.open, currency) }}</td>
          <td>{{ bar.high === null ? '—' : formatPrice(bar.high, currency) }}</td>
          <td>{{ bar.low === null ? '—' : formatPrice(bar.low, currency) }}</td>
          <td>{{ formatPrice(bar.close, currency) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
