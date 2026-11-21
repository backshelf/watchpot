import type { Draft } from "immer";
import {
  defineFeature,
  type Feature,
  type FeatureApi,
  type NeedsOf,
  type ReachOf,
  type ReachShape,
} from "./feature";

/**
 * Overlays: toggleable or goal-driven rule modifiers attached to a target page/area.
 * Later tiers can send the player back into an earlier area under a named ruleset without
 * duplicating the area or inventing bespoke state machines.
 */

/** One overlay definition: its target area, rule flags, unlock check, optional goal, and reset depth. */
export interface OverlayDef<S, Rule extends string = string> {
  readonly id: string;
  /** The target area/page key this overlay attaches to (game-defined string). */
  readonly target: string;
  /** Rule flags turned on while this overlay is active (read via `hasRule`). */
  readonly rules: readonly Rule[];
  /** Whether this overlay is unlocked and selectable. */
  readonly unlocked: (state: S) => boolean;
  /** Optional completion check for one-shot climactic overlays. */
  readonly goal?: (state: S) => boolean;
  /** Reset depth triggered when entering/leaving/completing (0 = no reset, toggleable live). Default: 0. */
  readonly resetDepth?: number;
}

/** Whether only one overlay can be active globally ("exclusive") or one per target ("perTarget"). */
export type OverlayMode = "exclusive" | "perTarget";

/** Saved state for an overlays feature. */
export interface OverlayState {
  /** Active overlay ID in "exclusive" mode (or the most recently entered overlay ID). */
  active: string | null;
  /** Active overlay ID per target area in "perTarget" mode. */
  activeByTarget: Record<string, string | null>;
  /** Completion count per overlay ID, preserved across resets. */
  completed: Record<string, number>;
  /** Played ms when each overlay was entered. */
  enteredAt: Record<string, number>;
}

/** Why entering an overlay was refused. */
export type OverlayFailure = "unknown" | "locked" | "busy";

/** Actions exposed by an overlays feature. */
export interface OverlayActions {
  /** Enters `id` if unlocked and not blocked. Returns null on success, or the failure reason. */
  enter(id: string): OverlayFailure | null;
  /** Leaves `id` if active. Returns true if it was active. */
  leave(id: string): boolean;
  /** Toggles `id`: leaves if active, otherwise enters. Returns null on success/leave, or failure reason. */
  toggle(id: string): OverlayFailure | null;
}

/** Any game state holding the feature's slice under its key. */
export type OverlaysGame<K extends string, F extends keyof OverlayState = keyof OverlayState> = {
  readonly [P in K]: Pick<OverlayState, F>;
};

/** Read-only selectors for overlays. */
export interface OverlaySelect<K extends string, G, Rule extends string> {
  /** Active overlay ID for `target` (in perTarget mode) or globally (when `target` is omitted). */
  active(state: OverlaysGame<K, "active" | "activeByTarget">, target?: string): string | null;
  /** Whether `rule` is currently active in any active overlay. */
  hasRule(state: OverlaysGame<K, "active" | "activeByTarget">, rule: Rule): boolean;
  /** Completion count for `id`. */
  completed(state: OverlaysGame<K, "completed">, id: string): number;
  /** Whether `id` is unlocked. */
  unlocked(state: G, id: string): boolean;
}

/** Fixed configuration of an overlays feature. */
export interface OverlayDefs<G, Rule extends string> {
  readonly list: readonly OverlayDef<G, Rule>[];
  readonly mode: OverlayMode;
  overlay(id: string): OverlayDef<G, Rule> | undefined;
}

/** Empty draft helpers (changes go through actions). */
export type OverlayDraftHelpers = Record<never, never>;

/** The three namespaces of an overlays feature. */
export interface OverlayHelpers<K extends string, G, Rule extends string> {
  readonly select: OverlaySelect<K, G, Rule>;
  readonly def: OverlayDefs<G, Rule>;
  readonly draft: OverlayDraftHelpers;
}

/** An overlays feature: the feature plus `select`, `def`, and `draft`. */
export type OverlaysFeature<K extends string, G, Rule extends string> = Feature<
  K,
  OverlayState,
  OverlayActions
> &
  OverlayHelpers<K, G, Rule>;

/**
 * Defines a tier-level rule overlays feature.
 */
export function defineOverlays<
  const K extends string,
  Rule extends string = string,
  const R extends ReachShape = readonly [],
  G extends object = Record<K, OverlayState> & ReachOf<R>,
