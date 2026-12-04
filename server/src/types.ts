export type Participant = {
  pseudo: string;
  room: string | null;
};

export type Poll = {
  id: number;
  room: string;
  question: string;
  choices: string[];
  open: boolean;
};

export type Vote = {
  pollId: Poll["id"];
  pseudo: Participant["pseudo"];
  choice: string;
};

export type Results = Record<string, number>;

export type Ack<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

export type PollState = {
  poll: Poll;
  results: Results;
  myVote: string | null;
  endsAt: number | null;
};

export type RoomOverview = {
  room: string;
  members: string[];
  votedCount: number;
  poll: Poll | null;
  results: Results;
  endsAt: number | null;
};

export interface ParticipantClientEvents {
  "room:join": (room: string, ack: (res: Ack<{ room: string }>) => void) => void;
  vote: (payload: { pollId: number; choice: string }, ack: (res: Ack) => void) => void;
}

export interface ParticipantServerEvents {
  session: (data: { pseudo: string; rooms: string[]; room: string | null }) => void;
  "room:members": (data: { room: string; members: string[] }) => void;
  "poll:state": (state: PollState | null) => void;
  "poll:results": (data: { pollId: number; results: Results }) => void;
  "poll:closed": (data: { poll: Poll; results: Results }) => void;
  "private:message": (data: { text: string; at: number }) => void;
}

export interface AnimateurClientEvents {
  "poll:open": (
    payload: { room: string; question: string; choices: string[]; durationSec: number | null },
    ack: (res: Ack<{ poll: Poll }>) => void,
  ) => void;
  "poll:close": (payload: { room: string }, ack: (res: Ack<{ poll: Poll }>) => void) => void;
  "private:send": (payload: { room: string; pseudo: string; text: string }, ack: (res: Ack) => void) => void;
}

export interface AnimateurServerEvents {
  overview: (rooms: RoomOverview[]) => void;
}

export type SocketData = {
  pseudo: string;
  sessionId: string;
  staleSocketId: string | null;
};
