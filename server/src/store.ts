import type { Ack, Participant, Poll, PollState, Results, RoomOverview, Vote } from "./types";

export const ROOMS = ["amphi", "atelier", "studio"] as const;

const PSEUDO_MAX_LENGTH = 20;
const MIN_CHOICES = 2;
const MAX_CHOICES = 4;
const MAX_DURATION_SEC = 3600;

type ParticipantRecord = Participant & { socketId: string | null; sessionId: string };

type Failure = { ok: false; error: string };

function fail(error: string): Failure {
  return { ok: false, error };
}

function isRoom(room: unknown): room is string {
  return typeof room === "string" && (ROOMS as readonly string[]).includes(room);
}

function toParticipant(record: ParticipantRecord): Participant {
  return { pseudo: record.pseudo, room: record.room };
}

function copyPoll(poll: Poll): Poll {
  return { ...poll, choices: [...poll.choices] };
}

function isValidDuration(durationSec: number | null): boolean {
  return (
    durationSec === null ||
    (Number.isInteger(durationSec) && durationSec >= 1 && durationSec <= MAX_DURATION_SEC)
  );
}

export class Store {
  private readonly participants = new Map<string, ParticipantRecord>();
  private readonly polls = new Map<number, Poll>();
  private readonly votes: Vote[] = [];
  private readonly endsAt = new Map<number, number>();
  private nextPollId = 1;

  checkPseudo(pseudo: unknown, sessionId: unknown): Ack<{ pseudo: string; staleSocketId: string | null }> {
    if (typeof pseudo !== "string" || pseudo.trim() === "") return fail("Pseudo requis");
    const clean = pseudo.trim();
    if (clean.length > PSEUDO_MAX_LENGTH) return fail("Pseudo trop long (20 caractères max)");

    const existing = this.participants.get(clean);
    if (!existing?.socketId) return { ok: true, pseudo: clean, staleSocketId: null };

    const sameSession = typeof sessionId === "string" && sessionId !== "" && existing.sessionId === sessionId;
    if (!sameSession) return fail("Pseudo déjà pris");
    return { ok: true, pseudo: clean, staleSocketId: existing.socketId };
  }

  connect(pseudo: string, sessionId: string, socketId: string): Participant {
    const room = this.participants.get(pseudo)?.room ?? null;
    const record: ParticipantRecord = { pseudo, room, socketId, sessionId };
    this.participants.set(pseudo, record);
    return toParticipant(record);
  }

  disconnect(socketId: string): Participant | null {
    for (const record of this.participants.values()) {
      if (record.socketId === socketId) {
        record.socketId = null;
        return toParticipant(record);
      }
    }
    return null;
  }

  join(pseudo: string, room: string): Ack<{ previous: string | null }> {
    if (!isRoom(room)) return fail("Salle inconnue");
    const record = this.participants.get(pseudo);
    if (!record) return fail("Participant inconnu");
    const previous = record.room;
    record.room = room;
    return { ok: true, previous };
  }

  members(room: string): string[] {
    return [...this.participants.values()]
      .filter((record) => record.room === room && record.socketId !== null)
      .map((record) => record.pseudo)
      .sort((a, b) => a.localeCompare(b));
  }

  socketIdOf(pseudo: string): string | null {
    return this.participants.get(pseudo)?.socketId ?? null;
  }

  participant(pseudo: string): Participant | null {
    const record = this.participants.get(pseudo);
    return record ? toParticipant(record) : null;
  }

