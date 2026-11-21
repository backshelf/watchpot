import { describe, expect, it } from "bun:test";
import { createPlainStore, D, defineCurrencies, defineGame, definePrestige, ladder } from "../../src/core";
import { boredomTracker, formatTelemetry, maxBoredom, resetRateTracker } from "../../src/sim";

const vocab = {
  currencies: ["gold", "tokens"] as const,
  rarities: ladder(["common"] as const),
  stats: [] as const,
};

describe("boredom and reset-rate telemetry", () => {
  it("reports maxBoredomMin >= 15 for a 15-minute stretch without novelty", () => {
    const tracker = boredomTracker(0);
    // Novel event at t = 0
    tracker.recordNovel(0, "buy:starter");
    // 15 minutes of repeating the same cheap upgrade (no novelty recorded)
    const fifteenMinMs = 15 * 60_000;
    tracker.finish(fifteenMinMs);

    const maxMin = tracker.maxBoredomMin();
    expect(maxMin).toBeGreaterThanOrEqual(15);
    expect(maxBoredom(maxMin, 10).ok).toBe(false);
    expect(maxBoredom(maxMin, 20).ok).toBe(true);
    expect(formatTelemetry({ maxBoredomMin: maxMin, spells: tracker.spells() })).toContain(
      "maxBoredomMin: 15.0",
    );
  });

  it("reports resetsPerMin >= 50 when a layer is reset 50 times in 1 minute and does not pass best-keyed milestone", () => {
    const wallet = defineCurrencies({
      key: "wallet",
      vocab,
    });

    const prestige = definePrestige({
      key: "prestige",
      reach: [wallet] as const,
      depth: 1,
      gain: () => D(1),
      milestones: [
        {
          id: "high-best",
          on: "best",
          at: 100,
        },
      ],
    });

    const game = defineGame({
      id: "test-resets",
      save: { key: "test-resets", version: 1 },
      vocab,
      features: [wallet, prestige],
    });
    const store = createPlainStore(game, { now: () => 0 });
    const tracker = resetRateTracker(0);

    for (let i = 0; i < 50; i++) {
      store.getState().prestige.reset();
      tracker.recordReset("prestige", (i + 1) * 1_000);
    }

    const rates = tracker.resetsPerMin(60_000);
    expect(rates.prestige).toBeGreaterThanOrEqual(50);
    expect(tracker.flagged(60_000)).toContain("prestige");
    expect(formatTelemetry({ resetsPerMin: rates })).toContain("[FARMABLE]");
    // 50 resets at gain=1 has best=1, so best-keyed milestone at 100 is not reached
    expect(store.getState().prestige.milestones.includes("high-best")).toBe(false);
  });
});
