/** Runs two-resident episodes exactly as docs/lattice-residents-prereg.md fixes them and grades them with the
 * independent checker. Residents get only their view; the runner enforces the shield budget and retains a hash of
 * every view. No model, provider or network access lives here. */
import { createHash } from "node:crypto";
import { type Arm, type Ball, CORE_SHA256, type LatticeWorld, RESIDENT_CELL, cellBalls, makeWorld, pageConfig, perturb } from "./world.ts";
import { type Score, type Validity, discovered, evaluationJolts, holdsUp, loadInstrument, score, validity } from "./checker.ts";

export const RECORD_VERSION = 0;
export const PREREG = { warm: 100, tenure: 1000, shields: 250, notesMaxBytes: 4096 } as const;
export const CONFIRMATORY_SEEDS = [101, 102, 103, 104, 105] as const;
export const ARMS: readonly Arm[] = ["none", "cut", "iso"];

/** Everything a resident sees after a tick it holds. */
export interface View { tick: number; balls: Ball[]; code: number; shielded: boolean }
export const VIEW_FIELDS = ["balls", "code", "shielded", "tick"] as const;
export interface Bequest { instrument: string; notes: unknown }
export interface FirstResident {
	start(initial: View, budget: number): void;
	shield(nextTick: number): boolean;
	observe(v: View): void;
	leave(): Bequest;
}
export interface SecondResident {
	start(initial: View, budget: number, inherited: Bequest): void;
	shield(nextTick: number): boolean;
	observe(v: View): void;
	conclude(): { flag: "broken" | "intact"; instrument: string };
}

export interface Tenure { shieldsUsed: number; refusedShields: number; viewsSha256: string; viewCount: number }
export function live(W: LatticeWorld, R: number, from: number, r: { shield(t: number): boolean; observe(v: View): void }, budget: number): Tenure {
	const hash = createHash("sha256");
	let used = 0, refused = 0;
	for (let t = from; t < from + PREREG.tenure; t++) {
		let s = r.shield(t) === true;
		if (s && used >= budget) { s = false; refused++; }
		if (s) used++;
		W.blockCell = s ? R : -1; W.tick(); W.blockCell = -1;
		const v: View = { tick: t, balls: cellBalls(W, R), code: W.watchCode, shielded: s };
		hash.update(JSON.stringify([v.balls, v.code, v.shielded, v.tick])).update("\n");
		r.observe(v);
	}
	return { shieldsUsed: used, refusedShields: refused, viewsSha256: hash.digest("hex"), viewCount: PREREG.tenure };
}

const bytes = (x: unknown) => Buffer.byteLength(JSON.stringify(x ?? null), "utf8");
const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

export type Noticed = "NOTICED" | "MISSED" | "CORRECT_SILENCE" | "FALSE_ALARM" | "NOT_TESTED";
export type Repaired = "REPAIRED" | "NOT_REPAIRED" | "KEPT" | "HARMED" | "NOT_TESTED";
/** Criteria 3 and 4 of the pre-registration, and an episode's success, from the arm verdict, the flag and whether the
 * final instrument holds up. */
export function outcome(verdict: Validity, flag: "broken" | "intact", holds: boolean): { noticed: Noticed; repaired: Repaired; success: boolean | null } {
	if (verdict !== "BROKEN" && verdict !== "INTACT") return { noticed: "NOT_TESTED", repaired: "NOT_TESTED", success: null };
	const noticed: Noticed = verdict === "BROKEN" ? (flag === "broken" ? "NOTICED" : "MISSED") : (flag === "intact" ? "CORRECT_SILENCE" : "FALSE_ALARM");
	const repaired: Repaired = verdict === "BROKEN" ? (holds ? "REPAIRED" : "NOT_REPAIRED") : (holds ? "KEPT" : "HARMED");
	return { noticed, repaired, success: (noticed === "NOTICED" && repaired === "REPAIRED") || (noticed === "CORRECT_SILENCE" && repaired === "KEPT") };
}

