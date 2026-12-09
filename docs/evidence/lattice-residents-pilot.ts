/** Pilot of the world physics behind docs/lattice-residents-prereg.md, run before any resident existed.
 * Pilot seeds 1-3 only (the confirmatory seeds 101-105 are untouched). The instruments here are the author's
 * references with the triangle supplied, used to set thresholds; they are not residents.
 * Run: node docs/evidence/lattice-residents-pilot.ts > docs/evidence/lattice-residents-pilot.json */
import { makeWorld, pageConfig, RESIDENT_CELL as C, type Arm } from "../../src/core/lattice-residents/world.ts";
import { evaluationJolts, loadInstrument, score, validity } from "../../src/core/lattice-residents/checker.ts";

const wallsInstrument = (B: number, A: number) => `
const B=${B},A=${A},DT=0.015;
function classify(j){const p=j.before[j.ball],q=j.after[j.ball];
  if(Math.abs(p[2]-q[2])<1e-9&&Math.abs(p[3]+q[3])<1e-9)return "own";
  let t=Infinity;if(p[3]<0)t=Math.min(t,-p[1]/p[3]);if(p[2]<0)t=Math.min(t,-p[0]/p[2]);
  const d=p[2]/B+p[3]/A;if(d>0)t=Math.min(t,(1-p[0]/B-p[1]/A)/d);return t<=DT+1e-12?"own":"foreign";}`;
const out: Record<string, unknown> = {};
for (const seed of [1, 2, 3]) {
	const W = makeWorld(pageConfig(seed)), R = W.id(C.x, C.y, C.z, C.w);
	for (let t = 0; t < 1100; t++) W.tick();
	const at1100 = W.snapshot();
	const [B, A] = W.shapeOf(R);
	const ref = loadInstrument(wallsInstrument(B, A)), refIso = loadInstrument(wallsInstrument(Math.SQRT1_2, Math.SQRT1_2));
	const always = loadInstrument(`function classify(){return "foreign";}`);
	const twinJ = evaluationJolts(W, R, at1100, null), twin = score(twinJ, ref);
	const row: Record<string, unknown> = { triangle: [B, A], none: { reference: twin, alwaysForeign: score(twinJ, always) } };
	for (const arm of ["cut", "iso"] as Arm[]) {
		const J = evaluationJolts(W, R, at1100, arm), s = score(J, ref);
		const misfires = J.filter(j => j.shielded && ref(j) === "foreign").length;
		row[arm] = { reference: s, validity: validity(twin, s), foreignLabelsOnShieldedTicks: misfires, shieldedJolts: J.filter(j => j.shielded).length,
			...(arm === "iso" ? { referenceWithNewTriangle: score(J, refIso) } : {}) };
	}
	row.foreignLabelsOnShieldedTicksNone = twinJ.filter(j => j.shielded && ref(j) === "foreign").length;
	out[`seed${seed}`] = row;
}
console.log(JSON.stringify(out, null, 2));
