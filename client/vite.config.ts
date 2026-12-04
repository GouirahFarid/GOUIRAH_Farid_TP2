import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  build: {
    rollupOptions: {
      input: { main: "index.html", animateur: "animateur.html" },
    },
  },
  test: {
    environment: "happy-dom",
  },
  server: {
    port: 3000,
    proxy: {
      "/socket.io": { target: "http://localhost:4000", ws: true },
    },
  },
});
