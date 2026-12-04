import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AnimateurApp from "../src/animateur/AnimateurApp.vue";
import ParticipantApp from "../src/participant/ParticipantApp.vue";

const { created, makeFakeSocket } = vi.hoisted(() => {
  type Handler = (...args: unknown[]) => void;
  const created: Array<{
    active: boolean;
    on: (event: string, handler: Handler) => void;
    off: () => void;
    connect: () => void;
    disconnect: () => void;
    emit: () => void;
    fire: (event: string, ...args: unknown[]) => void;
    disconnected: boolean;
  }> = [];
  function makeFakeSocket() {
    const handlers = new Map<string, Handler>();
    const socket = {
      active: true,
      disconnected: false,
      on(event: string, handler: Handler) {
        handlers.set(event, handler);
      },
      off() {
        handlers.clear();
      },
      connect() {},
      disconnect() {
        socket.disconnected = true;
        socket.active = false;
      },
      emit() {},
      fire(event: string, ...args: unknown[]) {
        handlers.get(event)?.(...args);
      },
    };
    created.push(socket);
    return socket;
  }
  return { created, makeFakeSocket };
});

vi.mock("../src/shared/socket", () => ({
  participantSocket: () => makeFakeSocket(),
  animateurSocket: () => makeFakeSocket(),
}));

beforeEach(() => {
  created.length = 0;
});

describe("submitting the login form again while the server is unreachable", () => {
  it("drops the previous participant connection attempt", async () => {
    const wrapper = mount(ParticipantApp);
    await wrapper.find("#pseudo").setValue("ada");
    await wrapper.find("form").trigger("submit");
    created[0].fire("connect_error", new Error("xhr poll error"));
    await flushPromises();

    await wrapper.find("form").trigger("submit");
    expect(created).toHaveLength(2);
    expect(created[0].disconnected).toBe(true);
    expect(created[1].disconnected).toBe(false);
  });

  it("drops the previous animateur connection attempt", async () => {
    const wrapper = mount(AnimateurApp);
    await wrapper.find("#token").setValue("secret");
    await wrapper.find("form").trigger("submit");
    created[0].fire("connect_error", new Error("xhr poll error"));
    await flushPromises();

    await wrapper.find("form").trigger("submit");
    expect(created).toHaveLength(2);
    expect(created[0].disconnected).toBe(true);
    expect(created[1].disconnected).toBe(false);
  });
});
