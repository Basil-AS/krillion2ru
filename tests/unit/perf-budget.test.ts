import { describe, expect, it } from "vitest";
import { GameStateEngine } from "../../src/core/game-state";
import { LOCAL_ENTITY_COUNT, resolveLocalAnswer } from "../../src/entities/local";
import { translateNavigationLabel } from "../../src/i18n/navigation";
import { translateQuestion } from "../../src/i18n/questions";

function percentile(sorted: readonly number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx] ?? 0;
}

function measureWarm(iterations: number, fn: () => void): { p50: number; p95: number; p99: number } {
  for (let i = 0; i < 50; i += 1) fn();
  const samples: number[] = [];
  for (let i = 0; i < iterations; i += 1) {
    const start = performance.now();
    fn();
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  return {
    p50: percentile(samples, 50),
    p95: percentile(samples, 95),
    p99: percentile(samples, 99),
  };
}

describe("warm 1,000-iteration local hot-path microbenchmarks (p95 <= 5 ms)", () => {
  it("keeps navigation, question, 220+ entity lookup, and game state engine within 5 ms p95", () => {
    expect(LOCAL_ENTITY_COUNT).toBeGreaterThanOrEqual(220);

    const navStats = measureWarm(1000, () => {
      translateNavigationLabel("Daily");
      translateNavigationLabel("Unlimited");
      translateNavigationLabel("Puffer Party");
    });

    const qStats = measureWarm(1000, () => {
      translateQuestion("Name a movie starring a woman (at least 2,000 IMDb votes)");
      translateQuestion("Name a film released in the 1990s");
    });

    const entStats = measureWarm(1000, () => {
      resolveLocalAnswer("Храбрая сердцем", "film");
      resolveLocalAnswer("Крепкий орешек", "film");
      resolveLocalAnswer("Япония", "country");
    });

    const engine = new GameStateEngine();
    engine.observeRound({
      sequence: 1,
      sessionKey: "bench",
      roundKey: "bench:1",
      question: "Name a Pixar movie",
    });
    let step = 0;
    const stateStats = measureWarm(1000, () => {
      step += 1;
      engine.setDraft(step % 2 === 0 ? "Храбрая сердцем" : "Рататуй", false);
      const ticket = engine.startTranslation();
      if (ticket) {
        engine.finishTranslation(ticket, { kind: "ready", equivalent: "Brave" });
      }
    });

    expect(navStats.p95).toBeLessThanOrEqual(5);
    expect(qStats.p95).toBeLessThanOrEqual(5);
    expect(entStats.p95).toBeLessThanOrEqual(5);
    expect(stateStats.p95).toBeLessThanOrEqual(5);
  });
});
