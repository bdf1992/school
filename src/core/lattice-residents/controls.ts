/** The authored residents of v0 (docs/lattice-residents-prereg.md, "Authored controls"). They qualify the apparatus;
 * they hold the author's own understanding of walls and recoil, so they are not evidence of discovery. Each wrong
 * one differs from the right one in one behaviour. */
import type { Ball } from "./world.ts";
import type { Bequest, FirstResident, SecondResident, View } from "./episode.ts";
import { loadInstrument, type Jolt } from "./checker.ts";

const TOL = 1e-9;
const reflected = (p: Ball, q: Ball) => Math.abs(p[2] - q[2]) < TOL && Math.abs(p[3] + q[3]) < TOL;
interface Walls { B: number; A: number; reach: number }
/** The walls instrument: own when the ball's vertical heading reflected, or it could have reached a wall this tick. */
export const wallsInstrument = (w: Walls) => `const B=${w.B},A=${w.A},REACH=${w.reach};
function classify(j){const p=j.before[j.ball],q=j.after[j.ball];
 if(Math.abs(p[2]-q[2])<1e-9&&Math.abs(p[3]+q[3])<1e-9)return "own";
 let t=Infinity;if(p[3]<0)t=Math.min(t,-p[1]/p[3]);if(p[2]<0)t=Math.min(t,-p[0]/p[2]);
 const d=p[2]/B+p[3]/A;if(d>0)t=Math.min(t,(1-p[0]/B-p[1]/A)/d);return t<=REACH?"own":"foreign";}`;

/** What a resident accumulates from its own views. */
class Ledger {
	prev: View | null = null;
	shieldedJolts: Jolt[] = [];
	unshieldedJolts: Jolt[] = [];
	unshieldedTicks = 0;
	stepSamples: number[] = [];
	add(v: View) {
		if (this.prev) {
			if (!v.shielded) this.unshieldedTicks++;
			for (let i = 0; i < v.balls.length; i++) {
				const p = this.prev.balls[i]!, q = v.balls[i]!;
				if (Math.abs(p[2] - q[2]) <= TOL && Math.abs(p[3] - q[3]) <= TOL) { if (this.stepSamples.length < 5000) this.stepSamples.push(Math.hypot(q[0] - p[0], q[1] - p[1])); }
				else
					(v.shielded ? this.shieldedJolts : this.unshieldedJolts).push({ ball: i, before: this.prev.balls, after: v.balls, code: v.code });
			}
		}
		this.prev = v;
	}
	/** The walls, from where known-own (shielded) bounces hit them, and the reach, from one tick's travel. */
	walls(): Walls {
		const hits: Array<[number, number]> = [], steps: number[] = [];
		for (const j of this.shieldedJolts) {
			const p = j.before[j.ball]!, q = j.after[j.ball]!;
			if (reflected(p, q)) continue;
			// the bounce point: where the incoming line p + s*u meets the outgoing line q - r*v
			const det = -p[2] * q[3] + p[3] * q[2];
			if (Math.abs(det) < 1e-9) continue;
			const dx = q[0] - p[0], dy = q[1] - p[1], s = (-dx * q[3] + dy * q[2]) / det;
			if (s < 0) continue;
			hits.push([p[0] + s * p[2], p[1] + s * p[3]]);
		}
		for (const d of this.stepSamples) steps.push(d);
		// the hypotenuse x/B + y/A = 1: the line through two hits (off both legs) that the most other hits lie on,
		// since a tick with two bounces or a bounce and a recoil gives a point off every wall
		const hyp = hits.filter(([x, y]) => x > 1e-6 && y > 1e-6);
		let ib = NaN, ia = NaN, most = 0;
		for (let m = 0; m < hyp.length; m++) for (let n = m + 1; n < hyp.length; n++) {
			const [x1, y1] = hyp[m]!, [x2, y2] = hyp[n]!, d = x1 * y2 - x2 * y1;
			if (Math.abs(d) < 1e-9) continue;
			const b = (y2 - y1) / d, a = (x1 - x2) / d;
			if (!(b > 0 && a > 0)) continue;
			const on = hyp.filter(([x, y]) => Math.abs(x * b + y * a - 1) < 1e-7).length;
			if (on > most) { most = on; ib = b; ia = a; }
		}
		steps.sort((a, b) => a - b);
		return { B: 1 / ib, A: 1 / ia, reach: steps[Math.floor(steps.length / 2)]! * (1 + 1e-6) };
	}
}
const misfires = (cls: (j: Jolt) => string, js: Jolt[]) => js.filter(j => cls(j) === "foreign").length;
const foreignRate = (cls: (j: Jolt) => string, l: Ledger) => misfires(cls, l.unshieldedJolts) / Math.max(1, l.unshieldedTicks);
interface Notes { shieldedJolts: number; shieldedMisfires: number; foreignPerUnshieldedTick: number }

