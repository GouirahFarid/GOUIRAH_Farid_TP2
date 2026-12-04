import { describe, expect, it } from "vitest";
import { createSessionId } from "../src/shared/sessionId";

describe("createSessionId", () => {
  it("uses randomUUID when the page is a secure context", () => {
    const source = { randomUUID: () => "uuid-1", getRandomValues: (array: Uint8Array<ArrayBuffer>) => array };
    expect(createSessionId(source)).toBe("uuid-1");
  });

  it("falls back to getRandomValues on plain http, like a phone on the local network", () => {
    const source = { getRandomValues: (array: Uint8Array<ArrayBuffer>) => array.fill(171) };
    expect(createSessionId(source)).toBe("ab".repeat(16));
  });

  it("gives each page load its own id", () => {
    expect(createSessionId()).not.toBe(createSessionId());
  });
});
