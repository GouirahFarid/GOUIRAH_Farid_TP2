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

function connectTo(url: string, auth: Record<string, unknown>, reconnection: boolean): Promise<Socket> {
  const socket = io(url, { auth, transports: ["websocket"], forceNew: true, reconnection });
  openClients.push(socket);
  return new Promise((resolve, reject) => {
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", (err: Error) => {
      socket.disconnect();
      reject(new Error(err.message));
    });
  });
}

export function connectParticipant(
  url: string,
  pseudo: string | undefined,
  sessionId = `sess-${pseudo}`,
  opts: { reconnection?: boolean } = {},
): Promise<Socket> {
  return connectTo(url, { pseudo, sessionId }, opts.reconnection ?? false);
}

export function connectAnimateur(url: string, token: string): Promise<Socket> {
  return connectTo(`${url}/animateur`, { token }, false);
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
