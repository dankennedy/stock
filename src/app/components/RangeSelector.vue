<script setup lang="ts">
import { RANGES, RANGE_LABELS, type Range } from '#shared/types'

const model = defineModel<Range>({ required: true })
</script>

<template>
  <div class="segmented" role="group" aria-label="Timeframe">
    <button
      v-for="range in RANGES"
      :key="range"
      type="button"
      :aria-pressed="model === range"
      @click="model = range"
    >
      {{ RANGE_LABELS[range] }}
    </button>
  </div>
</template>
