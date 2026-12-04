<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from "vue";
import { participantSocket, type ParticipantSocket } from "../shared/socket";
import { createSessionId } from "../shared/sessionId";
import type { PollState } from "../shared/types";
import PollCard from "./PollCard.vue";

const sessionId = createSessionId();

const pseudoInput = ref("");
const loginError = ref<string | null>(null);
const connecting = ref(false);
const socket = shallowRef<ParticipantSocket | null>(null);
const connected = ref(false);

const pseudo = ref<string | null>(null);
const rooms = ref<string[]>([]);
const currentRoom = ref<string | null>(null);
const roomError = ref<string | null>(null);
const membersByRoom = ref<Record<string, string[]>>({});
const pollState = ref<PollState | null>(null);
const voteFeedback = ref<{ ok: boolean; text: string } | null>(null);
const votePending = ref(false);
const privateMessages = ref<{ id: number; text: string; at: number }[]>([]);
let nextMessageId = 0;

function dismissMessage(id: number) {
  privateMessages.value = privateMessages.value.filter((message) => message.id !== id);
}

function formatTime(at: number): string {
  return new Date(at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

const members = computed(() => (currentRoom.value ? (membersByRoom.value[currentRoom.value] ?? []) : []));

function resetSession() {
  socket.value?.disconnect();
  socket.value = null;
  pseudo.value = null;
  currentRoom.value = null;
  membersByRoom.value = {};
  pollState.value = null;
}

function login() {
  const previous = socket.value;
  if (previous) {
    previous.off();
    previous.disconnect();
  }
  loginError.value = null;
  connecting.value = true;
  const next = participantSocket(pseudoInput.value, sessionId);

  next.on("connect", () => {
    connected.value = true;
    connecting.value = false;
  });
  next.on("disconnect", (reason) => {
    connected.value = false;
    if (reason === "io server disconnect") {
      loginError.value = "Session fermée par le serveur, reconnectez-vous";
      resetSession();
    }
  });
  next.on("connect_error", (err) => {
    connecting.value = false;
    if (next.active) {
      loginError.value = "Serveur injoignable, nouvelle tentative…";
      return;
    }
    loginError.value = err.message;
    resetSession();
  });
  next.on("session", (data) => {
    loginError.value = null;
    pseudo.value = data.pseudo;
    rooms.value = data.rooms;
    currentRoom.value = data.room;
  });
  next.on("room:members", (data) => {
    membersByRoom.value = { ...membersByRoom.value, [data.room]: data.members };
  });
  next.on("poll:state", (state) => {
    pollState.value = state;
    voteFeedback.value = null;
  });
  next.on("poll:results", ({ pollId, results }) => {
    if (pollState.value?.poll.id === pollId) pollState.value = { ...pollState.value, results };
  });
  next.on("poll:closed", ({ poll, results }) => {
    const myVote = pollState.value?.poll.id === poll.id ? pollState.value.myVote : null;
    pollState.value = { poll, results, myVote, endsAt: null };
  });
  next.on("private:message", ({ text, at }) => {
    privateMessages.value = [...privateMessages.value, { id: nextMessageId++, text, at }];
  });

  socket.value = next;
  next.connect();
}

function vote(choice: string) {
  const current = socket.value;
  const state = pollState.value;
  if (!current || !state || votePending.value) return;
  votePending.value = true;
  current.emit("vote", { pollId: state.poll.id, choice }, (res) => {
    votePending.value = false;
    if (!res.ok) {
      voteFeedback.value = { ok: false, text: `Vote refusé : ${res.error}` };
      return;
    }
    voteFeedback.value = { ok: true, text: `Vote enregistré pour « ${choice} »` };
    if (pollState.value?.poll.id === state.poll.id) pollState.value = { ...pollState.value, myVote: choice };
  });
}

function joinRoom(room: string) {
  const current = socket.value;
  if (!current) return;
  roomError.value = null;
  current.emit("room:join", room, (res) => {
    if (!res.ok) {
      roomError.value = res.error;
      return;
    }
    currentRoom.value = res.room;
  });
}

onBeforeUnmount(() => socket.value?.disconnect());
</script>

<template>
  <main class="mx-auto flex min-h-screen max-w-xl flex-col gap-4 p-4">
    <header class="flex items-center justify-between gap-2">
      <h1 class="text-2xl font-bold">Sondages en direct</h1>
      <span
        v-if="pseudo"
        class="rounded-full px-3 py-1 text-xs font-medium"
        :class="connected ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'"
      >
        {{ connected ? "Connecté" : "Reconnexion…" }}
      </span>
    </header>

    <ul v-if="privateMessages.length" class="flex flex-col gap-2">
      <li
        v-for="message in privateMessages"
        :key="message.id"
        role="status"
        class="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm"
      >
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-amber-700">
            Message privé de l'animateur · {{ formatTime(message.at) }}
          </p>
          <p>{{ message.text }}</p>
        </div>
        <button
          type="button"
          aria-label="Fermer le message"
          class="text-amber-700 hover:text-amber-900"
          @click="dismissMessage(message.id)"
        >
          ✕
        </button>
      </li>
    </ul>

    <form v-if="!pseudo" class="flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm" @submit.prevent="login">
      <label class="text-sm font-medium" for="pseudo">Votre pseudo</label>
      <input
        id="pseudo"
        v-model="pseudoInput"
        autocomplete="nickname"
        placeholder="ex. Ada"
        class="rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
      />
      <button
        :disabled="connecting"
        class="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        Entrer
      </button>
      <p v-if="loginError" role="alert" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
        Connexion refusée : {{ loginError }}
      </p>
    </form>

    <template v-else>
      <p class="text-sm text-slate-600">
        Connecté en tant que <strong>{{ pseudo }}</strong>
      </p>

      <section class="rounded-2xl bg-white p-4 shadow-sm">
        <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Salles</h2>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="room in rooms"
            :key="room"
            type="button"
            class="rounded-lg border px-3 py-2 text-sm font-medium capitalize"
            :class="
              room === currentRoom
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-300 hover:border-indigo-400'
            "
            @click="joinRoom(room)"
          >
            {{ room }}
          </button>
        </div>
        <p v-if="roomError" role="alert" class="mt-2 text-sm text-red-700">{{ roomError }}</p>
      </section>

      <PollCard v-if="currentRoom && pollState" :state="pollState" :feedback="voteFeedback" :pending="votePending" @vote="vote" />
      <p
        v-else-if="currentRoom"
        class="rounded-2xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500"
      >
        En attente d'un sondage de l'animateur…
      </p>

      <section v-if="currentRoom" class="rounded-2xl bg-white p-4 shadow-sm">
        <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Présents dans {{ currentRoom }} ({{ members.length }})
        </h2>
        <ul class="flex flex-wrap gap-2">
          <li
            v-for="member in members"
            :key="member"
            class="rounded-full bg-slate-100 px-3 py-1 text-sm"
            :class="{ 'font-semibold text-indigo-700': member === pseudo }"
          >
            {{ member }}
          </li>
        </ul>
      </section>
      <p v-else class="text-sm text-slate-500">Choisissez une salle pour participer.</p>
    </template>
  </main>
</template>
