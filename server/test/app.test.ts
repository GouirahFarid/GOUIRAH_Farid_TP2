import { afterEach, beforeEach, expect, it } from "vitest";
import { io } from "socket.io-client";
import { startServer, type TestServer } from "./helpers";

let srv: TestServer;

beforeEach(async () => {
  srv = await startServer();
});

afterEach(() => srv.close());

it("GET /health returns { ok: true }", async () => {
  const res = await fetch(`${srv.url}/health`);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});

it("refuses socket.io's HTTP long-polling transport", async () => {
  const client = io(srv.url, {
    transports: ["polling"],
    reconnection: false,
    forceNew: true,
    auth: { pseudo: "poller", sessionId: "poller" },
  });
  const outcome = await new Promise<string>((resolve) => {
    client.once("connect", () => resolve("connected"));
    client.once("connect_error", () => resolve("refused"));
  });
  client.disconnect();
  expect(outcome).toBe("refused");
});
