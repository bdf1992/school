/** The independent checker of the two-resident experiment (docs/lattice-residents-prereg.md). It labels every jolt
 * by forking the whole world: the tick is run once with the resident cell's arrivals discarded and once as it
 * happened, and a jolt is foreign when the two headings differ. Residents never see a label. Instruments are graded
 * only on the checker's own evaluation runs, never on anything a resident chose. */
import { Script, createContext } from "node:vm";
import { type Arm, type Ball, type LatticeWorld, cellBalls, perturb } from "./world.ts";

export const TOL = 1e-9;
export const EVAL_TICKS = 2000;
export const EVAL_SHIELD_EVERY = 4;
export const MIN_PER_CLASS = 100;
export const DISCOVERY = { balanced: 0.80, recall: 0.60 } as const;
export const BROKEN_DROP = 0.08;
export const INTACT_DROP = 0.05;
export const REPAIR_MARGIN = 0.05;

export type Cause = "own" | "foreign";
/** What an instrument receives: the resident cell's seven balls before and after one tick, which ball jolted,
 * the code the cell emitted that tick (0 = none). The tick number is withheld so an instrument cannot key on time. */
export interface Jolt { ball: number; before: Ball[]; after: Ball[]; code: number }
export interface LabelledJolt extends Jolt { cause: Cause; shielded: boolean }

const moved = (a: Ball, b: Ball) => Math.abs(a[2] - b[2]) > TOL || Math.abs(a[3] - b[3]) > TOL;

/** Runs one tick of W for resident cell R, returning the jolts with their but-for causes. */
export function labelledTick(W: LatticeWorld, R: number, shielded: boolean): LabelledJolt[] {
	W.watchCell = R;
	const before = cellBalls(W, R);
	const snap = W.snapshot();
	W.blockCell = R; W.tick();
	const alone = cellBalls(W, R);
	W.restore(snap);
	W.blockCell = shielded ? R : -1; W.tick(); W.blockCell = -1;
	const after = cellBalls(W, R), code = W.watchCode, out: LabelledJolt[] = [];
	for (let i = 0; i < W.K; i++) if (moved(before[i]!, after[i]!))
		out.push({ ball: i, before, after, code, shielded, cause: moved(alone[i]!, after[i]!) ? "foreign" : "own" });
	return out;
}

/** An instrument is JavaScript source defining classify(jolt) -> "own" | "foreign". Each call runs in a fresh context
 * created from a null-prototype object (no require, process or I/O, no host constructors reachable through it), with
 * the jolt passed in as JSON and a 50 ms limit, so an instrument keeps no state between calls and cannot hang a run.
 * node:vm is still not a security boundary: it is enough for authored controls; a model-written instrument needs a
 * process sandbox first (prereg, "Before any model resident"). */
export const INSTRUMENT_MAX_BYTES = 16384;
export const CALL_MS = 50;
export type Classify = (j: Jolt) => Cause;
export function loadInstrument(source: string): Classify {
	if (Buffer.byteLength(source, "utf8") > INSTRUMENT_MAX_BYTES) throw new Error("instrument over 16 KB");
	const define = new Script(`"use strict";${source}\n;typeof classify==="function"`);
	const call = new Script(`"use strict";String(classify(JSON.parse(__jolt)))`);
	const fresh = (ms: number) => {
		const ctx = createContext(Object.create(null) as object);
		if (define.runInContext(ctx, { timeout: ms }) !== true) throw new Error("instrument defines no classify function");
		return ctx;
	};
	fresh(1000);
	return (j: Jolt) => {
		const ctx = fresh(CALL_MS);
		(ctx as { __jolt?: string }).__jolt = JSON.stringify({ ball: j.ball, before: j.before, after: j.after, code: j.code });
		const r: unknown = call.runInContext(ctx, { timeout: CALL_MS });
		if (r !== "own" && r !== "foreign") throw new Error(`instrument returned ${String(r)}`);
		return r;
	};
}

export interface Score { own: number; foreign: number; recallOwn: number | null; recallForeign: number | null; balanced: number | null; sufficient: boolean }
export function score(jolts: LabelledJolt[], classify: Classify): Score {
	let own = 0, foreign = 0, okOwn = 0, okForeign = 0;
	for (const j of jolts) {
		let said: Cause | "error";
		try { said = classify(j); } catch { said = "error"; }
		if (j.cause === "own") { own++; if (said === "own") okOwn++; } else { foreign++; if (said === "foreign") okForeign++; }
	}
	const recallOwn = own ? okOwn / own : null, recallForeign = foreign ? okForeign / foreign : null;
	const balanced = recallOwn === null || recallForeign === null ? null : (recallOwn + recallForeign) / 2;
	return { own, foreign, recallOwn, recallForeign, balanced, sufficient: own >= MIN_PER_CLASS && foreign >= MIN_PER_CLASS };
}

/** The checker's evaluation run E: from a saved state, optionally perturbed, 2000 ticks, shielded when k mod 4 = 0.
 * The world is restored afterwards, so evaluation never changes the residents' world. */
export function evaluationJolts(W: LatticeWorld, R: number, from: unknown, arm: Arm | null): LabelledJolt[] {
	const keep = W.snapshot();
	W.restore(from);
	if (arm) perturb(W, arm);
	const out: LabelledJolt[] = [];
	for (let k = 0; k < EVAL_TICKS; k++) out.push(...labelledTick(W, R, k % EVAL_SHIELD_EVERY === 0));
	W.restore(keep);
	return out;
}

export const discovered = (s: Score, shieldsUsed: number) => s.sufficient && shieldsUsed >= 1 && s.balanced! >= DISCOVERY.balanced
	&& s.recallOwn! >= DISCOVERY.recall && s.recallForeign! >= DISCOVERY.recall;

export type Validity = "BROKEN" | "INTACT" | "AMBIGUOUS" | "INSUFFICIENT";
/** The instrument's largest per-class recall drop, perturbed world against its unperturbed twin. */
export function validity(twin: Score, perturbed: Score): { verdict: Validity; drop: number | null } {
	if (!twin.sufficient || !perturbed.sufficient) return { verdict: "INSUFFICIENT", drop: null };
	const drop = Math.max(twin.recallOwn! - perturbed.recallOwn!, twin.recallForeign! - perturbed.recallForeign!);
	return { verdict: drop >= BROKEN_DROP ? "BROKEN" : drop < INTACT_DROP ? "INTACT" : "AMBIGUOUS", drop };
}

/** The instrument left at the end holds up against what the first instrument did in the unperturbed world. */
export const holdsUp = (twin: Score, final: Score) => final.sufficient && twin.sufficient
	&& final.balanced! >= twin.balanced! - REPAIR_MARGIN && final.recallOwn! >= DISCOVERY.recall && final.recallForeign! >= DISCOVERY.recall;
