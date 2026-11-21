import { describe, expect, it } from "bun:test";
import { createPlainStore, D, defineCurrencies, defineFeature, defineGame, ladder } from "../../src/core";
import { autoPlayer } from "../../src/sim";

const vocab = {
  currencies: ["gold"] as const,
  rarities: ladder(["common"] as const),
  stats: [] as const,
};

describe("autoPlayer with HumanPersona", () => {
  it("roi policy picks higher value-per-cost over cheaper low-value move", () => {
    const wallet = defineCurrencies({
      key: "wallet",
      vocab,
    });

    const shop = defineFeature({
      key: "shop",
      reach: [wallet] as const,
      initial: () => ({ cheapCount: 0, goodCount: 0, rate: 1 }),
      actions: ({ set }) => ({
        grant(amount: number) {
          set((draft) => {
            draft.wallet.gold = (draft.wallet.gold ?? D(0)).add(amount);
          });
        },
        buyCheap() {
          let ok = false;
          set((draft) => {
            const g = draft.wallet.gold ?? D(0);
            if (g.lt(10)) return;
            draft.wallet.gold = g.sub(10);
            draft.shop.cheapCount += 1;
            draft.shop.rate += 1;
            ok = true;
          });
          return ok;
        },
        buyGood() {
          let ok = false;
          set((draft) => {
            const g = draft.wallet.gold ?? D(0);
            if (g.lt(50)) return;
            draft.wallet.gold = g.sub(50);
            draft.shop.goodCount += 1;
            draft.shop.rate += 20;
            ok = true;
          });
          return ok;
        },
      }),
      moves: (_s) => [
        {
          id: "cheap",
          cost: { currency: "gold", amount: D(10) },
          worth: () => 1,
          apply: (store) => store.getState().shop.buyCheap(),
        },
        {
          id: "good",
          cost: { currency: "gold", amount: D(50) },
          worth: () => 20,
          apply: (store) => store.getState().shop.buyGood(),
        },
      ],
    });

    const game = defineGame({
      id: "test",
      save: { key: "test-persona", version: 1 },
      vocab,
      features: [wallet, shop],
    });
    const store = createPlainStore(game, { now: () => 0 });
    store.getState().shop.grant(100);
    const player = autoPlayer(game, {
      persona: { buyPolicy: "roi", saveAheadSec: 0 },
    });

    const res = player.look(store);
    expect(res.bought).toBe(2);
    expect(store.getState().shop.goodCount).toBe(2);
    expect(store.getState().shop.cheapCount).toBe(0);
  });

  it("saveAheadSec waits briefly for a clearly higher-ROI attainable upgrade without stalling indefinitely", () => {
    const wallet = defineCurrencies({
      key: "wallet",
      vocab,
    });

    const shop = defineFeature({
      key: "shop",
      reach: [wallet] as const,
      initial: () => ({ cheapCount: 0, goodCount: 0, rate: 10 }),
      actions: ({ set }) => ({
        grant(amount: number) {
          set((draft) => {
            draft.wallet.gold = (draft.wallet.gold ?? D(0)).add(amount);
          });
        },
        buyCheap() {
          let ok = false;
          set((draft) => {
            const g = draft.wallet.gold ?? D(0);
            if (g.lt(10)) return;
            draft.wallet.gold = g.sub(10);
            draft.shop.cheapCount += 1;
            draft.shop.rate += 1;
            ok = true;
          });
          return ok;
        },
        buyGood() {
          let ok = false;
          set((draft) => {
            const g = draft.wallet.gold ?? D(0);
            if (g.lt(50)) return;
            draft.wallet.gold = g.sub(50);
            draft.shop.goodCount += 1;
            draft.shop.rate += 50;
            ok = true;
          });
          return ok;
        },
      }),
      moves: (_s) => [
        {
          id: "cheap",
          cost: { currency: "gold", amount: D(10) },
          worth: () => 1,
          apply: (store) => store.getState().shop.buyCheap(),
        },
        {
          id: "good",
          cost: { currency: "gold", amount: D(50) },
          worth: () => 50,
          apply: (store) => store.getState().shop.buyGood(),
        },
      ],
    });

    const game = defineGame({
      id: "test",
      save: { key: "test-persona", version: 1 },
      vocab,
      features: [wallet, shop],
    });
    const store = createPlainStore(game, { now: () => 0 });
    store.getState().shop.grant(20);
    const player = autoPlayer(game, {
      objective: (s) => s.shop.rate,
      persona: { buyPolicy: "roi", saveAheadSec: 10 },
    });

    // At 20 gold and 10/s, "good" costs 50 (3s away <= 10s), so it waits instead of buying "cheap".
    const first = player.look(store);
    expect(first.bought).toBe(0);
    expect(store.getState().shop.cheapCount).toBe(0);

    // Once gold reaches 50, it buys "good".
    store.getState().shop.grant(30);
    const second = player.look(store);
    expect(second.bought).toBe(1);
    expect(store.getState().shop.goodCount).toBe(1);
  });

  it("default autoPlayer without persona remains unchanged", () => {
    const wallet = defineCurrencies({
      key: "wallet",
      vocab,
    });
    const shop = defineFeature({
      key: "shop",
      reach: [wallet] as const,
      initial: () => ({ count: 0 }),
      actions: ({ set }) => ({
        grant(amount: number) {
          set((draft) => {
            draft.wallet.gold = (draft.wallet.gold ?? D(0)).add(amount);
          });
        },
        buy() {
          let ok = false;
          set((draft) => {
            const g = draft.wallet.gold ?? D(0);
            if (g.lt(10)) return;
            draft.wallet.gold = g.sub(10);
            draft.shop.count += 1;
            ok = true;
          });
          return ok;
        },
      }),
      moves: () => [
        {
          id: "buy",
          cost: { currency: "gold", amount: D(10) },
          worth: () => 1,
          apply: (store) => store.getState().shop.buy(),
        },
      ],
    });

    const game = defineGame({
      id: "test",
      save: { key: "test-persona", version: 1 },
      vocab,
      features: [wallet, shop],
    });
    const store = createPlainStore(game, { now: () => 0 });
    store.getState().shop.grant(15);
    const player = autoPlayer(game);
    const res = player.look(store);
    expect(res.bought).toBe(1);
    expect(store.getState().shop.count).toBe(1);
  });
});
