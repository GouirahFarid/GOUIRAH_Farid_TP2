import type { Store } from "../store";
import type { AnimateurNs, Hub } from "./hub";

type AnimateurAuth = { token?: unknown };

export function registerAnimateur(animateur: AnimateurNs, store: Store, hub: Hub, token: string): void {
  animateur.use((socket, next) => {
    const { token: given } = socket.handshake.auth as AnimateurAuth;
    if (!token || given !== token) return next(new Error("Token animateur invalide"));
    next();
  });

  animateur.on("connection", (socket) => {
    socket.emit("overview", store.overview());

    socket.on("poll:open", (payload, ack) => {
      if (typeof ack !== "function") return;
      const opened = store.openPoll(
        payload?.room,
        payload?.question,
        payload?.choices,
        payload?.durationSec ?? null,
      );
      if (!opened.ok) return ack(opened);
      hub.pollOpened(opened.poll, opened.endsAt);
      ack({ ok: true, poll: opened.poll });
    });

    socket.on("poll:close", (payload, ack) => {
      if (typeof ack !== "function") return;
      const closed = store.closePoll(payload?.room);
      if (!closed.ok) return ack(closed);
      hub.pollClosed(closed.poll);
      ack(closed);
    });
  });
}
