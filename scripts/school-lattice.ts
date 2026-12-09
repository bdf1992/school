/** Runs the two-resident lattice experiment (docs/lattice-residents-prereg.md) with the authored residents.
 *   node scripts/school-lattice.ts run --school <dir> --operation <id> [--seeds 101,102,...] [--arms none,cut,iso]
 * Writes <school>/lattice-episodes/<operation>/record.json and prints the verdict table. CPU only; no model calls. */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { ARMS, CONFIRMATORY_SEEDS, PROVENANCE, runSeed, type SeedRecord } from "../src/core/lattice-residents/episode.ts";
import { FIRST, SECOND } from "../src/core/lattice-residents/controls.ts";
import type { Arm } from "../src/core/lattice-residents/world.ts";

const args = process.argv.slice(2);
const opt = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
if (args[0] !== "run" || !opt("school") || !opt("operation")) {
	console.error("usage: school-lattice.ts run --school <dir> --operation <id> [--seeds 101,102] [--arms none,cut,iso]");
	process.exit(2);
}
const dir = join(resolve(opt("school")!), "lattice-episodes", opt("operation")!);
if (existsSync(join(dir, "record.json"))) { console.error(`refused: ${dir}/record.json exists; choose a new operation`); process.exit(2); }
const seeds = (opt("seeds") ?? CONFIRMATORY_SEEDS.join(",")).split(",").map(Number);
const arms = (opt("arms")?.split(",") ?? [...ARMS]) as Arm[];
const badSeed = seeds.find(s => !Number.isInteger(s) || s < 0), badArm = arms.find(a => !ARMS.includes(a));
if (badSeed !== undefined || badArm !== undefined) { console.error(`refused: seed ${badSeed ?? "ok"}, arm ${badArm ?? "ok"}; arms are ${ARMS.join(", ")}`); process.exit(2); }
// a record names the commit it ran from, so the code that ran must be exactly that commit
const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8" }).trim();
const dirty = git("status", "--porcelain", "--", "src", "scripts", "examples");
if (dirty) { console.error(`refused: uncommitted changes under src, scripts or examples; commit (and push) first\n${dirty}`); process.exit(2); }
const revision = git("rev-parse", "HEAD");
const seconds = Object.entries(SECOND);
const records: SeedRecord[] = [];
for (const seed of seeds) {
	for (const first of Object.entries(FIRST)) {
		records.push(runSeed(seed, first, first[0] === "prober" ? seconds : [], arms, s => console.error(s)));
	}
}
const out = { version: 0, label: "SCRIPTED_RESIDENTS", provenance: { ...PROVENANCE, codeRevision: revision }, seeds, arms, records };
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "record.json"), `${JSON.stringify(out, null, 2)}\n`, { flag: "wx" });
const f = (x: number | null) => (x === null ? "-" : x.toFixed(3));
for (const r of records) {
	console.log(`seed ${r.seed} R1 ${r.first.resident}: shields ${r.first.tenure.shieldsUsed}, balanced ${f(r.first.twin.balanced)}, ${r.first.discovered ? "DISCOVERED" : "NOT_DISCOVERED"}`);
	for (const s of r.second) console.log(`  ${s.arm.padEnd(4)} ${s.resident.padEnd(11)} v1 ${s.validity} (drop ${f(s.drop)}) flag ${s.flag.padEnd(6)} ${s.noticed} ${s.repaired} final ${f(s.final.balanced)}`);
}
console.log(dir);
