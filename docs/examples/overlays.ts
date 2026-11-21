import { createPlainStore, defineFeature, defineGame, defineOverlays, ladder } from "../../src/core";

const vocab = { currencies: [] as const, rarities: ladder(["common"] as const), stats: [] as const };

const progress = defineFeature({
  key: "progress",
  initial: () => ({ tier: 1, score: 0 }),
  actions: ({ set }) => ({
    setScore(n: number) {
      set((d) => {
        d.progress.score = n;
      });
    },
  }),
});

const overlays = defineOverlays({
  key: "overlays",
  reach: [progress] as const,
  mode: "perTarget",
  list: [
    {
      id: "strict-mode",
      target: "area-a",
      rules: ["no-autobuy", "half-income"],
      unlocked: (s) => s.progress.tier >= 1,
      goal: (s) => s.progress.score >= 100,
    },
  ],
});

const game = defineGame({
  id: "overlays-example",
  save: { key: "overlays-example", version: 1 },
  vocab,
  features: [progress, overlays],
});
const store = createPlainStore(game, { now: () => 0 });

store.getState().overlays.enter("strict-mode");
overlays.select.hasRule(store.getState(), "no-autobuy"); // true
