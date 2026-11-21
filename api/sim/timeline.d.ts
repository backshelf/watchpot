/**
 * The timeline: the rows a sim keeps of a profile as it plays. A sampler takes a row when the time since the run's
 * start passes each of its marks (several passed in one look give one row) and at the close of every day played; the
 * game says what a row holds (`take`). `markdownTable` prints any rows as a table.
 */
export interface Sampler<R> {
    /** Every row taken, in order. */
    readonly rows: R[];
    /** A new run started at `at`: the marks count again from it. */
    restart(at: number): void;
    /** After a look at `now`: one row when a mark has passed since the run's start. */
    look(now: number): void;
    /** A row taken now, outside the marks (a run's milestone). */
    push(row: R): void;
    /** The close of a day: the row replaces the last one when both were taken at the same moment. */
    close(row: R): void;
}
/** Options for `sampler`: the marks, the run's start, how to take a row and how to read its time. */
export interface SamplerOptions<R> {
    /** Milliseconds since the run's start at which a row is taken. */
    marks: readonly number[];
    /** The run's start. */
    start: number;
    take(): R;
    /** When a row was taken, to compare a close with the row before it. */
    at(row: R): number;
}
/** A timeline sampler: a row as the time since the run's start passes each mark, plus milestone and day-end rows. */
export declare function sampler<R>({ marks, start, take, at }: SamplerOptions<R>): Sampler<R>;
/** A markdown table: a header row, its rule, then one line per row of cells. */
export declare function markdownTable(heads: readonly string[], rows: readonly (readonly string[])[]): string;
/** One dry spell between novel events, in played hours and minutes. */
export interface BoredomSpell {
    readonly fromHour: number;
    readonly toHour: number;
    readonly minutes: number;
    readonly endedBy: string | null;
}
/** Tracks the longest stretch of played time without a novel event. */
export interface BoredomTracker {
    /** Records a novel event at `nowMs` (ms of play), closing the current spell. */
    recordNovel(nowMs: number, label: string): void;
    /** Closes the trailing spell at `nowMs` without a novel event. */
    finish(nowMs: number): void;
    /** Longest stretch in played minutes between novel events. */
    maxBoredomMin(nowMs?: number): number;
    /** All recorded dry spells, longest first. */
    spells(nowMs?: number): readonly BoredomSpell[];
}
/** Tracks boredom spells from `startMs` (default 0). */
export declare function boredomTracker(startMs?: number): BoredomTracker;
/** Tracks prestige resets per layer key to flag farmable reset rates. */
export interface ResetRateTracker {
    /** Records a reset for `layer` at `nowMs`. */
    recordReset(layer: string, nowMs: number): void;
    /** Resets per played minute per layer up to `nowMs`. */
    resetsPerMin(nowMs: number): Record<string, number>;
    /** Layers whose reset rate exceeds `threshold` (default 2.0 resets/min). */
    flagged(nowMs: number, threshold?: number): string[];
}
/** Tracks reset rates per layer from `startMs` (default 0). */
export declare function resetRateTracker(startMs?: number): ResetRateTracker;