>(def: {
  readonly key: K;
  readonly reach?: R | (() => R);
  readonly list: readonly OverlayDef<G, Rule>[];
  readonly mode?: OverlayMode;
  readonly onComplete?: (draft: Draft<G>, id: string, completions: number) => void;
}): OverlaysFeature<K, G, Rule> {
  const mode: OverlayMode = def.mode ?? "perTarget";
  const byId = new Map(def.list.map((o) => [o.id, o]));

  const activeIds = (slice: Pick<OverlayState, "active" | "activeByTarget">): string[] => {
    if (mode === "exclusive") return slice.active ? [slice.active] : [];
    const ids: string[] = [];
    for (const id of Object.values(slice.activeByTarget)) {
      if (id) ids.push(id);
    }
    return ids;
  };

  const select: OverlaySelect<K, G, Rule> = {
    active(state, target) {
      const slice = state[def.key];
      if (target !== undefined) return slice.activeByTarget[target] ?? null;
      return slice.active;
    },
    hasRule(state, rule) {
      const slice = state[def.key];
      for (const id of activeIds(slice)) {
        const o = byId.get(id);
        if (o?.rules.includes(rule)) return true;
      }
      return false;
    },
    completed(state, id) {
      return state[def.key].completed[id] ?? 0;
    },
    unlocked(state, id) {
      const o = byId.get(id);
      return o ? o.unlocked(state) : false;
    },
  };

  const feat = defineFeature({
    key: def.key,
    reach: def.reach,
    reset: "never",
    initial: (): OverlayState => ({
      active: null,
      activeByTarget: {},
      completed: {},
      enteredAt: {},
    }),
    actions: (api: FeatureApi<NeedsOf<R> & Record<K, OverlayState>>) => {
      const any = api as unknown as FeatureApi<object>;
      const enter = (id: string): OverlayFailure | null => {
        const o = byId.get(id);
        if (!o) return "unknown";
        const state = api.get() as unknown as G;
        if (!o.unlocked(state)) return "locked";
        const slice = api.get()[def.key];
        if (mode === "exclusive" && slice.active !== null && slice.active !== id) {
          return "busy";
        }
        const depth = o.resetDepth ?? 0;
        const now = api.now();
        api.set((draft) => {
          if (depth > 0) any.resetRun(draft as Draft<object>, { now, depth });
          const s = (draft as Record<string, OverlayState>)[def.key];
          if (!s) return;
          s.active = id;
          s.activeByTarget[o.target] = id;
          s.enteredAt[id] = now;
        });
        return null;
      };
      const leave = (id: string): boolean => {
        const o = byId.get(id);
        if (!o) return false;
        const slice = api.get()[def.key];
        const isActive = mode === "exclusive" ? slice.active === id : slice.activeByTarget[o.target] === id;
        if (!isActive) return false;
        const depth = o.resetDepth ?? 0;
        const now = api.now();
        api.set((draft) => {
          if (depth > 0) any.resetRun(draft as Draft<object>, { now, depth });
          const s = (draft as Record<string, OverlayState>)[def.key];
          if (!s) return;
          if (s.active === id) s.active = null;
          if (s.activeByTarget[o.target] === id) s.activeByTarget[o.target] = null;
        });
        return true;
      };
      return {
        enter,
        leave,
        toggle(id: string): OverlayFailure | null {
          const o = byId.get(id);
          if (!o) return "unknown";
          const slice = api.get()[def.key];
          const isActive = mode === "exclusive" ? slice.active === id : slice.activeByTarget[o.target] === id;
          if (isActive) {
            leave(id);
            return null;
          }
          return enter(id);
        },
      };
    },
    steps: {
      settle: {
        goal(d, ctx) {
          const s = (d as Record<string, OverlayState>)[def.key];
          if (!s) return;
          for (const id of activeIds(s)) {
            const o = byId.get(id);
            if (!o?.goal?.(d as unknown as G)) continue;
            const count = (s.completed[id] ?? 0) + 1;
            s.completed[id] = count;
            if (s.active === id) s.active = null;
            if (s.activeByTarget[o.target] === id) s.activeByTarget[o.target] = null;
            const depth = o.resetDepth ?? 0;
            if (depth > 0) ctx.resetRun(d as Draft<object>, { now: ctx.now, depth });
            def.onComplete?.(d as unknown as Draft<G>, id, count);
          }
        },
      },
    },
  });

  return Object.assign(feat, {
    select,
    def: {
      list: def.list,
      mode,
      overlay: (id: string) => byId.get(id),
    },
    draft: {},
  }) as unknown as OverlaysFeature<K, G, Rule>;
}
