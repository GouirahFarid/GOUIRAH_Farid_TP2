<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from "vue";
import { participantSocket, type ParticipantSocket } from "../shared/socket";

const sessionId = crypto.randomUUID();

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

const members = computed(() => (currentRoom.value ? (membersByRoom.value[currentRoom.value] ?? []) : []));

function resetSession() {
  socket.value?.disconnect();
  socket.value = null;
  pseudo.value = null;
  currentRoom.value = null;
  membersByRoom.value = {};
}

function login() {
  loginError.value = null;
  connecting.value = true;
  const next = participantSocket(pseudoInput.value, sessionId);

  next.on("connect", () => {
    connected.value = true;
    connecting.value = false;
  });
  next.on("disconnect", () => {
    connected.value = false;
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

  socket.value = next;
  next.connect();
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
