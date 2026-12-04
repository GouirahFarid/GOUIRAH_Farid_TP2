<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from "vue";
import { animateurSocket, type AnimateurSocket } from "../shared/socket";
import type { RoomOverview } from "../shared/types";
import RoomPanel from "./RoomPanel.vue";

const tokenInput = ref("");
const error = ref<string | null>(null);
const connecting = ref(false);
const connected = ref(false);
const authenticated = ref(false);
const socket = shallowRef<AnimateurSocket | null>(null);
const rooms = ref<RoomOverview[]>([]);

function login() {
  const previous = socket.value;
  if (previous) {
    previous.off();
    previous.disconnect();
  }
  error.value = null;
  connecting.value = true;
  const next = animateurSocket(tokenInput.value);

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
      error.value = "Serveur injoignable, nouvelle tentative…";
      return;
    }
    error.value = err.message;
    authenticated.value = false;
    next.disconnect();
    socket.value = null;
  });
  next.on("overview", (data) => {
    error.value = null;
    authenticated.value = true;
    rooms.value = data;
  });

  socket.value = next;
  next.connect();
}

onBeforeUnmount(() => socket.value?.disconnect());
</script>

<template>
  <main class="mx-auto flex min-h-screen max-w-6xl flex-col gap-4 p-4">
    <header class="flex items-center justify-between gap-2">
      <h1 class="text-2xl font-bold">Espace animateur</h1>
      <span
        v-if="authenticated"
        class="rounded-full px-3 py-1 text-xs font-medium"
        :class="connected ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'"
      >
        {{ connected ? "Connecté" : "Reconnexion…" }}
      </span>
    </header>

    <form
      v-if="!authenticated || !socket"
      class="flex max-w-md flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm"
      @submit.prevent="login"
    >
      <label class="text-sm font-medium" for="token">Token animateur</label>
      <input
        id="token"
        v-model="tokenInput"
        type="password"
        autocomplete="current-password"
        class="rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
      />
      <button
        :disabled="connecting"
        class="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        Accéder
      </button>
      <p v-if="error" role="alert" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
        Accès refusé : {{ error }}
      </p>
    </form>

    <div v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <RoomPanel v-for="room in rooms" :key="room.room" :overview="room" :socket="socket" />
    </div>
  </main>
</template>
