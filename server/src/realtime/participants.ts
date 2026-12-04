import { ROOMS, type Store } from "../store";
import type { Hub, ParticipantServer } from "./hub";

type ParticipantAuth = { pseudo?: unknown; sessionId?: unknown };

export function registerParticipants(io: ParticipantServer, store: Store, hub: Hub): void {
  io.use((socket, next) => {
    const { pseudo, sessionId } = socket.handshake.auth as ParticipantAuth;
    const check = store.checkPseudo(pseudo, sessionId);
    if (!check.ok) return next(new Error(check.error));

    const session = typeof sessionId === "string" ? sessionId : "";
    store.connect(check.pseudo, session, socket.id);
    socket.data = { pseudo: check.pseudo, sessionId: session, staleSocketId: check.staleSocketId };
    next();
  });

  io.on("connection", (socket) => {
    const { pseudo, staleSocketId } = socket.data;
    if (staleSocketId) io.sockets.sockets.get(staleSocketId)?.disconnect(true);

    const rememberedRoom = store.participant(pseudo)?.room ?? null;
    socket.emit("session", { pseudo, rooms: [...ROOMS], room: rememberedRoom });
    if (rememberedRoom) {
      socket.join(rememberedRoom);
      hub.pushMembers(rememberedRoom);
      socket.emit("poll:state", store.pollState(rememberedRoom, pseudo));
    }
    hub.pushOverview();

    socket.on("room:join", (room, ack) => {
      if (typeof ack !== "function") return;
      const joined = store.join(pseudo, room);
      if (!joined.ok) return ack(joined);

      if (joined.previous && joined.previous !== room) {
        socket.leave(joined.previous);
        hub.pushMembers(joined.previous);
      }
      socket.join(room);
      hub.pushMembers(room);
      hub.pushOverview();
      socket.emit("poll:state", store.pollState(room, pseudo));
      ack({ ok: true, room });
    });

    socket.on("vote", (payload, ack) => {
      if (typeof ack !== "function") return;
      const voted = store.vote(pseudo, payload?.pollId, payload?.choice);
      if (!voted.ok) return ack(voted);
      hub.pushResults(voted.poll);
      ack({ ok: true });
    });

    socket.on("disconnect", () => {
      const participant = store.disconnect(socket.id);
      if (participant?.room) hub.pushMembers(participant.room);
      hub.pushOverview();
    });
  });
}
