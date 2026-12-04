import { afterEach, beforeEach, expect, it } from "vitest";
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
