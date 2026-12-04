import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Socket } from "socket.io-client";
import {
  connectAnimateur,
  connectParticipant,
  emitAck,
  nextEvent,
  noEvent,
  startServer,
  waitForEvent,
  type OverviewRow,
  type TestServer,
} from "./helpers";

const TOKEN = "secret";
const pollInput = { room: "amphi", question: "Q ?", choices: ["A", "B"], durationSec: null };

type PollStateData = {
  poll: { id: number; question: string; open: boolean };
  results: Record<string, number>;
  myVote: string | null;
  endsAt: number | null;
} | null;

let srv: TestServer;
let anim: Socket;
let ada: Socket;
let bob: Socket;

beforeEach(async () => {
  srv = await startServer(TOKEN);
  anim = await connectAnimateur(srv.url, TOKEN);
  ada = await connectParticipant(srv.url, "ada");
  bob = await connectParticipant(srv.url, "bob");
  await emitAck(ada, "room:join", "amphi");
  await emitAck(bob, "room:join", "atelier");
});

afterEach(() => srv.close());

async function openPoll(): Promise<number> {
  const res = await emitAck<{ ok: true; poll: { id: number } }>(anim, "poll:open", pollInput);
  return res.poll.id;
}

describe("poll delivery (F7)", () => {
  it("sends the new poll to the room members only", async () => {
    const adaState = nextEvent<PollStateData>(ada, "poll:state");
    const bobQuiet = noEvent(bob, "poll:state");
    await openPoll();
    expect(await adaState).toEqual({
      poll: expect.objectContaining({ question: "Q ?", open: true }),
      results: { A: 0, B: 0 },
      myVote: null,
      endsAt: null,
    });
    await bobQuiet;
  });

  it("sends the current poll and results to a late arrival", async () => {
    const pollId = await openPoll();
    await emitAck(ada, "vote", { pollId, choice: "A" });
    const carol = await connectParticipant(srv.url, "carol");
    const state = nextEvent<PollStateData>(carol, "poll:state");
    await emitAck(carol, "room:join", "amphi");
    expect(await state).toEqual({
      poll: expect.objectContaining({ id: pollId, open: true }),
      results: { A: 1, B: 0 },
      myVote: null,
      endsAt: null,
    });
  });

  it("sends null when joining a room without poll", async () => {
    const state = nextEvent<PollStateData>(bob, "poll:state");
    await emitAck(bob, "room:join", "studio");
    expect(await state).toBeNull();
  });
});

describe("votes answered directly (F8)", () => {
  it("acknowledges an accepted vote", async () => {
    const pollId = await openPoll();
    expect(await emitAck(ada, "vote", { pollId, choice: "A" })).toEqual({ ok: true });
  });

  it("refuses a second vote", async () => {
    const pollId = await openPoll();
    await emitAck(ada, "vote", { pollId, choice: "A" });
    expect(await emitAck(ada, "vote", { pollId, choice: "B" })).toEqual({ ok: false, error: "Vous avez déjà voté" });
  });

  it("refuses an unknown choice", async () => {
    const pollId = await openPoll();
    expect(await emitAck(ada, "vote", { pollId, choice: "Z" })).toEqual({ ok: false, error: "Choix inconnu" });
  });

  it("refuses a participant outside the room", async () => {
    const pollId = await openPoll();
    expect(await emitAck(bob, "vote", { pollId, choice: "A" })).toEqual({
      ok: false,
      error: "Vous n'êtes pas dans la salle de ce sondage",
    });
  });

  it("refuses a vote on a closed poll", async () => {
    const pollId = await openPoll();
    await emitAck(anim, "poll:close", { room: "amphi" });
    expect(await emitAck(ada, "vote", { pollId, choice: "A" })).toEqual({ ok: false, error: "Sondage clos" });
  });

  it("refuses a malformed vote without crashing", async () => {
    expect(await emitAck(ada, "vote", null)).toEqual({ ok: false, error: "Sondage inconnu" });
  });
});

describe("live results (F9)", () => {
  it("updates the room and the animateur, nowhere else", async () => {
    const pollId = await openPoll();
    const adaResults = nextEvent(ada, "poll:results");
    const bobQuiet = noEvent(bob, "poll:results");
    const animOverview = waitForEvent<OverviewRow[]>(anim, "overview", (rows) => rows[0].votedCount === 1);
    await emitAck(ada, "vote", { pollId, choice: "A" });
    expect(await adaResults).toEqual({ pollId, results: { A: 1, B: 0 } });
    expect((await animOverview)[0].results).toEqual({ A: 1, B: 0 });
    await bobQuiet;
  });
});

describe("one vote per pseudo (F10)", () => {
  it("keeps the vote after the participant leaves and comes back", async () => {
    const pollId = await openPoll();
    await emitAck(ada, "vote", { pollId, choice: "A" });
    const adaGone = waitForEvent<OverviewRow[]>(anim, "overview", (rows) => rows[0].members.length === 0);
    ada.disconnect();
    await adaGone;

    const back = await connectParticipant(srv.url, "ada", "another-session");
    const state = nextEvent<PollStateData>(back, "poll:state");
    await emitAck(back, "room:join", "amphi");
    expect((await state)?.myVote).toBe("A");
    expect(await emitAck(back, "vote", { pollId, choice: "B" })).toEqual({ ok: false, error: "Vous avez déjà voté" });
  });
});
