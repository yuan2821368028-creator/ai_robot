<script setup lang="ts">
import { computed } from 'vue';

interface Datum {
  label: string;
  value: number;
  color?: string;
}
interface ChartSpec {
  type?: 'bar' | 'pie' | 'progress';
  title?: string;
  unit?: string;
  data?: Datum[];
}

const props = defineProps<{ spec: ChartSpec }>();

const PALETTE = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#84cc16',
];

const type = computed(() => props.spec?.type ?? 'bar');
const unit = computed(() => props.spec?.unit ?? '');
const data = computed<Datum[]>(() =>
  (props.spec?.data ?? []).filter(
    (d) => d && typeof d.value === 'number' && !Number.isNaN(d.value),
  ),
);
const total = computed(() =>
  data.value.reduce((s, d) => s + Math.max(d.value, 0), 0),
);
const maxV = computed(() => Math.max(1, ...data.value.map((d) => d.value)));
function colorOf(d: Datum, i: number) {
  return d.color || PALETTE[i % PALETTE.length];
}
function fmt(v: number) {
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

// 甜甜圈分片（stroke-dasharray 法，无弧线数学误差）
const R = 56;
const SW = 26;
const CIRC = 2 * Math.PI * R;
const slices = computed(() => {
  let acc = 0;
  return data.value.map((d, i) => {
    const frac = total.value > 0 ? Math.max(d.value, 0) / total.value : 0;
    const s = {
      d,
      color: colorOf(d, i),
      dash: `${frac * CIRC} ${CIRC}`,
      offset: -acc * CIRC,
      pct: Math.round(frac * 100),
    };
    acc += frac;
    return s;
  });
});

function barPct(v: number) {
  return maxV.value > 0 ? Math.round((Math.max(v, 0) / maxV.value) * 100) : 0;
}
function progPct(v: number) {
  return Math.max(0, Math.min(100, Math.round(v)));
}
</script>

<template>
  <div v-if="data.length" class="cb">
    <div v-if="spec.title" class="cb-title">{{ spec.title }}</div>

    <!-- 饼/环形：分布占比 -->
    <div v-if="type === 'pie'" class="cb-pie">
      <svg viewBox="0 0 160 160" class="cb-svg">
        <g transform="rotate(-90 80 80)">
          <circle cx="80" cy="80" :r="R" fill="none" stroke="hsl(var(--muted))" :stroke-width="SW" opacity="0.35" />
          <circle
            v-for="(s, i) in slices"
            :key="i"
            cx="80"
            cy="80"
            :r="R"
            fill="none"
            :stroke="s.color"
            :stroke-width="SW"
            :stroke-dasharray="s.dash"
            :stroke-dashoffset="s.offset"
          />
        </g>
        <text x="80" y="76" text-anchor="middle" class="cb-center-n">{{ fmt(total) }}</text>
        <text x="80" y="94" text-anchor="middle" class="cb-center-l">合计{{ unit }}</text>
      </svg>
      <div class="cb-legend">
        <div v-for="(s, i) in slices" :key="i" class="cb-leg-row">
          <span class="cb-dot" :style="{ background: s.color }"></span>
          <span class="cb-leg-label">{{ s.d.label }}</span>
          <span class="cb-leg-val">{{ fmt(s.d.value) }}{{ unit }} · {{ s.pct }}%</span>
        </div>
      </div>
    </div>

    <!-- 条形：对比/排名 -->
    <div v-else-if="type === 'bar'" class="cb-bars">
      <div v-for="(d, i) in data" :key="i" class="cb-bar-row">
        <span class="cb-bar-label" :title="d.label">{{ d.label }}</span>
        <span class="cb-bar-track">
          <span class="cb-bar-fill" :style="{ width: barPct(d.value) + '%', background: colorOf(d, i) }"></span>
        </span>
        <span class="cb-bar-val">{{ fmt(d.value) }}{{ unit }}</span>
      </div>
    </div>

    <!-- 进度：完成度百分比（value 即 0–100） -->
    <div v-else class="cb-bars">
      <div v-for="(d, i) in data" :key="i" class="cb-bar-row">
        <span class="cb-bar-label" :title="d.label">{{ d.label }}</span>
        <span class="cb-bar-track">
          <span
            class="cb-bar-fill"
            :style="{ width: progPct(d.value) + '%', background: progPct(d.value) >= 80 ? '#10b981' : progPct(d.value) >= 40 ? '#3b82f6' : '#f59e0b' }"
          ></span>
        </span>
        <span class="cb-bar-val">{{ progPct(d.value) }}%</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cb {
  padding: 12px 14px;
  margin: 8px 0;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border));
  border-radius: 10px;
}
.cb-title {
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 600;
  color: hsl(var(--foreground));
}
.cb-pie {
  display: flex;
  gap: 14px;
  align-items: center;
}
.cb-svg {
  flex-shrink: 0;
  width: 116px;
  height: 116px;
}
.cb-center-n {
  font-size: 22px;
  font-weight: 700;
  fill: hsl(var(--foreground));
}
.cb-center-l {
  font-size: 10px;
  fill: hsl(var(--muted-foreground));
}
.cb-legend {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.cb-leg-row {
  display: flex;
  gap: 7px;
  align-items: center;
  font-size: 12.5px;
}
.cb-dot {
  flex-shrink: 0;
  width: 10px;
  height: 10px;
  border-radius: 3px;
}
.cb-leg-label {
  flex: 1;
  overflow: hidden;
  color: hsl(var(--foreground));
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cb-leg-val {
  flex-shrink: 0;
  color: hsl(var(--muted-foreground));
}
.cb-bars {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.cb-bar-row {
  display: flex;
  gap: 10px;
  align-items: center;
  font-size: 12.5px;
}
.cb-bar-label {
  flex-shrink: 0;
  width: 96px;
  overflow: hidden;
  color: hsl(var(--foreground));
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cb-bar-track {
  flex: 1;
  height: 18px;
  overflow: hidden;
  background: hsl(var(--muted) / 50%);
  border-radius: 5px;
}
.cb-bar-fill {
  display: block;
  height: 100%;
  border-radius: 5px;
  transition: width 0.4s ease;
}
.cb-bar-val {
  flex-shrink: 0;
  min-width: 44px;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--muted-foreground));
  text-align: right;
}
</style>
