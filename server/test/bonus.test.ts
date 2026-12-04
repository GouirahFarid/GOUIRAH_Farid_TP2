import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  connectAnimateur,
  connectParticipant,
  emitAck,
  nextEvent,
  openSession,
  startServer,
  type SessionData,
  type TestServer,
} from "./helpers";

const TOKEN = "secret";
const pollInput = { room: "amphi", question: "Q ?", choices: ["A", "B"], durationSec: null };

type PollStateData = {
  poll: { id: number; open: boolean };
  results: Record<string, number>;
  myVote: string | null;
  endsAt: number | null;
} | null;

let srv: TestServer;

beforeEach(async () => {
  srv = await startServer(TOKEN);
});

afterEach(() => srv.close());

describe("reconnection (B1)", () => {
  it("brings the participant back to their room with the poll and their vote", async () => {
    const anim = await connectAnimateur(srv.url, TOKEN);
    const ada = await connectParticipant(srv.url, "ada", "tab-1", { reconnection: true });
    await emitAck(ada, "room:join", "amphi");
    const { poll } = await emitAck<{ poll: { id: number } }>(anim, "poll:open", pollInput);
    await emitAck(ada, "vote", { pollId: poll.id, choice: "A" });

    const session = nextEvent<SessionData>(ada, "session", 4000);
    const state = nextEvent<PollStateData>(ada, "poll:state", 4000);
    ada.io.engine.close();

    expect((await session).room).toBe("amphi");
    expect(await state).toEqual(
      expect.objectContaining({ poll: expect.objectContaining({ id: poll.id }), results: { A: 1, B: 0 }, myVote: "A" }),
    );
  });

  it("lets the same tab take over its stale connection", async () => {
    const first = await connectParticipant(srv.url, "ada", "tab-1");
    await emitAck(first, "room:join", "amphi");
    const kicked = nextEvent(first, "disconnect");
    const { session } = await openSession(srv.url, "ada", "tab-1");
    expect(session.room).toBe("amphi");
    await kicked;
  });
});

describe("timed polls (B2)", () => {
  it("closes a timed poll by itself and announces when it ends", async () => {
    const anim = await connectAnimateur(srv.url, TOKEN);
    const ada = await connectParticipant(srv.url, "ada");
    await emitAck(ada, "room:join", "amphi");

    const state = nextEvent<PollStateData>(ada, "poll:state");
    await emitAck(anim, "poll:open", { ...pollInput, durationSec: 1 });
    expect(typeof (await state)?.endsAt).toBe("number");

    const closed = await nextEvent<{ poll: { open: boolean } }>(ada, "poll:closed", 2500);
    expect(closed.poll.open).toBe(false);
  });
});
