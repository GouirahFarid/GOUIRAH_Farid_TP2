import { createServer, type Server as HttpServer } from "node:http";
import express from "express";
import { Server } from "socket.io";
import type { ParticipantServer } from "./realtime/hub";

export type AppOptions = { animateurToken: string };

export function createApp(options: AppOptions): { httpServer: HttpServer; io: ParticipantServer } {
  const app = express();
  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  const httpServer = createServer(app);
  const io: ParticipantServer = new Server(httpServer);

  return { httpServer, io };
}
