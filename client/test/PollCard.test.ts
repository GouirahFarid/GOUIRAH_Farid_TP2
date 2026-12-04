import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import PollCard from "../src/participant/PollCard.vue";
import type { PollState } from "../src/shared/types";

function state(myVote: string | null): PollState {
  return {
    poll: { id: 1, room: "amphi", question: "Q ?", choices: ["A", "B"], open: true },
    results: { A: 0, B: 0 },
    myVote,
    endsAt: null,
  };
}

function choiceButtons(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll("button").filter((button) => ["A", "B"].includes(button.text()));
}

describe("PollCard vote buttons", () => {
  it("are enabled before voting", () => {
    const wrapper = mount(PollCard, { props: { state: state(null), feedback: null, pending: false } });
    expect(choiceButtons(wrapper).every((button) => button.attributes("disabled") === undefined)).toBe(true);
  });

  it("are disabled while a vote is being sent", () => {
    const wrapper = mount(PollCard, { props: { state: state(null), feedback: null, pending: true } });
    expect(choiceButtons(wrapper).every((button) => button.attributes("disabled") !== undefined)).toBe(true);
  });

  it("are disabled once the participant has voted", () => {
    const wrapper = mount(PollCard, { props: { state: state("A"), feedback: null, pending: false } });
    expect(choiceButtons(wrapper).every((button) => button.attributes("disabled") !== undefined)).toBe(true);
  });
});
