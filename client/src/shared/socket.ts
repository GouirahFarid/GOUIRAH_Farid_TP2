import { io, type Socket } from "socket.io-client";
import type {
  AnimateurClientEvents,
  AnimateurServerEvents,
  ParticipantClientEvents,
  ParticipantServerEvents,
} from "./types";

export type ParticipantSocket = Socket<ParticipantServerEvents, ParticipantClientEvents>;
export type AnimateurSocket = Socket<AnimateurServerEvents, AnimateurClientEvents>;

export function participantSocket(pseudo: string, sessionId: string): ParticipantSocket {
  return io({ auth: { pseudo, sessionId }, autoConnect: false, transports: ["websocket"] });
}

export function animateurSocket(token: string): AnimateurSocket {
  return io("/animateur", { auth: { token }, autoConnect: false, transports: ["websocket"] });
}