  openPoll(
    room: string,
    question: string,
    choices: string[],
    durationSec: number | null,
  ): Ack<{ poll: Poll; endsAt: number | null }> {
    if (!isRoom(room)) return fail("Salle inconnue");
    if (typeof question !== "string" || question.trim() === "") return fail("Question requise");
    if (!Array.isArray(choices) || choices.length < MIN_CHOICES || choices.length > MAX_CHOICES) {
      return fail("Il faut entre 2 et 4 choix");
    }
    const cleanChoices = choices.map((choice) => (typeof choice === "string" ? choice.trim() : ""));
    if (cleanChoices.includes("") || new Set(cleanChoices).size !== cleanChoices.length) {
      return fail("Les choix doivent être non vides et différents");
    }
    const duration = durationSec ?? null;
    if (!isValidDuration(duration)) return fail("Durée invalide");
    if (this.openPollIn(room)) return fail("Un sondage est déjà ouvert dans cette salle");

    const poll: Poll = { id: this.nextPollId++, room, question: question.trim(), choices: cleanChoices, open: true };
    this.polls.set(poll.id, poll);
    const endsAt = duration === null ? null : Date.now() + duration * 1000;
    if (endsAt !== null) this.endsAt.set(poll.id, endsAt);
    return { ok: true, poll: copyPoll(poll), endsAt };
  }

  closePoll(room: string): Ack<{ poll: Poll }> {
    const poll = this.openPollIn(room);
    if (!poll) return fail("Aucun sondage ouvert dans cette salle");
    return this.closePollById(poll.id);
  }

  closePollById(pollId: number): Ack<{ poll: Poll }> {
    const poll = this.polls.get(pollId);
    if (!poll?.open) return fail("Aucun sondage ouvert dans cette salle");
    poll.open = false;
    this.endsAt.delete(pollId);
    return { ok: true, poll: copyPoll(poll) };
  }

  vote(pseudo: string, pollId: number, choice: string): Ack<{ poll: Poll }> {
    const poll = this.polls.get(pollId);
    if (!poll) return fail("Sondage inconnu");
    if (!poll.open) return fail("Sondage clos");
    if (this.participants.get(pseudo)?.room !== poll.room) {
      return fail("Vous n'êtes pas dans la salle de ce sondage");
    }
    if (typeof choice !== "string" || !poll.choices.includes(choice)) return fail("Choix inconnu");
    if (this.voteOf(pollId, pseudo) !== null) return fail("Vous avez déjà voté");

    this.votes.push({ pollId, pseudo, choice });
    return { ok: true, poll: copyPoll(poll) };
  }

  results(pollId: number): Results {
    const poll = this.polls.get(pollId);
    if (!poll) return {};
    const results: Results = Object.fromEntries(poll.choices.map((choice) => [choice, 0]));
    for (const vote of this.votes) {
      if (vote.pollId === pollId) results[vote.choice] += 1;
    }
    return results;
  }

  pollState(room: string, pseudo: string | null): PollState | null {
    const poll = this.latestPollIn(room);
    if (!poll) return null;
    return {
      poll: copyPoll(poll),
      results: this.results(poll.id),
      myVote: pseudo === null ? null : this.voteOf(poll.id, pseudo),
      endsAt: this.endsAt.get(poll.id) ?? null,
    };
  }

  overview(): RoomOverview[] {
    return ROOMS.map((room) => {
      const poll = this.latestPollIn(room);
      return {
        room,
        members: this.members(room),
        votedCount: poll ? this.votes.filter((vote) => vote.pollId === poll.id).length : 0,
        poll: poll ? copyPoll(poll) : null,
        results: poll ? this.results(poll.id) : {},
        endsAt: poll ? (this.endsAt.get(poll.id) ?? null) : null,
      };
    });
  }

  private voteOf(pollId: number, pseudo: string): string | null {
    return this.votes.find((vote) => vote.pollId === pollId && vote.pseudo === pseudo)?.choice ?? null;
  }

  private openPollIn(room: string): Poll | undefined {
    return [...this.polls.values()].find((poll) => poll.room === room && poll.open);
  }

  private latestPollIn(room: string): Poll | undefined {
    let latest: Poll | undefined;
    for (const poll of this.polls.values()) {
      if (poll.room === room) latest = poll;
    }
    return latest;
  }
}
