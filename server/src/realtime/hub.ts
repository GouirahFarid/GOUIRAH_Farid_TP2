import type { Namespace, Server } from "socket.io";
import type { Store } from "../store";
import type {
  AnimateurClientEvents,
  AnimateurServerEvents,
  ParticipantClientEvents,
  ParticipantServerEvents,
  Poll,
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
  pollOpened(poll: Poll, endsAt: number | null): void;
  pushResults(poll: Poll): void;
  pollClosed(poll: Poll): void;
};

export function createHub(io: ParticipantServer, animateur: AnimateurNs, store: Store): Hub {
  function pushOverview() {
    animateur.emit("overview", store.overview());
  }

  return {
    pushMembers(room) {
      io.to(room).emit("room:members", { room, members: store.members(room) });
    },
    pushOverview,
    pollOpened(poll) {
      io.to(poll.room).emit("poll:state", store.pollState(poll.room, null));
      pushOverview();
    },
    pushResults(poll) {
      io.to(poll.room).emit("poll:results", { pollId: poll.id, results: store.results(poll.id) });
      pushOverview();
    },
    pollClosed(poll) {
      io.to(poll.room).emit("poll:closed", { poll, results: store.results(poll.id) });
      pushOverview();
    },
  };
}
