import { beforeEach, describe, expect, it } from "vitest";
import { Store } from "../src/store";

let store: Store;

beforeEach(() => {
  store = new Store();
});

function login(pseudo: string, socketId = `sock-${pseudo}`, sessionId = `sess-${pseudo}`) {
  store.connect(pseudo, sessionId, socketId);
}

function openAB(room = "amphi", durationSec: number | null = null) {
  const res = store.openPoll(room, "Q ?", ["A", "B"], durationSec);
  if (!res.ok) throw new Error(res.error);
  return res.poll;
}

describe("pseudo (F1)", () => {
  it("rejects a missing or blank pseudo", () => {
    expect(store.checkPseudo(undefined, "x")).toEqual({ ok: false, error: "Pseudo requis" });
    expect(store.checkPseudo("   ", "x")).toEqual({ ok: false, error: "Pseudo requis" });
    expect(store.checkPseudo(42, "x")).toEqual({ ok: false, error: "Pseudo requis" });
  });

  it("rejects a pseudo longer than 20 characters", () => {
    expect(store.checkPseudo("a".repeat(21), "x")).toEqual({
      ok: false,
      error: "Pseudo trop long (20 caractères max)",
    });
  });

  it("rejects a pseudo held by another connected session", () => {
    login("ada");
    expect(store.checkPseudo(" ada ", "other")).toEqual({ ok: false, error: "Pseudo déjà pris" });
  });

  it("lets the same session take over its stale socket", () => {
    login("ada", "old", "sess");
    expect(store.checkPseudo("ada", "sess")).toEqual({ ok: true, pseudo: "ada", staleSocketId: "old" });
  });

  it("frees the pseudo on disconnect", () => {
    login("ada");
    store.disconnect("sock-ada");
    expect(store.checkPseudo("ada", "new")).toEqual({ ok: true, pseudo: "ada", staleSocketId: null });
  });

  it("ignores a late disconnect from a replaced socket", () => {
    login("ada", "old", "sess");
    store.join("ada", "amphi");
    store.connect("ada", "sess", "new");
    expect(store.disconnect("old")).toBeNull();
    expect(store.members("amphi")).toEqual(["ada"]);
    expect(store.socketIdOf("ada")).toBe("new");
  });
});

describe("rooms (F2, F3)", () => {
  it("rejects an unknown room", () => {
    login("ada");
    expect(store.join("ada", "nope")).toEqual({ ok: false, error: "Salle inconnue" });
  });

  it("keeps a participant in a single room when switching", () => {
    login("ada");
    expect(store.join("ada", "amphi")).toEqual({ ok: true, previous: null });
    expect(store.join("ada", "atelier")).toEqual({ ok: true, previous: "amphi" });
    expect(store.members("amphi")).toEqual([]);
    expect(store.members("atelier")).toEqual(["ada"]);
  });

  it("lists only connected members, sorted", () => {
    login("zoe");
    login("ada");
    store.join("zoe", "amphi");
    store.join("ada", "amphi");
    expect(store.members("amphi")).toEqual(["ada", "zoe"]);
    store.disconnect("sock-zoe");
    expect(store.members("amphi")).toEqual(["ada"]);
  });

  it("remembers the room of a participant who reconnects", () => {
    login("ada");
    store.join("ada", "atelier");
    store.disconnect("sock-ada");
    expect(store.connect("ada", "sess-2", "sock-2")).toEqual({ pseudo: "ada", room: "atelier" });
    expect(store.participant("ada")).toEqual({ pseudo: "ada", room: "atelier" });
  });
});

describe("opening polls (F5)", () => {
  it.each([
    ["nope", "Q ?", ["A", "B"], null, "Salle inconnue"],
    ["amphi", "  ", ["A", "B"], null, "Question requise"],
    ["amphi", "Q ?", ["A"], null, "Il faut entre 2 et 4 choix"],
    ["amphi", "Q ?", ["A", "B", "C", "D", "E"], null, "Il faut entre 2 et 4 choix"],
    ["amphi", "Q ?", "x" as unknown as string[], null, "Il faut entre 2 et 4 choix"],
    ["amphi", "Q ?", ["A", "A"], null, "Les choix doivent être non vides et différents"],
    ["amphi", "Q ?", ["A", " "], null, "Les choix doivent être non vides et différents"],
    ["amphi", "Q ?", ["A", "B"], 0, "Durée invalide"],
    ["amphi", "Q ?", ["A", "B"], 1.5, "Durée invalide"],
  ] as const)("refuses room=%s question=%s choices=%j duration=%s", (room, question, choices, duration, error) => {
    expect(store.openPoll(room, question, choices as unknown as string[], duration)).toEqual({ ok: false, error });
  });

  it("opens a valid poll with trimmed values", () => {
    const res = store.openPoll("amphi", " Q ? ", [" A ", "B"], null);
    expect(res).toEqual({
      ok: true,
      poll: { id: 1, room: "amphi", question: "Q ?", choices: ["A", "B"], open: true },
      endsAt: null,
    });
  });

  it("computes endsAt from the duration", () => {
    const before = Date.now();
    const res = store.openPoll("amphi", "Q ?", ["A", "B"], 30);
    expect(res.ok && res.endsAt !== null && res.endsAt >= before + 30_000).toBe(true);
  });

  it("allows one open poll per room", () => {
    openAB("amphi");
    expect(store.openPoll("amphi", "Q2 ?", ["A", "B"], null)).toEqual({
      ok: false,
      error: "Un sondage est déjà ouvert dans cette salle",
    });
    expect(store.openPoll("atelier", "Q2 ?", ["A", "B"], null).ok).toBe(true);
  });
});

