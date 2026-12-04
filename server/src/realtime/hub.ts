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
  sendPrivate(socketId: string, text: string): void;
};

export function createHub(io: ParticipantServer, animateur: AnimateurNs, store: Store): Hub {
  function pushOverview() {
    animateur.emit("overview", store.overview());
  }

  function pollClosed(poll: Poll) {
    io.to(poll.room).emit("poll:closed", { poll, results: store.results(poll.id) });
    pushOverview();
  }

  function scheduleClose(poll: Poll, endsAt: number) {
    const timer = setTimeout(() => {
      const closed = store.closePollById(poll.id);
      if (closed.ok) pollClosed(closed.poll);
    }, Math.max(0, endsAt - Date.now()));
    timer.unref();
  }

  return {
    pushMembers(room) {
      io.to(room).emit("room:members", { room, members: store.members(room) });
    },
    pushOverview,
    pollOpened(poll, endsAt) {
      io.to(poll.room).emit("poll:state", store.pollState(poll.room, null));
      pushOverview();
      if (endsAt !== null) scheduleClose(poll, endsAt);
    },
    pushResults(poll) {
      io.to(poll.room).emit("poll:results", { pollId: poll.id, results: store.results(poll.id) });
      pushOverview();
    },
    pollClosed,
    sendPrivate(socketId, text) {
      io.to(socketId).emit("private:message", { text, at: Date.now() });
    },
  };
}
