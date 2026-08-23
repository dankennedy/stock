<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PriceBar } from '#shared/types'
import { formatAxisValue, formatDate, formatPrice } from '#shared/format'

const props = defineProps<{
  bars: PriceBar[]
  currency: string
  /** Accessible description; the card title already names the series. */
  label: string
  /**
   * The SVG coordinate space. It scales to the container width, so it should be
   * set close to the real rendered width — otherwise strokes and label text are
   * scaled with it and end up either hairline-thin or oversized.
   */
  width?: number
  height?: number
}>()

// The right gutter is reserved for the value labels, so the plot never runs
// underneath them and the labels need no halo to stay legible.
const PADDING = { top: 14, right: 58, bottom: 24, left: 10 }

const width = computed(() => props.width ?? 360)
const height = computed(() => props.height ?? 190)
const plotWidth = computed(() => width.value - PADDING.left - PADDING.right)
const plotHeight = computed(() => height.value - PADDING.top - PADDING.bottom)

const closes = computed(() => props.bars.map((bar) => bar.close))

const bounds = computed(() => {
  if (closes.value.length === 0) return { min: 0, max: 1 }
  const min = Math.min(...closes.value)
  const max = Math.max(...closes.value)
  // A flat series would divide by zero; give it a nominal band so the line
  // renders through the middle rather than collapsing onto an edge.
  if (min === max)
    return { min: min - Math.abs(min) * 0.05 - 1, max: max + Math.abs(max) * 0.05 + 1 }
  const pad = (max - min) * 0.08
  return { min: min - pad, max: max + pad }
})

function x(index: number): number {
  const count = props.bars.length
  if (count <= 1) return PADDING.left + plotWidth.value / 2
  return PADDING.left + (index / (count - 1)) * plotWidth.value
}

function y(value: number): number {
  const { min, max } = bounds.value
  return PADDING.top + (1 - (value - min) / (max - min)) * plotHeight.value
}

const linePath = computed(() =>
  props.bars.map((bar, index) => `${index === 0 ? 'M' : 'L'}${x(index)} ${y(bar.close)}`).join(' '),
)

/** The wash under the line closes back to the baseline. */
const areaPath = computed(() => {
  if (props.bars.length === 0) return ''
  const base = PADDING.top + plotHeight.value
  return `${linePath.value} L${x(props.bars.length - 1)} ${base} L${x(0)} ${base} Z`
})

/** Four evenly spaced date ticks — enough to orient, never enough to collide. */
const xTicks = computed(() => {
  const count = props.bars.length
  if (count === 0) return []
  const wanted = Math.min(4, count)
  return Array.from({ length: wanted }, (_, slot) => {
    const index = Math.round((slot / Math.max(wanted - 1, 1)) * (count - 1))
    return { index, bar: props.bars[index]! }
  })
})

/** Three gridlines: low, mid, high. Recessive hairlines, labelled at the ends. */
const yTicks = computed(() => {
  const { min, max } = bounds.value
  return [max, (min + max) / 2, min].map((value) => ({ value, y: y(value) }))
})

const hoverIndex = ref<number | null>(null)
const hovered = computed(() =>
  hoverIndex.value === null ? null : (props.bars[hoverIndex.value] ?? null),
)

/** Maps a pointer position to the nearest bar index. */
function onPointerMove(event: PointerEvent) {
  const svg = event.currentTarget as SVGSVGElement
  const rect = svg.getBoundingClientRect()
  if (rect.width === 0 || props.bars.length === 0) return
  const ratio = (event.clientX - rect.left) / rect.width
  const svgX = ratio * width.value
  const position = (svgX - PADDING.left) / plotWidth.value
  hoverIndex.value = Math.min(
    props.bars.length - 1,
    Math.max(0, Math.round(position * (props.bars.length - 1))),
  )
}

/** Keeps the tooltip inside the plot instead of clipping at the edges. */
const tooltipX = computed(() => {
  if (hoverIndex.value === null) return 0
  const raw = x(hoverIndex.value)
  const TOOLTIP_WIDTH = 150
  return Math.min(Math.max(raw - TOOLTIP_WIDTH / 2, 0), width.value - TOOLTIP_WIDTH)
})

const tickShortDate = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  )
</script>

<template>
  <div class="chart">
    <p v-if="bars.length === 0" class="empty muted">No data collected yet for this timeframe.</p>

    <svg
      v-else
      class="plot"
      :viewBox="`0 0 ${width} ${height}`"
      role="img"
      :aria-label="`${label} price over time, ${bars.length} daily closes. Use the table below for exact values.`"
      @pointermove="onPointerMove"
      @pointerleave="hoverIndex = null"
    >
      <!-- Recessive gridlines behind the marks. -->
      <line
        v-for="tick in yTicks"
        :key="`grid-${tick.value}`"
        :x1="PADDING.left"
        :x2="width - PADDING.right"
        :y1="tick.y"
        :y2="tick.y"
        class="gridline"
      />

      <path :d="areaPath" class="area" />
      <path :d="linePath" class="line" />

      <!-- Crosshair layer. -->
      <template v-if="hoverIndex !== null && hovered">
        <line
          :x1="x(hoverIndex)"
          :x2="x(hoverIndex)"
          :y1="PADDING.top"
          :y2="PADDING.top + plotHeight"
          class="crosshair"
        />
        <!-- 2px surface ring keeps the marker legible over the line. -->
        <circle :cx="x(hoverIndex)" :cy="y(hovered.close)" r="5" class="marker" />

        <g :transform="`translate(${tooltipX}, 4)`" class="tooltip">
          <rect width="150" height="40" rx="6" />
          <text x="10" y="16" class="tooltip-date">{{ formatDate(hovered.date) }}</text>
          <text x="10" y="32" class="tooltip-value">
            {{ formatPrice(hovered.close, currency) }}
          </text>
        </g>
      </template>

      <!-- Axis labels last, so they sit above the wash. -->
      <text
        v-for="tick in yTicks"
        :key="`ylabel-${tick.value}`"
        :x="width - 8"
        :y="tick.y - 4"
        class="axis-label"
        text-anchor="end"
      >
        {{ formatAxisValue(tick.value, currency, bounds.max) }}
      </text>

      <text
        v-for="tick in xTicks"
        :key="`xlabel-${tick.index}`"
        :x="x(tick.index)"
        :y="height - 6"
        class="axis-label"
        :text-anchor="
          tick.index === 0 ? 'start' : tick.index === bars.length - 1 ? 'end' : 'middle'
        "
      >
        {{ tickShortDate(tick.bar.date) }}
      </text>
    </svg>
  </div>
</template>

<style scoped>
.chart {
  position: relative;
}

.plot {
  display: block;
  width: 100%;
  height: auto;
  touch-action: none;
}

.empty {
  font-size: 13px;
  margin: 24px 0 32px;
}

.gridline {
  stroke: var(--gridline);
  stroke-width: 1;
}

.area {
  fill: var(--series-1-wash);
  stroke: none;
}

.line {
  fill: none;
  stroke: var(--series-1);
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.crosshair {
  stroke: var(--baseline);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.marker {
  fill: var(--series-1);
  stroke: var(--surface-1);
  stroke-width: 2;
}

.tooltip rect {
  fill: var(--surface-1);
  stroke: var(--border);
  stroke-width: 1;
}

.tooltip text {
  font-size: 12px;
}

.tooltip-date {
  fill: var(--text-secondary);
}

.tooltip-value {
  fill: var(--text-primary);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.axis-label {
  fill: var(--text-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
</style>
