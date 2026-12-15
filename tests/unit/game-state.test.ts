import { describe, expect, it } from "vitest";
import { GameStateEngine, type TranslationTicket } from "../../src/core/game-state";

const round = { sequence: 1, sessionKey: "daily:fixture", roundKey: "p1:1", question: "Fixture question" };
function active(): GameStateEngine {
  const state = new GameStateEngine();
  expect(state.observeRound(round)).toBe(true);
  return state;
}
function ticket(state: GameStateEngine): TranslationTicket {
  const value = state.startTranslation();
  if (!value) throw new Error("expected ticket");
  return value;
}

describe("game state and cancellation", () => {
  it("does not start outside an active round or with blank draft", () => {
    const state = new GameStateEngine();
    expect(state.setDraft("draft")).toBe(false);
    expect(state.startTranslation()).toBeNull();
    expect(active().startTranslation()).toBeNull();
  });
  it("preserves draft on repeated state observations", () => {
    const state = active();
    state.setDraft("пример");
    const request = ticket(state);
    expect(state.observeRound({ ...round, sequence: 2 })).toBe(true);
    expect(state.snapshot().draft).toBe("пример");
    expect(request.signal.aborted).toBe(false);
    expect(state.finishTranslation(request, { kind: "ready", equivalent: "example" })).toBe(true);
    expect(state.readyEquivalent()).toBe("example");
  });
  it("invalidates previous input requests on edit and ignores late results", () => {
    const state = active();
    state.setDraft("первый");
    const old = ticket(state);
    state.setDraft("второй");
    const current = ticket(state);
    expect(old.signal.aborted).toBe(true);
    expect(state.finishTranslation(old, { kind: "ready", equivalent: "first" })).toBe(false);
    expect(state.finishTranslation(current, { kind: "ready", equivalent: "second" })).toBe(true);
    expect(state.readyEquivalent()).toBe("second");
    expect(state.snapshot().draft).toBe("второй");
  });
  it("rejects replaced attempts even for identical drafts", () => {
    const state = active();
    state.setDraft("пример");
    const old = ticket(state);
    const current = ticket(state);
    expect(old.signal.aborted).toBe(true);
    expect(state.finishTranslation(old, { kind: "ready", equivalent: "old" })).toBe(false);
    expect(state.finishTranslation(current, { kind: "ready", equivalent: "new" })).toBe(true);
    expect(state.finishTranslation(current, { kind: "ready", equivalent: "duplicate" })).toBe(false);
  });
  it("cancels work on composition and resumes only when IME completes", () => {
    const state = active();
    state.setDraft("п");
    const old = ticket(state);
    state.setDraft("пр", true);
    expect(old.signal.aborted).toBe(true);
    expect(state.startTranslation()).toBeNull();
    expect(state.readyEquivalent()).toBeNull();
    state.setDraft("пр", false);
    expect(state.startTranslation()).not.toBeNull();
  });
  it("isolates sessions and rounds, including reused prompt IDs", () => {
    const state = active();
    state.setDraft("старый");
    const old = ticket(state);
    expect(state.observeRound({ ...round, sequence: 2, sessionKey: "daily:other" })).toBe(true);
    expect(old.signal.aborted).toBe(true);
    expect(state.snapshot().draft).toBe("");
    expect(state.finishTranslation(old, { kind: "ready", equivalent: "old" })).toBe(false);
    expect(state.observeRound({ ...round, sequence: 1 })).toBe(false);
  });
  it("does not revive an ended round or expose its ready answer", () => {
    const state = active();
    state.setDraft("пример");
    state.finishTranslation(ticket(state), { kind: "ready", equivalent: "example" });
    const generation = state.snapshot().generation;
    expect(state.endRound(2, generation)).toBe(true);
    expect(state.readyEquivalent()).toBeNull();
    expect(state.snapshot().draft).toBe("пример");
    state.observeRound({ ...round, sequence: 3 });
    expect(state.snapshot().phase).toBe("ended");
    expect(state.startTranslation()).toBeNull();
    expect(state.observeRound({ ...round, sequence: 4, roundKey: "p2:2" })).toBe(true);
    expect(state.endRound(5, generation)).toBe(false);
    expect(state.snapshot().phase).toBe("active");
  });
  it("rejects invalid observations and resets cancel pending work", () => {
    const state = active();
    state.setDraft("пример");
    const old = ticket(state);
    expect(state.observeRound({ ...round, sequence: 3, question: "" })).toBe(false);
    expect(state.reset(2)).toBe(true);
    expect(old.signal.aborted).toBe(true);
    expect(state.snapshot().phase).toBe("idle");
    expect(state.observeRound(round)).toBe(false);
  });
  it("does not treat ambiguous or empty equivalents as ready", () => {
    const state = active();
    state.setDraft("пример");
    expect(state.finishTranslation(ticket(state), { kind: "ambiguous" })).toBe(true);
    expect(state.readyEquivalent()).toBeNull();
    expect(state.finishTranslation(ticket(state), { kind: "ready", equivalent: " " })).toBe(false);
    expect(state.snapshot().translation.kind).toBe("unavailable");
  });
});
