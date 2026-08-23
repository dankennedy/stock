<script setup lang="ts">
import { computed } from 'vue'
import { formatPercent } from '#shared/format'

const props = defineProps<{ percent: number }>()

const isUp = computed(() => props.percent >= 0)
</script>

<template>
  <!--
    Direction is carried by the glyph and the sign as well as the colour, so the
    red/green pair never has to be distinguished by hue alone.
  -->
  <span class="delta tabular" :class="isUp ? 'up' : 'down'">
    <span aria-hidden="true">{{ isUp ? '▲' : '▼' }}</span>
    {{ formatPercent(percent) }}
    <span class="sr-only">{{ isUp ? 'up' : 'down' }}</span>
  </span>
</template>

<style scoped>
.delta {
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.up {
  color: var(--delta-up);
}

.down {
  color: var(--delta-down);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
