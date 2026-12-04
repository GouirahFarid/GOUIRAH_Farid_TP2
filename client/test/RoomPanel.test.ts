import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import RoomPanel from "../src/animateur/RoomPanel.vue";
import type { AnimateurSocket } from "../src/shared/socket";
import type { RoomOverview } from "../src/shared/types";

const overview: RoomOverview = {
  room: "amphi",
  members: [],
  votedCount: 0,
  poll: null,
  results: {},
  endsAt: null,
};

function mountPanel() {
  const emit = vi.fn();
  const socket = { emit } as unknown as AnimateurSocket;
  const wrapper = mount(RoomPanel, { props: { overview, socket } });
  return { wrapper, emit };
}

async function fillPoll(wrapper: ReturnType<typeof mountPanel>["wrapper"], duration: string) {
  const inputs = wrapper.findAll("form input");
  await inputs[0].setValue("Q ?");
  await inputs[1].setValue("A");
  await inputs[2].setValue("B");
  await wrapper.find('input[type="number"]').setValue(duration);
  await wrapper.find("form").trigger("submit");
}

describe("RoomPanel poll form", () => {
  it("sends the typed duration as a number of seconds", async () => {
    const { wrapper, emit } = mountPanel();
    await fillPoll(wrapper, "30");
    expect(emit).toHaveBeenCalledWith(
      "poll:open",
      { room: "amphi", question: "Q ?", choices: ["A", "B"], durationSec: 30 },
      expect.anything(),
    );
  });

  it("sends no duration when the field is left empty", async () => {
    const { wrapper, emit } = mountPanel();
    await fillPoll(wrapper, "");
    expect(emit).toHaveBeenCalledWith(
      "poll:open",
      { room: "amphi", question: "Q ?", choices: ["A", "B"], durationSec: null },
      expect.anything(),
    );
  });
});
