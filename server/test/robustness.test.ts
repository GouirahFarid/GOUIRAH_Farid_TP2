import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Socket } from "socket.io-client";
import {
  connectAnimateur,
  connectParticipant,
  emitAck,
  nextEvent,
  noEvent,
  openAnimateur,
  openSession,
  startServer,
  type TestServer,
} from "./helpers";

const TOKEN = "secret";
const pollInput = { room: "amphi", question: "Q ?", choices: ["A", "B"], durationSec: null };

type PollStateData = { poll: { id: number; open: boolean }; myVote: string | null } | null;

let srv: TestServer;
let anim: Socket;

beforeEach(async () => {
  srv = await startServer(TOKEN);
  anim = await connectAnimateur(srv.url, TOKEN);
});

afterEach(() => srv.close());

async function openPoll(input: typeof pollInput | (Omit<typeof pollInput, "durationSec"> & { durationSec: number })) {
  const res = await emitAck<{ ok: boolean; poll: { id: number } }>(anim, "poll:open", input);
  return res.poll.id;
}

describe("emits without an ack callback", () => {
  it("are ignored and the server keeps serving", async () => {
    const ada = await connectParticipant(srv.url, "ada");
    ada.emit("room:join", "amphi");
    ada.emit("vote", { pollId: 1, choice: "A" });
    anim.emit("poll:open", pollInput);
    anim.emit("poll:close", { room: "amphi" });
    anim.emit("private:send", { room: "amphi", pseudo: "ada", text: "Salut" });

    expect(await emitAck(ada, "room:join", "amphi")).toEqual({ ok: true, room: "amphi" });
    expect(await emitAck(anim, "poll:open", pollInput)).toEqual(
      expect.objectContaining({ ok: true, poll: expect.objectContaining({ id: 1 }) }),
    );
  });
});

describe("switching room after voting", () => {
  it("keeps the vote when the participant comes back", async () => {
    const ada = await connectParticipant(srv.url, "ada");
    await emitAck(ada, "room:join", "amphi");
    const pollId = await openPoll(pollInput);
    await emitAck(ada, "vote", { pollId, choice: "A" });

    await emitAck(ada, "room:join", "atelier");
    const back = nextEvent<PollStateData>(ada, "poll:state");
    await emitAck(ada, "room:join", "amphi");

    expect((await back)?.myVote).toBe("A");
    expect(await emitAck(ada, "vote", { pollId, choice: "B" })).toEqual({ ok: false, error: "Vous avez déjà voté" });
  });
});

describe("timer of a poll closed by hand", () => {
  it("does not close the next poll opened in the same room", async () => {
    const ada = await connectParticipant(srv.url, "ada");
    await emitAck(ada, "room:join", "amphi");
    await openPoll({ ...pollInput, durationSec: 1 });
    const manualClose = nextEvent(ada, "poll:closed");
    await emitAck(anim, "poll:close", { room: "amphi" });
    await manualClose;

    const secondId = await openPoll(pollInput);
    await noEvent(ada, "poll:closed", 1500);
    expect(await emitAck(ada, "vote", { pollId: secondId, choice: "A" })).toEqual({ ok: true });
  });
});

describe("taking over a stale connection", () => {
  it("keeps the participant in the presence list", async () => {
    const first = await connectParticipant(srv.url, "ada", "tab-1");
    await emitAck(first, "room:join", "amphi");
    const kicked = nextEvent(first, "disconnect");
    await openSession(srv.url, "ada", "tab-1");
    await kicked;

    const { overview } = await openAnimateur(srv.url, TOKEN);
    expect(overview[0].members).toEqual(["ada"]);
  });
});
