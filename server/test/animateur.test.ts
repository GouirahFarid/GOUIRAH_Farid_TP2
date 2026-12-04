import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  connectAnimateur,
  connectParticipant,
  emitAck,
  nextEvent,
  noEvent,
  openAnimateur,
  startServer,
  type TestServer,
} from "./helpers";

const TOKEN = "secret";
const pollInput = { room: "amphi", question: "Q ?", choices: ["A", "B"], durationSec: null };

let srv: TestServer;

beforeEach(async () => {
  srv = await startServer(TOKEN);
});

afterEach(() => srv.close());

describe("animateur access (F4)", () => {
  it("refuses a wrong token", async () => {
    await expect(connectAnimateur(srv.url, "wrong")).rejects.toThrow("Token animateur invalide");
  });

  it("refuses an empty token", async () => {
    await expect(connectAnimateur(srv.url, "")).rejects.toThrow("Token animateur invalide");
  });

  it("refuses everyone when no token is configured", async () => {
    const unconfigured = await startServer("");
    try {
      await expect(connectAnimateur(unconfigured.url, "")).rejects.toThrow("Token animateur invalide");
    } finally {
      await unconfigured.close();
    }
  });

  it("sends the overview of the 3 rooms on connection", async () => {
    const { overview } = await openAnimateur(srv.url, TOKEN);
    expect(overview.map((row) => row.room)).toEqual(["amphi", "atelier", "studio"]);
  });
});

describe("opening polls (F5)", () => {
  it("confirms a valid poll", async () => {
    const anim = await connectAnimateur(srv.url, TOKEN);
    expect(await emitAck(anim, "poll:open", pollInput)).toEqual({
      ok: true,
      poll: { id: 1, room: "amphi", question: "Q ?", choices: ["A", "B"], open: true },
    });
  });

  it("refuses an invalid poll with the reason", async () => {
    const anim = await connectAnimateur(srv.url, TOKEN);
    expect(await emitAck(anim, "poll:open", { ...pollInput, choices: ["A"] })).toEqual({
      ok: false,
      error: "Il faut entre 2 et 4 choix",
    });
  });

  it("refuses a second open poll in the same room", async () => {
    const anim = await connectAnimateur(srv.url, TOKEN);
    await emitAck(anim, "poll:open", pollInput);
    expect(await emitAck(anim, "poll:open", pollInput)).toEqual({
      ok: false,
      error: "Un sondage est déjà ouvert dans cette salle",
    });
  });

  it("refuses a malformed payload without crashing", async () => {
    const anim = await connectAnimateur(srv.url, TOKEN);
    expect(await emitAck(anim, "poll:open", null)).toEqual({ ok: false, error: "Salle inconnue" });
    expect(await emitAck(anim, "poll:open", pollInput)).toEqual(expect.objectContaining({ ok: true }));
  });
});

describe("closing polls (F6)", () => {
  it("closes the poll and sends the final results to the room only", async () => {
    const anim = await connectAnimateur(srv.url, TOKEN);
    const ada = await connectParticipant(srv.url, "ada");
    const bob = await connectParticipant(srv.url, "bob");
    await emitAck(ada, "room:join", "amphi");
    await emitAck(bob, "room:join", "atelier");
    await emitAck(anim, "poll:open", pollInput);

    const adaClosed = nextEvent(ada, "poll:closed");
    const bobQuiet = noEvent(bob, "poll:closed");
    expect(await emitAck(anim, "poll:close", { room: "amphi" })).toEqual({
      ok: true,
      poll: expect.objectContaining({ id: 1, open: false }),
    });
    expect(await adaClosed).toEqual({
      poll: expect.objectContaining({ id: 1, open: false }),
      results: { A: 0, B: 0 },
    });
    await bobQuiet;
  });

  it("refuses to close when nothing is open", async () => {
    const anim = await connectAnimateur(srv.url, TOKEN);
    expect(await emitAck(anim, "poll:close", { room: "amphi" })).toEqual({
      ok: false,
      error: "Aucun sondage ouvert dans cette salle",
    });
  });
});
