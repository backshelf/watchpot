import { describe, expect, it } from "bun:test";
import { createPlainStore, defineFeature, defineGame, defineOverlays, ladder } from "../../src/core";

const vocab = { currencies: [] as const, rarities: ladder(["common"] as const), stats: [] as const };

describe("defineOverlays", () => {
  it("refuses locked overlays, toggles rule flags, and supports perTarget mode", () => {
    const prog = defineFeature({
      key: "prog",
      initial: () => ({ unlockedA: false, unlockedB: true, score: 0 }),
      actions: ({ set }) => ({
        unlockA() {
          set((d) => {
            d.prog.unlockedA = true;
          });
        },
        setScore(n: number) {
          set((d) => {
            d.prog.score = n;
          });
        },
      }),
    });

    const overlays = defineOverlays({
      key: "overlays",
      reach: [prog] as const,
      mode: "perTarget",
      list: [
        {
          id: "hard-alpha",
          target: "alpha",
          rules: ["no-auto", "half-rate"],
          unlocked: (s) => s.prog.unlockedA,
        },
        {
          id: "hard-beta",
          target: "beta",
          rules: ["double-cost"],
          unlocked: (s) => s.prog.unlockedB,
        },
      ],
    });

    const game = defineGame({
      id: "test-overlays",
      save: { key: "test-overlays", version: 1 },
      vocab,
      features: [prog, overlays],
    });
    const store = createPlainStore(game, { now: () => 1_000 });

    // Locked overlay cannot be entered
    expect(store.getState().overlays.enter("hard-alpha")).toBe("locked");
    expect(overlays.select.hasRule(store.getState(), "no-auto")).toBe(false);

    // Unlock and toggle on alpha
    store.getState().prog.unlockA();
    expect(store.getState().overlays.toggle("hard-alpha")).toBeNull();
    expect(overlays.select.active(store.getState(), "alpha")).toBe("hard-alpha");
    expect(overlays.select.hasRule(store.getState(), "no-auto")).toBe(true);
    expect(overlays.select.hasRule(store.getState(), "half-rate")).toBe(true);

    // perTarget allows beta to run independently
    expect(store.getState().overlays.enter("hard-beta")).toBeNull();
    expect(overlays.select.active(store.getState(), "alpha")).toBe("hard-alpha");
    expect(overlays.select.active(store.getState(), "beta")).toBe("hard-beta");
    expect(overlays.select.hasRule(store.getState(), "double-cost")).toBe(true);

    // Toggle off alpha
    expect(store.getState().overlays.toggle("hard-alpha")).toBeNull();
    expect(overlays.select.active(store.getState(), "alpha")).toBeNull();
    expect(overlays.select.hasRule(store.getState(), "no-auto")).toBe(false);
    expect(overlays.select.hasRule(store.getState(), "double-cost")).toBe(true);
  });

  it("exclusive mode blocks entering a second overlay while one is active", () => {
    const overlays = defineOverlays({
      key: "overlays",
      mode: "exclusive",
      list: [
        { id: "o1", target: "alpha", rules: ["r1"], unlocked: () => true },
        { id: "o2", target: "beta", rules: ["r2"], unlocked: () => true },
      ],
    });

    const game = defineGame({
      id: "test-exclusive",
      save: { key: "test-exclusive", version: 1 },
      vocab,
      features: [overlays],
    });
    const store = createPlainStore(game, { now: () => 0 });

    expect(store.getState().overlays.enter("o1")).toBeNull();
    expect(store.getState().overlays.enter("o2")).toBe("busy");
    expect(store.getState().overlays.leave("o1")).toBe(true);
    expect(store.getState().overlays.enter("o2")).toBeNull();
  });

  it("auto-completes goal, increments completed, clears active, and survives lower-depth resets", () => {
    const completedCalls: { id: string; count: number }[] = [];
    const prog = defineFeature({
      key: "prog",
      initial: () => ({ score: 0 }),
      actions: ({ set }) => ({
        setScore(n: number) {
          set((d) => {
            d.prog.score = n;
          });
        },
      }),
      reset: (_before, fresh) => fresh,
    });

    const overlays = defineOverlays({
      key: "overlays",
      reach: [prog] as const,
      list: [
        {
          id: "climactic",
          target: "alpha",
          rules: ["strict"],
          unlocked: () => true,
          goal: (s) => s.prog.score >= 10,
          resetDepth: 1,
        },
      ],
      onComplete(_draft, id, count) {
        completedCalls.push({ id, count });
      },
    });

    const game = defineGame({
      id: "test-goal",
      save: { key: "test-goal", version: 1 },
      vocab,
      features: [prog, overlays],
    });
    const store = createPlainStore(game, { now: () => 0 });

    expect(store.getState().overlays.enter("climactic")).toBeNull();
    store.getState().prog.setScore(10);
    store.getState().tick(100);

    expect(overlays.select.completed(store.getState(), "climactic")).toBe(1);
    expect(overlays.select.active(store.getState(), "alpha")).toBeNull();
    expect(overlays.select.hasRule(store.getState(), "strict")).toBe(false);
    expect(completedCalls).toEqual([{ id: "climactic", count: 1 }]);

    // Lower-depth reset preserves completed count
    store.getState().resetRun({ now: 0, depth: 1 });
    expect(overlays.select.completed(store.getState(), "climactic")).toBe(1);
  });
});
