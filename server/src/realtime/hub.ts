import type { Namespace, Server } from "socket.io";
import type { Store } from "../store";
import type {
  AnimateurClientEvents,
  AnimateurServerEvents,
  ParticipantClientEvents,
  ParticipantServerEvents,
  SocketData,
} from "../types";

export type ParticipantServer = Server<
  ParticipantClientEvents,
  ParticipantServerEvents,
  Record<string, never>,
  SocketData
>;

export type AnimateurNs = Namespace<
  AnimateurClientEvents,
  AnimateurServerEvents,
  Record<string, never>,
  Record<string, never>
>;

export type Hub = {
  pushMembers(room: string): void;
  pushOverview(): void;
};

export function createHub(io: ParticipantServer, animateur: AnimateurNs, store: Store): Hub {
  return {
    pushMembers(room) {
      io.to(room).emit("room:members", { room, members: store.members(room) });
    },
    pushOverview() {
      animateur.emit("overview", store.overview());
    },
  };
}
