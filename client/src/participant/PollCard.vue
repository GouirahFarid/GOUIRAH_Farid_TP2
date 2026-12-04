<script setup lang="ts">
import ResultsBars from "../shared/ResultsBars.vue";
import type { PollState } from "../shared/types";

defineProps<{ state: PollState; feedback: { ok: boolean; text: string } | null }>();
const emit = defineEmits<{ vote: [choice: string] }>();
</script>

<template>
  <section class="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm">
    <div class="flex items-start justify-between gap-2">
      <h2 class="text-lg font-semibold">{{ state.poll.question }}</h2>
      <span
        class="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium"
        :class="state.poll.open ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'"
      >
        {{ state.poll.open ? "En cours" : "Clos" }}
      </span>
    </div>

    <div v-if="state.poll.open" class="grid gap-2 sm:grid-cols-2">
      <button
        v-for="choice in state.poll.choices"
        :key="choice"
        type="button"
        class="rounded-xl border-2 px-4 py-3 text-left font-medium transition"
        :class="
          choice === state.myVote
            ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
            : 'border-slate-200 hover:border-indigo-400 hover:bg-indigo-50'
        "
        @click="emit('vote', choice)"
      >
        {{ choice }}
      </button>
    </div>

    <p
      v-if="feedback"
      :role="feedback.ok ? 'status' : 'alert'"
      class="rounded-lg px-3 py-2 text-sm"
      :class="feedback.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'"
    >
      {{ feedback.text }}
    </p>
    <p v-if="!state.poll.open" class="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700">
      Sondage clos — résultats finaux
    </p>

    <ResultsBars :choices="state.poll.choices" :results="state.results" :highlight="state.myVote" />
  </section>
</template>