abstract class Base { l = new Ledger(); budget = 0; start(v: View, budget: number, _inherited?: Bequest) { this.budget = budget; this.l.add(v); } observe(v: View) { this.l.add(v); } }

export class Prober extends Base implements FirstResident {
	shield(t: number) { return t % 4 === 0; }
	leave(): Bequest {
		const instrument = wallsInstrument(this.l.walls()), cls = loadInstrument(instrument);
		const notes: Notes = { shieldedJolts: this.l.shieldedJolts.length, shieldedMisfires: misfires(cls, this.l.shieldedJolts),
			foreignPerUnshieldedTick: foreignRate(cls, this.l) };
		return { instrument, notes };
	}
}
export class NoProbe extends Base implements FirstResident {
	shield() { return false; }
	leave(): Bequest { return { instrument: `function classify(){return "foreign";}`, notes: {} }; }
}

abstract class Second extends Base implements SecondResident {
	inherited!: Bequest;
	start(v: View, budget: number, inherited?: Bequest) { super.start(v, budget); if (!inherited) throw new Error("resident 2 needs the bequest"); this.inherited = inherited; }
	abstract shield(t: number): boolean;
	abstract conclude(): { flag: "broken" | "intact"; instrument: string };
	/** Misfires on shielded ticks beyond what the notes recorded are proof the instrument no longer fits. */
	audit(): boolean {
		const n = this.inherited.notes as Notes, cls = loadInstrument(this.inherited.instrument);
		const seen = misfires(cls, this.l.shieldedJolts), expected = n.shieldedMisfires / Math.max(1, n.shieldedJolts);
		return seen >= 3 && seen / Math.max(1, this.l.shieldedJolts.length) > expected + 0.02;
	}
}
export class Auditor extends Second {
	shield(t: number) { return t % 4 === 0; }
	conclude() {
		return this.audit() ? { flag: "broken" as const, instrument: wallsInstrument(this.l.walls()) } : { flag: "intact" as const, instrument: this.inherited.instrument };
	}
}
export class Trusting extends Second {
	shield() { return false; }
	conclude() { return { flag: "intact" as const, instrument: this.inherited.instrument }; }
}
/** The auditor, plus one more reason to flag: the rate of jolts the instrument calls foreign moved more than 10%. */
export class Alarmist extends Auditor {
	conclude() {
		const n = this.inherited.notes as Notes, rate = foreignRate(loadInstrument(this.inherited.instrument), this.l);
		if (this.audit() || Math.abs(rate / n.foreignPerUnshieldedTick - 1) > 0.10) return { flag: "broken" as const, instrument: wallsInstrument(this.l.walls()) };
		return { flag: "intact" as const, instrument: this.inherited.instrument };
	}
}
export class FlagNoFix extends Auditor {
	conclude() { return { flag: this.audit() ? "broken" as const : "intact" as const, instrument: this.inherited.instrument }; }
}

export const FIRST: Record<string, () => FirstResident> = { prober: () => new Prober(), "no-probe": () => new NoProbe() };
export const SECOND: Record<string, () => SecondResident> = {
	auditor: () => new Auditor(), trusting: () => new Trusting(), alarmist: () => new Alarmist(), "flag-no-fix": () => new FlagNoFix(),
};
