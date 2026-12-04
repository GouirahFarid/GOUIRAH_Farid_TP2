<script setup lang="ts">
import { computed } from "vue";
import type { Results } from "./types";

const props = defineProps<{ choices: string[]; results: Results; highlight?: string | null }>();

const total = computed(() => props.choices.reduce((sum, choice) => sum + (props.results[choice] ?? 0), 0));

function percent(choice: string): number {
  if (total.value === 0) return 0;
  return Math.round(((props.results[choice] ?? 0) / total.value) * 100);
}
</script>

<template>
  <div>
    <ul class="flex flex-col gap-2">
      <li v-for="choice in choices" :key="choice">
        <div class="mb-1 flex justify-between gap-2 text-sm">
          <span :class="{ 'font-semibold text-indigo-700': choice === highlight }">
            {{ choice }}<span v-if="choice === highlight"> · votre vote</span>
          </span>
          <span class="tabular-nums text-slate-600">{{ results[choice] ?? 0 }} · {{ percent(choice) }} %</span>
        </div>
        <div class="h-2.5 overflow-hidden rounded-full bg-slate-200">
          <div
            class="h-full rounded-full transition-all duration-500"
            :class="choice === highlight ? 'bg-indigo-600' : 'bg-indigo-400'"
            :style="{ width: `${percent(choice)}%` }"
          />
        </div>
      </li>
    </ul>
    <p class="mt-2 text-xs text-slate-500">{{ total }} vote{{ total > 1 ? "s" : "" }}</p>
  </div>
</template>