describe("closing polls (F6)", () => {
  it("refuses to close when nothing is open", () => {
    expect(store.closePoll("amphi")).toEqual({ ok: false, error: "Aucun sondage ouvert dans cette salle" });
  });

  it("closes the open poll and allows a new one", () => {
    const poll = openAB();
    expect(store.closePoll("amphi")).toEqual({ ok: true, poll: { ...poll, open: false } });
    expect(store.openPoll("amphi", "Q2 ?", ["A", "B"], null).ok).toBe(true);
  });

  it("closePollById ignores an already-closed poll", () => {
    const first = openAB("amphi", 60);
    store.closePoll("amphi");
    const second = openAB("amphi");
    expect(store.closePollById(first.id).ok).toBe(false);
    expect(store.pollState("amphi", null)?.poll).toEqual({ ...second, open: true });
  });
});

describe("votes (F8, F10)", () => {
  let pollId: number;

  beforeEach(() => {
    login("ada");
    store.join("ada", "amphi");
    pollId = openAB().id;
  });

  it("accepts a vote and counts it", () => {
    expect(store.vote("ada", pollId, "A")).toEqual({ ok: true, poll: expect.objectContaining({ id: pollId }) });
    expect(store.results(pollId)).toEqual({ A: 1, B: 0 });
    expect(store.pollState("amphi", "ada")?.myVote).toBe("A");
    expect(store.pollState("amphi", null)?.myVote).toBeNull();
  });

  it("refuses a second vote, even after reconnecting with a new session", () => {
    store.vote("ada", pollId, "A");
    expect(store.vote("ada", pollId, "B")).toEqual({ ok: false, error: "Vous avez déjà voté" });
    store.disconnect("sock-ada");
    store.connect("ada", "sess-2", "sock-2");
    expect(store.vote("ada", pollId, "B")).toEqual({ ok: false, error: "Vous avez déjà voté" });
    expect(store.results(pollId)).toEqual({ A: 1, B: 0 });
  });

  it("refuses an unknown choice", () => {
    expect(store.vote("ada", pollId, "C")).toEqual({ ok: false, error: "Choix inconnu" });
    expect(store.vote("ada", pollId, 42 as unknown as string)).toEqual({ ok: false, error: "Choix inconnu" });
  });

  it("refuses a participant from another room", () => {
    login("bob");
    store.join("bob", "atelier");
    expect(store.vote("bob", pollId, "A")).toEqual({
      ok: false,
      error: "Vous n'êtes pas dans la salle de ce sondage",
    });
  });

  it("refuses a vote from a participant who left the room", () => {
    login("carol");
    store.join("carol", "amphi");
    store.join("carol", "atelier");
    expect(store.vote("carol", pollId, "A")).toEqual({
      ok: false,
      error: "Vous n'êtes pas dans la salle de ce sondage",
    });
  });

  it("refuses a vote on a closed or unknown poll", () => {
    store.closePoll("amphi");
    expect(store.vote("ada", pollId, "A")).toEqual({ ok: false, error: "Sondage clos" });
    expect(store.vote("ada", 999, "A")).toEqual({ ok: false, error: "Sondage inconnu" });
  });

  it("keeps the closed poll and its final results visible", () => {
    store.vote("ada", pollId, "B");
    store.closePoll("amphi");
    expect(store.pollState("amphi", "ada")).toEqual({
      poll: expect.objectContaining({ id: pollId, open: false }),
      results: { A: 0, B: 1 },
      myVote: "B",
      endsAt: null,
    });
  });

  it("summarises every room for the animateur", () => {
    store.vote("ada", pollId, "A");
    const overview = store.overview();
    expect(overview.map((r) => r.room)).toEqual(["amphi", "atelier", "studio"]);
    expect(overview[0]).toEqual({
      room: "amphi",
      members: ["ada"],
      votedCount: 1,
      poll: expect.objectContaining({ id: pollId }),
      results: { A: 1, B: 0 },
      endsAt: null,
    });
    expect(overview[1]).toEqual({ room: "atelier", members: [], votedCount: 0, poll: null, results: {}, endsAt: null });
  });
});
