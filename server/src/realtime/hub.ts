import type { Namespace, Server } from "socket.io";
import type {
  AnimateurClientEvents,
  AnimateurServerEvents,
  ParticipantClientEvents,
  ParticipantServerEvents,
  SocketData,
} from "../types";

export type ParticipantServer = Server<
  ParticipantClientEvents,
  ParticipantServerEvents,
  Record<string, never>,
  SocketData
>;

export type AnimateurNs = Namespace<
  AnimateurClientEvents,
  AnimateurServerEvents,
  Record<string, never>,
  Record<string, never>
>;
