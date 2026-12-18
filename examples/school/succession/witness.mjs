// Owner-only evaluation. No imports from the teaching or learner module.
// The two founders of each pair learned different dialects. Freeze the
// original peer's signals as a benchmark, with no live sender after retirement.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const data = JSON.parse(readFileSync(new URL("./founders.json", import.meta.url)));
export const founders = data.founders;
export const origin = data.sourceSha256;
assert.equal(founders.length, 32);
const grid = data.grid;
assert.deepEqual(grid, Array.from({ length: 16 }, (_, i) => 8 + 16 * i));

export function start(founder) {
    return founder.curves.flatMap((row, m) => grid.map((x, j) => [m, x, Number(row[j])]));
}

// The eight private histories, in the order used when extracting peer codes.
// Read backwards to the last decisive input. The fourth turn is missing.
function lamp(index, future) {
    for (const signal of [future, (index & 1) ? 209 : 51, (index & 2) ? 209 : 51, 51]) {
        const reading = index < 4 ? signal : 255 - signal;
        if (reading >= 192) return 1;
        if (reading <= 63) return 0;
    }
    throw new Error("undecided history");
}
function reference(founder, code, x) {
    const j = Math.max(0, Math.min(15, Math.floor((x - 1) / 16)));
    return Number(founder.curves[code][j]);
}

export function exam(founder, depth) {
    // Each handoff gets different questions. All 16 are unseen in teaching.
    const cases = [];
    for (let i = 0; i < 8; i++) {
        for (const split of ["target", "retention"]) {
            const band = split === "retention" ? 64 : (i % 2 ? 192 : 0);
            const offset = (i * 13 + depth * 7) % (split === "retention" ? 120 : 60);
            const x = band + offset + Math.floor((offset + 7) / 15);
            assert(!grid.includes(x));
            const m = founder.incoming[i];
            cases.push({ id: "case-" + cases.length, question: JSON.stringify([m, x]),
                observations: [], split, expected: String(lamp(i, x)) });
        }
    }
    return cases;
}

export function measure(founder, predict) {
    const responses = Array.from({ length: 4 }, () => []);
    let good = 0, same = 0, corrected = 0, lost = 0, count = 0;
    for (let x = 0; x < 256; x++) {
        if (grid.includes(x)) continue;
        for (let m = 0; m < 4; m++) {
            const answer = predict(m, x);
            responses[m].push(answer);
            same += Number(answer === reference(founder, m, x));
        }
        for (let i = 0; i < 8; i++) {
            const m = founder.incoming[i];
            const y = lamp(i, x);
            const before = reference(founder, m, x) === y;
            const after = responses[m].at(-1) === y;
            good += Number(after);
            corrected += Number(!before && after);
            lost += Number(before && !after);
            count++;
        }
    }
    assert.equal(count, 1920);
    return { good, same, corrected, lost, count, decisions: 960,
        distinct: new Set(responses.map(row => row.join(""))).size };
}
