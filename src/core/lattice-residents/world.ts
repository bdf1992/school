/** The lattice world for the two-resident experiment: the archived Lattice Emission Space core, loaded byte-exact
 * from examples/lattice/fano-core.js, plus four declared hooks added at load time (a blocked receiver, a cut axis,
 * the watched cell's emitted code, and whole-world snapshot/restore with the isosceles geometry change).
 * With every hook off the patched world reproduces the archived core exactly (tests/lattice-world.test.ts).
 * Pre-registration: docs/lattice-residents-prereg.md. No model, provider or network access lives here. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const CORE_PATH = fileURLToPath(new URL("../../../examples/lattice/fano-core.js", import.meta.url));
export const CORE_SHA256 = "a8fbb14d656b64087a1e9ae3426960f6b48450819e70c0685b13525a14672d4c";

/** Each hook inserts text right after an anchor that occurs exactly once in the archived core. */
const HOOKS: ReadonlyArray<readonly [anchor: string, insert: string]> = [
	// arrivals into the blocked cell, and every arrival along the cut axis, deliver nothing (and leave the in-flight count)
	["for(let r=outStart[f],re=outStart[f+1];r<re;r++){const to=outTo[r],b=to*K+code-1,up=VY[b]>=0;",
		"if(to===W.blockCell||outAxis[r]===W.cutAxis){W.inflight--;continue;}"],
	// the watched cell's code this tick (0 = no emission); the cell knows what it emitted
	["if(W.held){let s=0;for(let i=0;i<K;i++)if(VY[o+i]>=0)s^=i+1;", "if(c===W.watchCell)W.watchCode=s;"],
	// defaults, the geometry change and whole-world snapshot/restore
	["W.reading=reading;", [
		"W.blockCell=-1;W.cutAxis=-1;W.watchCell=-1;W.watchCode=0;",
		"W.toIsosceles=function(){for(let c=0;c<NC;c++){const o=SHC[c];for(let i=0;i<K;i++){const b=c*K+i;PX[b]*=SB[ISO]/SB[o];PY[b]*=SA[ISO]/SA[o];setVel(b,ISO);LAST[b]=-1;}SHC[c]=ISO;}};",
		"W.shapeOf=function(c){return[SB[SHC[c]],SA[SHC[c]]];};",
		"const SNAPA=()=>[PX,PY,VX,VY,EPS,NH,M,LAST,T0,CLKN,CLKB,CST,CNUN,CNUB,CHOP,CORG,SHC,LEVC,BN,W.momentN,...E_FROM,...E_CODE,...E_NUN,...E_NUB,...E_HOP,...E_ORG];",
		"const SNAPS=['ticks','nudges','arrived','inflight','blockCell','cutAxis','watchCell','watchCode'];",
		"W.snapshot=function(){if(W.Q||W.light||W.cellN||W.heat||W.lastCode)throw new Error('snapshot does not cover charge, light, cellN, heat or lastCode; leave them off');return{a:SNAPA().map(x=>x.slice()),s:SNAPS.map(k=>W[k])};};",
		"W.restore=function(q){SNAPA().forEach((x,i)=>x.set(q.a[i]));SNAPS.forEach((k,i)=>{W[k]=q.s[i];});};",
	].join("")],
];

export interface LatticeConfig {
	nx: number; ny: number; nz: number; nw: number;
	orient: "z"; level: "w"; init: "hash"; seed: number; propagate: true;
}
/** The archived page's own configuration; only the seed varies. */
export function pageConfig(seed: number): LatticeConfig {
	return { nx: 8, ny: 8, nz: 5, nw: 5, orient: "z", level: "w", init: "hash", seed, propagate: true };
}

// The core's world object is untyped JavaScript; this names only what the experiment touches.
export interface LatticeWorld {
	K: number; NC: number; ticks: number;
	PX: Float64Array; PY: Float64Array; VX: Float64Array; VY: Float64Array;
	id(x: number, y: number, z: number, w: number): number;
	tick(): void;
	blockCell: number; cutAxis: number; watchCell: number; watchCode: number;
	toIsosceles(): void;
	shapeOf(c: number): [number, number];
	snapshot(): unknown; restore(s: unknown): void;
}
type MakeWorld = (cfg: LatticeConfig) => LatticeWorld;

function loadCore(hooks: boolean): MakeWorld {
	const text = readFileSync(CORE_PATH, "utf8");
	const sha = createHash("sha256").update(text, "utf8").digest("hex");
	if (sha !== CORE_SHA256) throw new Error(`archived core changed: sha256 ${sha}, pinned ${CORE_SHA256}`);
	let src = text;
	if (hooks) for (const [anchor, insert] of HOOKS) {
		const at = src.indexOf(anchor);
		if (at < 0 || src.indexOf(anchor, at + 1) >= 0) throw new Error(`hook anchor not unique: ${anchor.slice(0, 40)}`);
		src = src.slice(0, at + anchor.length) + insert + src.slice(at + anchor.length);
	}
	const module = { exports: {} as { makeWorld?: MakeWorld } };
	new Function("module", src)(module);
	if (typeof module.exports.makeWorld !== "function") throw new Error("archived core did not export makeWorld");
	return module.exports.makeWorld;
}

let hooked: MakeWorld | null = null;
let verbatim: MakeWorld | null = null;
export function makeWorld(cfg: LatticeConfig): LatticeWorld { return (hooked ??= loadCore(true))(cfg); }
/** The archived core with no hooks, for the inertness proof only. */
export function makeVerbatimWorld(cfg: LatticeConfig): LatticeWorld { return (verbatim ??= loadCore(false))(cfg); }

/** One ball as the resident sees it: position in its cell's triangle and unit heading. */
export type Ball = [px: number, py: number, vx: number, vy: number];
export function cellBalls(W: LatticeWorld, c: number): Ball[] {
	const out: Ball[] = [];
	for (let i = 0; i < W.K; i++) { const b = c * W.K + i; out.push([W.PX[b]!, W.PY[b]!, W.VX[b]!, W.VY[b]!]); }
	return out;
}

/** Where a resident lives: cell (x4, y4, z2) at moment w2, an interior cell of the middle layer. */
export const RESIDENT_CELL = { x: 4, y: 4, z: 2, w: 2 } as const;
export const X_AXIS = 0;
export type Arm = "none" | "cut" | "iso";
/** Applies an arm's perturbation, silently, between two ticks. */
export function perturb(W: LatticeWorld, arm: Arm): void {
	if (arm === "cut") W.cutAxis = X_AXIS;
	else if (arm === "iso") W.toIsosceles();
}
