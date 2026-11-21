import type { Draft } from "immer";
import { type Feature, type ReachOf, type ReachShape } from "./feature";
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
export type OverlaysFeature<K extends string, G, Rule extends string> = Feature<K, OverlayState, OverlayActions> & OverlayHelpers<K, G, Rule>;
/**
 * Defines a tier-level rule overlays feature.
 */
export declare function defineOverlays<const K extends string, Rule extends string = string, const R extends ReachShape = readonly [], G extends object = Record<K, OverlayState> & ReachOf<R>>(def: {
    readonly key: K;
    readonly reach?: R | (() => R);
    readonly list: readonly OverlayDef<G, Rule>[];
    readonly mode?: OverlayMode;
    readonly onComplete?: (draft: Draft<G>, id: string, completions: number) => void;
}): OverlaysFeature<K, G, Rule>;
