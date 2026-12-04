import type { AddressInfo } from "node:net";
import { io, type Socket } from "socket.io-client";
import { createApp } from "../src/app";

export type TestServer = { url: string; close: () => Promise<void> };

const openClients: Socket[] = [];

export async function startServer(animateurToken = "secret"): Promise<TestServer> {
  const { httpServer, io: server } = createApp({ animateurToken });
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address() as AddressInfo;
  return {
    url: `http://localhost:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        for (const client of openClients.splice(0)) client.disconnect();
        server.close(() => resolve());
      }),
  };
}

export type SessionData = { pseudo: string; rooms: string[]; room: string | null };

function connectTo<T>(
  url: string,
  auth: Record<string, unknown>,
  reconnection: boolean,
  firstEvent: string,
): Promise<{ socket: Socket; first: T }> {
  const socket = io(url, { auth, transports: ["websocket"], forceNew: true, reconnection });
  openClients.push(socket);
  return new Promise((resolve, reject) => {
    socket.once(firstEvent, (first: T) => resolve({ socket, first }));
    socket.once("connect_error", (err: Error) => {
      socket.disconnect();
      reject(new Error(err.message));
    });
  });
}

export async function openSession(
  url: string,
  pseudo: string | undefined,
  sessionId = `sess-${pseudo}`,
  opts: { reconnection?: boolean } = {},
): Promise<{ socket: Socket; session: SessionData }> {
  const { socket, first } = await connectTo<SessionData>(
    url,
    { pseudo, sessionId },
    opts.reconnection ?? false,
    "session",
  );
  return { socket, session: first };
}

export async function connectParticipant(
  url: string,
  pseudo: string | undefined,
  sessionId = `sess-${pseudo}`,
  opts: { reconnection?: boolean } = {},
): Promise<Socket> {
  return (await openSession(url, pseudo, sessionId, opts)).socket;
}

export type OverviewRow = {
  room: string;
  members: string[];
  votedCount: number;
  poll: { id: number; open: boolean } | null;
  results: Record<string, number>;
  endsAt: number | null;
};

export async function openAnimateur(url: string, token: string): Promise<{ socket: Socket; overview: OverviewRow[] }> {
  const { socket, first } = await connectTo<OverviewRow[]>(`${url}/animateur`, { token }, false, "overview");
  return { socket, overview: first };
}

export async function connectAnimateur(url: string, token: string): Promise<Socket> {
  return (await openAnimateur(url, token)).socket;
}

export function waitForEvent<T>(
  socket: Socket,
  event: string,
  predicate: (data: T) => boolean,
  ms = 1000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const listener = (data: T) => {
      if (!predicate(data)) return;
      clearTimeout(timer);
      socket.off(event, listener);
      resolve(data);
    };
    const timer = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error(`no matching "${event}" within ${ms}ms`));
    }, ms);
    socket.on(event, listener);
  });
}

export function nextEvent<T>(socket: Socket, event: string, ms = 1000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no "${event}" within ${ms}ms`)), ms);
    socket.once(event, (data: T) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

export function noEvent(socket: Socket, event: string, ms = 200): Promise<void> {
  return new Promise((resolve, reject) => {
    const listener = () => reject(new Error(`unexpected "${event}"`));
    socket.once(event, listener);
    setTimeout(() => {
      socket.off(event, listener);
      resolve();
    }, ms);
  });
}

export function emitAck<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return socket.timeout(1000).emitWithAck(event, payload);
}
