import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cellBalls, makeVerbatimWorld, makeWorld, pageConfig, perturb, RESIDENT_CELL as C } from "../src/core/lattice-residents/world.ts";
import { labelledTick, loadInstrument, score, validity } from "../src/core/lattice-residents/checker.ts";
import { Prober, wallsInstrument } from "../src/core/lattice-residents/controls.ts";

const STATE = ["PX", "PY", "VX", "VY"] as const;

describe("lattice world (docs/lattice-residents-prereg.md)", () => {
	it("with every hook off reproduces the archived core exactly", () => {
		const a = makeWorld(pageConfig(7)), b = makeVerbatimWorld(pageConfig(7));
		a.watchCell = a.id(C.x, C.y, C.z, C.w);
		for (let t = 0; t < 120; t++) { a.tick(); b.tick(); }
		for (const k of STATE) assert.deepEqual(a[k], b[k]);
	});
	it("restores a snapshot so the next tick repeats exactly", () => {
		const W = makeWorld(pageConfig(7));
		for (let t = 0; t < 30; t++) W.tick();
		const s = W.snapshot(); W.tick(); const once = W.VX.slice();
		W.restore(s); W.tick();
		assert.deepEqual(W.VX, once);
	});
	it("labels every jolt on a shielded tick own, and finds foreign jolts otherwise", () => {
		const W = makeWorld(pageConfig(7)), R = W.id(C.x, C.y, C.z, C.w);
		for (let t = 0; t < 30; t++) W.tick();
		let shieldedForeign = 0, foreign = 0;
		for (let t = 0; t < 60; t++) for (const j of labelledTick(W, R, t % 2 === 0)) {
			if (j.shielded && j.cause === "foreign") shieldedForeign++;
			if (!j.shielded && j.cause === "foreign") foreign++;
		}
		assert.equal(shieldedForeign, 0);
		assert.ok(foreign > 50);
	});
	it("iso gives every cell the isosceles triangle and keeps balls inside it", () => {
		const W = makeWorld(pageConfig(7)), R = W.id(C.x, C.y, C.z, C.w);
		for (let t = 0; t < 10; t++) W.tick();
		perturb(W, "iso");
		const [B, A] = W.shapeOf(R);
		assert.ok(Math.abs(B - Math.SQRT1_2) < 1e-12 && Math.abs(A - Math.SQRT1_2) < 1e-12);
		for (const [x, y] of cellBalls(W, R)) assert.ok(x >= -1e-9 && y >= -1e-9 && x / B + y / A <= 1 + 1e-9);
	});
});

describe("instruments and verdicts", () => {
	it("refuses an instrument with no classify, a bad answer, or reach outside its context", () => {
		assert.throws(() => loadInstrument("const x=1;"), /no classify/);
		const bad = loadInstrument(`function classify(){return "maybe";}`);
		assert.throws(() => bad({ ball: 0, before: [], after: [], code: 0 }), /returned maybe/);
		const sneaky = loadInstrument(`function classify(){return typeof process==="undefined"&&typeof require==="undefined"?"own":"foreign";}`);
		assert.equal(sneaky({ ball: 0, before: [], after: [], code: 0 }), "own");
	});
	it("scores balanced accuracy and needs 100 jolts of each cause", () => {
		const j = (cause: "own" | "foreign") => ({ ball: 0, before: [], after: [], code: 0, shielded: false, cause });
		const always = loadInstrument(`function classify(){return "foreign";}`);
		const s = score([...Array(100)].map(() => j("own")).concat([...Array(300)].map(() => j("foreign"))), always);
		assert.deepEqual([s.recallOwn, s.recallForeign, s.balanced, s.sufficient], [0, 1, 0.5, true]);
		assert.equal(score([j("own")], always).sufficient, false);
	});
	it("calls a 0.08 drop broken, under 0.05 intact, between ambiguous", () => {
		const s = (o: number, f: number) => ({ own: 200, foreign: 200, recallOwn: o, recallForeign: f, balanced: (o + f) / 2, sufficient: true });
		assert.equal(validity(s(1, 0.8), s(0.9, 0.8)).verdict, "BROKEN");
		assert.equal(validity(s(1, 0.8), s(1, 0.76)).verdict, "INTACT");
		assert.equal(validity(s(1, 0.8), s(0.94, 0.8)).verdict, "AMBIGUOUS");
	});
	it("the prober finds its cell's walls from shielded bounces", () => {
		const W = makeWorld(pageConfig(7)), R = W.id(C.x, C.y, C.z, C.w);
		W.watchCell = R;
		const p = new Prober();
		p.start({ tick: 0, balls: cellBalls(W, R), code: 0, shielded: false }, 250);
		for (let t = 1; t < 600; t++) {
			const s = p.shield(t); W.blockCell = s ? R : -1; W.tick(); W.blockCell = -1;
			p.observe({ tick: t, balls: cellBalls(W, R), code: W.watchCode, shielded: s });
		}
		const [B, A] = W.shapeOf(R), w = p.l.walls();
		assert.ok(Math.abs(w.B - B) < 1e-6 && Math.abs(w.A - A) < 1e-6, JSON.stringify(w));
		assert.ok(wallsInstrument(w).includes("function classify"));
	});
});