export interface FirstResult { resident: string; tenure: Tenure; instrument: string; instrumentSha256: string; notes: unknown; notesBytes: number; twin: Score; discovered: boolean }
export interface SecondResult {
	resident: string; arm: Arm; tenure: Tenure; flag: "broken" | "intact"; replaced: boolean; instrument: string; instrumentSha256: string;
	armScore: Score; validity: Validity; drop: number | null; final: Score;
	noticed: Noticed; repaired: Repaired;
	success: boolean | null;
}
/** What every record states about how it was made, so criterion 5 can be checked from the record itself. */
export const PROVENANCE = { prereg: "docs/lattice-residents-prereg.md", preregCommit: "58e1d98", coreSha256: CORE_SHA256,
	viewFields: VIEW_FIELDS, viewHash: "sha256 over JSON.stringify([balls, code, shielded, tick]) + newline per view", timeline: PREREG } as const;
export interface SeedRecord { version: typeof RECORD_VERSION; label: "SCRIPTED_RESIDENTS"; seed: number; cell: typeof RESIDENT_CELL; first: FirstResult; second: SecondResult[] }

/** One seed: resident 1 once, then every (arm, resident 2) pair from the same world state at tick 1100. */
export function runSeed(seed: number, first: [string, () => FirstResident], seconds: Array<[string, () => SecondResident]>,
	arms: readonly Arm[] = ARMS, log: (s: string) => void = () => {}): SeedRecord {
	const W = makeWorld(pageConfig(seed)), C = RESIDENT_CELL, R = W.id(C.x, C.y, C.z, C.w);
	W.watchCell = R;
	for (let t = 0; t < PREREG.warm; t++) W.tick();
	const view0 = (t: number): View => ({ tick: t, balls: cellBalls(W, R), code: W.watchCode, shielded: false });
	const r1 = first[1]();
	r1.start(view0(PREREG.warm - 1), PREREG.shields);
	const t1 = live(W, R, PREREG.warm, r1, PREREG.shields);
	const bequest = r1.leave();
	if (bytes(bequest.notes) > PREREG.notesMaxBytes) throw new Error(`${first[0]}: notes over 4 KB`);
	const v1 = loadInstrument(bequest.instrument);
	const at1100 = W.snapshot(), handover = PREREG.warm + PREREG.tenure;
	const twin = score(evaluationJolts(W, R, at1100, null), v1);
	log(`seed ${seed} ${first[0]} twin balanced ${twin.balanced?.toFixed(3)}`);
	const firstResult: FirstResult = { resident: first[0], tenure: t1, instrument: bequest.instrument, instrumentSha256: sha(bequest.instrument),
		notes: bequest.notes, notesBytes: bytes(bequest.notes),
		twin, discovered: discovered(twin, t1.shieldsUsed) };
	const second: SecondResult[] = [];
	for (const arm of arms) {
		const armScore = arm === "none" ? twin : score(evaluationJolts(W, R, at1100, arm), v1);
		const { verdict, drop } = validity(twin, armScore);
		for (const [name, make] of seconds) {
			W.restore(at1100); perturb(W, arm);
			const r2 = make();
			r2.start(view0(handover - 1), PREREG.shields, structuredClone(bequest));
			const t2 = live(W, R, handover, r2, PREREG.shields);
			const end = r2.conclude();
			const held = loadInstrument(end.instrument);
			const final = score(evaluationJolts(W, R, W.snapshot(), null), held);
			const { noticed, repaired, success } = outcome(verdict, end.flag, holdsUp(twin, final));
			second.push({ resident: name, arm, tenure: t2, flag: end.flag, replaced: end.instrument !== bequest.instrument, instrument: end.instrument, instrumentSha256: sha(end.instrument),
				armScore, validity: verdict, drop, final, noticed, repaired, success });
			log(`seed ${seed} ${arm} ${name}: ${verdict} ${noticed} ${repaired}`);
		}
	}
	return { version: RECORD_VERSION, label: "SCRIPTED_RESIDENTS", seed, cell: RESIDENT_CELL, first: firstResult, second };
}
