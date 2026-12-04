import { createServer, type Server as HttpServer } from "node:http";
import express from "express";
import { Server } from "socket.io";
import { Store } from "./store";
import { createHub, type AnimateurNs, type ParticipantServer } from "./realtime/hub";
import { registerParticipants } from "./realtime/participants";
import { registerAnimateur } from "./realtime/animateur";

export type AppOptions = { animateurToken: string };

export function createApp(options: AppOptions): { httpServer: HttpServer; io: ParticipantServer } {
  const app = express();
  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  const httpServer = createServer(app);
  const io: ParticipantServer = new Server(httpServer, { transports: ["websocket"] });
  const animateur = io.of("/animateur") as unknown as AnimateurNs;
  const store = new Store();
  const hub = createHub(io, animateur, store);

  registerParticipants(io, store, hub);
  registerAnimateur(animateur, store, hub, options.animateurToken);

  return { httpServer, io };
}
