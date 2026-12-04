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

let srv: TestServer;
let anim: Socket;

beforeEach(async () => {
  srv = await startServer(TOKEN);
  anim = await connectAnimateur(srv.url, TOKEN);
});

afterEach(() => srv.close());

describe("room stats for the animateur (B3)", () => {
  it("shows who is present and how many voted", async () => {
    const ada = await connectParticipant(srv.url, "ada");
    const bob = await connectParticipant(srv.url, "bob");
    await emitAck(ada, "room:join", "amphi");
    await emitAck(bob, "room:join", "amphi");
    const { poll } = await emitAck<{ poll: { id: number } }>(anim, "poll:open", pollInput);

    const stats = waitForEvent<OverviewRow[]>(anim, "overview", (rows) => rows[0].votedCount === 1);
    await emitAck(ada, "vote", { pollId: poll.id, choice: "A" });
    expect((await stats)[0]).toEqual(expect.objectContaining({ members: ["ada", "bob"], votedCount: 1 }));
  });
});

describe("private messages (B4)", () => {
  it("delivers a message to one participant only", async () => {
    const ada = await connectParticipant(srv.url, "ada");
    const carol = await connectParticipant(srv.url, "carol");
    await emitAck(ada, "room:join", "amphi");
    await emitAck(carol, "room:join", "amphi");

    const received = nextEvent<{ text: string; at: number }>(ada, "private:message");
    const carolQuiet = noEvent(carol, "private:message");
    expect(await emitAck(anim, "private:send", { room: "amphi", pseudo: "ada", text: " Bonjour " })).toEqual({
      ok: true,
    });
    const message = await received;
    expect(message.text).toBe("Bonjour");
    expect(typeof message.at).toBe("number");
    await carolQuiet;
  });

  it("refuses a participant who is not present in the room", async () => {
    const bob = await connectParticipant(srv.url, "bob");
    await emitAck(bob, "room:join", "atelier");
    expect(await emitAck(anim, "private:send", { room: "amphi", pseudo: "bob", text: "Salut" })).toEqual({
      ok: false,
      error: "Participant absent de cette salle",
    });
    expect(await emitAck(anim, "private:send", { room: "amphi", pseudo: "ghost", text: "Salut" })).toEqual({
      ok: false,
      error: "Participant absent de cette salle",
    });
  });

  it("refuses an empty message", async () => {
    const ada = await connectParticipant(srv.url, "ada");
    await emitAck(ada, "room:join", "amphi");
    expect(await emitAck(anim, "private:send", { room: "amphi", pseudo: "ada", text: "   " })).toEqual({
      ok: false,
      error: "Message vide",
    });
  });
});
