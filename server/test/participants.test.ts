import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  connectParticipant,
  emitAck,
  openSession,
  startServer,
  waitForEvent,
  type TestServer,
} from "./helpers";

type Members = { room: string; members: string[] };

let srv: TestServer;

beforeEach(async () => {
  srv = await startServer();
});

afterEach(() => srv.close());

describe("pseudo at connection (F1)", () => {
  it("refuses a connection without pseudo", async () => {
    await expect(connectParticipant(srv.url, undefined)).rejects.toThrow("Pseudo requis");
  });

  it("refuses a blank pseudo", async () => {
    await expect(connectParticipant(srv.url, "   ")).rejects.toThrow("Pseudo requis");
  });

  it("refuses a pseudo already used by a connected participant", async () => {
    await connectParticipant(srv.url, "ada");
    await expect(connectParticipant(srv.url, "ada", "other")).rejects.toThrow("Pseudo déjà pris");
  });

  it("sends the session with the rooms on connection", async () => {
    const { session } = await openSession(srv.url, " ada ");
    expect(session).toEqual({ pseudo: "ada", rooms: ["amphi", "atelier", "studio"], room: null });
  });
});

describe("rooms and presence (F2, F3)", () => {
  it("refuses an unknown room", async () => {
    const ada = await connectParticipant(srv.url, "ada");
    expect(await emitAck(ada, "room:join", "nope")).toEqual({ ok: false, error: "Salle inconnue" });
  });

  it("updates the old room when a participant switches room", async () => {
    const ada = await connectParticipant(srv.url, "ada");
    const bob = await connectParticipant(srv.url, "bob");
    await emitAck(ada, "room:join", "amphi");
    const bothInAmphi = waitForEvent<Members>(ada, "room:members", (m) => m.members.length === 2);
    await emitAck(bob, "room:join", "amphi");
    expect(await bothInAmphi).toEqual({ room: "amphi", members: ["ada", "bob"] });

    const bobLeft = waitForEvent<Members>(ada, "room:members", (m) => m.members.length === 1);
    expect(await emitAck(bob, "room:join", "atelier")).toEqual({ ok: true, room: "atelier" });
    expect(await bobLeft).toEqual({ room: "amphi", members: ["ada"] });
  });

  it("tells the new room who arrived", async () => {
    const ada = await connectParticipant(srv.url, "ada");
    const bob = await connectParticipant(srv.url, "bob");
    await emitAck(ada, "room:join", "atelier");
    const arrival = waitForEvent<Members>(ada, "room:members", (m) => m.members.includes("bob"));
    await emitAck(bob, "room:join", "atelier");
    expect(await arrival).toEqual({ room: "atelier", members: ["ada", "bob"] });
  });

  it("removes a disconnected participant from the list", async () => {
    const ada = await connectParticipant(srv.url, "ada");
    const bob = await connectParticipant(srv.url, "bob");
    await emitAck(ada, "room:join", "amphi");
    await emitAck(bob, "room:join", "amphi");
    const bobGone = waitForEvent<Members>(ada, "room:members", (m) => !m.members.includes("bob"));
    bob.disconnect();
    expect(await bobGone).toEqual({ room: "amphi", members: ["ada"] });
  });
});
