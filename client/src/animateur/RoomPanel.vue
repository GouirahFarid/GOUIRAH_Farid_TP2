<script setup lang="ts">
import { computed, ref } from "vue";
import type { AnimateurSocket } from "../shared/socket";
import type { RoomOverview } from "../shared/types";
import ResultsBars from "../shared/ResultsBars.vue";
import { formatSeconds, useCountdown } from "../shared/useCountdown";

const MAX_CHOICES = 4;
const MIN_CHOICES = 2;

const props = defineProps<{ overview: RoomOverview; socket: AnimateurSocket }>();

const question = ref("");
const choices = ref<string[]>(["", ""]);
const duration = ref<number | "">("");
const pending = ref(false);
const closing = ref(false);
const feedback = ref<{ ok: boolean; text: string } | null>(null);

const isOpen = computed(() => props.overview.poll?.open === true);
const remaining = useCountdown(() => (isOpen.value ? props.overview.endsAt : null));

const messageTarget = ref<string | null>(null);
const messageText = ref("");

function durationSec(): number | null {
  return duration.value === "" ? null : duration.value;
}

function startMessage(pseudo: string) {
  messageTarget.value = pseudo;
  messageText.value = "";
}

function sendMessage() {
  const pseudo = messageTarget.value;
  if (!pseudo) return;
  props.socket.emit("private:send", { room: props.overview.room, pseudo, text: messageText.value }, (res) => {
    if (!res.ok) {
      feedback.value = { ok: false, text: res.error };
      return;
    }
    feedback.value = { ok: true, text: `Message envoyé à ${pseudo}` };
    messageTarget.value = null;
    messageText.value = "";
  });
}

function addChoice() {
  if (choices.value.length < MAX_CHOICES) choices.value.push("");
}

function removeChoice(index: number) {
  if (choices.value.length > MIN_CHOICES) choices.value.splice(index, 1);
}

function openPoll() {
  const payload = {
    room: props.overview.room,
    question: question.value,
    choices: [...choices.value],
    durationSec: durationSec(),
  };
  pending.value = true;
  props.socket.emit(
    "poll:open",
    payload,
    (res) => {
      pending.value = false;
      if (!res.ok) {
        feedback.value = { ok: false, text: res.error };
        return;
      }
      feedback.value = { ok: true, text: `Sondage ouvert dans ${res.poll.room}` };
      question.value = "";
      choices.value = ["", ""];
      duration.value = "";
    },
  );
}

function closePoll() {
  if (closing.value) return;
  closing.value = true;
  props.socket.emit("poll:close", { room: props.overview.room }, (res) => {
    closing.value = false;
    feedback.value = res.ok ? { ok: true, text: "Sondage clos, résultats finaux envoyés" } : { ok: false, text: res.error };
  });
}
</script>

<template>
  <article class="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm">
    <header class="flex items-center justify-between gap-2">
      <h2 class="text-lg font-semibold capitalize">{{ overview.room }}</h2>
      <div class="flex flex-wrap justify-end gap-1.5 text-xs font-medium">
        <span class="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
          {{ overview.members.length }} présent{{ overview.members.length > 1 ? "s" : "" }}
        </span>
        <span v-if="overview.poll" class="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700">
          {{ overview.votedCount }} {{ overview.votedCount > 1 ? "ont voté" : "a voté" }}
        </span>
      </div>
    </header>

    <section v-if="overview.poll" class="rounded-xl border border-slate-200 p-3">
      <div class="mb-3 flex items-start justify-between gap-2">
        <p class="font-medium">{{ overview.poll.question }}</p>
        <span
          class="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium"
          :class="isOpen ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'"
        >
          {{ isOpen ? "Ouvert" : "Clos" }}
        </span>
      </div>
      <p v-if="remaining !== null" class="mb-3 text-sm font-medium text-amber-700 tabular-nums">
        Clôture automatique dans {{ formatSeconds(remaining) }}
      </p>
      <ResultsBars :choices="overview.poll.choices" :results="overview.results" />
      <button
        v-if="isOpen"
        type="button"
        class="mt-3 w-full rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
        :disabled="closing"
        @click="closePoll"
      >
        Clore le sondage
      </button>
    </section>
    <p v-else class="text-sm text-slate-500">Aucun sondage dans cette salle.</p>

    <section>
      <h3 class="mb-2 text-sm font-semibold text-slate-700">Présents</h3>
      <p v-if="overview.members.length === 0" class="text-sm text-slate-500">Personne dans cette salle.</p>
      <ul v-else class="flex flex-col gap-1">
        <li
          v-for="member in overview.members"
          :key="member"
          class="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm"
        >
          <span>{{ member }}</span>
          <button
            type="button"
            class="text-xs font-medium text-indigo-600 hover:underline"
            @click="startMessage(member)"
          >
            Message
          </button>
        </li>
      </ul>
      <form v-if="messageTarget" class="mt-2 flex gap-2" @submit.prevent="sendMessage">
        <input
          v-model="messageText"
          :placeholder="`Message à ${messageTarget}`"
          class="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <button class="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700">
          Envoyer
        </button>
        <button
          type="button"
          class="rounded-lg px-2 text-sm text-slate-500 hover:bg-slate-100"
          @click="messageTarget = null"
        >
          Annuler
        </button>
      </form>
    </section>

    <form class="flex flex-col gap-2 border-t border-slate-100 pt-3" @submit.prevent="openPoll">
      <h3 class="text-sm font-semibold text-slate-700">Nouveau sondage</h3>
      <input
        v-model="question"
        placeholder="Question"
        class="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
      />
      <div v-for="(_, index) in choices" :key="index" class="flex gap-2">
        <input
          v-model="choices[index]"
          :placeholder="`Choix ${index + 1}`"
          class="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <button
          v-if="choices.length > MIN_CHOICES"
          type="button"
          aria-label="Retirer ce choix"
          class="rounded-lg border border-slate-300 px-3 text-sm text-slate-500 hover:bg-slate-50"
          @click="removeChoice(index)"
        >
          ✕
        </button>
      </div>
      <label class="flex items-center gap-2 text-sm text-slate-600">
        Durée (s, optionnelle)
        <input
          v-model="duration"
          type="number"
          min="1"
          max="3600"
          placeholder="—"
          class="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </label>
      <div class="flex flex-wrap gap-2">
        <button
          v-if="choices.length < MAX_CHOICES"
          type="button"
          class="rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50"
          @click="addChoice"
        >
          + Ajouter un choix
        </button>
        <button
          :disabled="pending"
          class="ml-auto rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          Ouvrir le sondage
        </button>
      </div>
    </form>

    <p
      v-if="feedback"
      role="status"
      class="rounded-lg px-3 py-2 text-sm"
      :class="feedback.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'"
    >
      {{ feedback.text }}
    </p>
  </article>
</template>
