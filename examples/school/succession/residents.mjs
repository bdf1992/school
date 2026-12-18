// A resident has only its own response surface. It has no access to the
// founder file, the calibration rules, the assessment set, or other pupils.
export const practice = Array.from({ length: 64 }, (_, i) => [i >> 4, 8 + 16 * (i % 16)]);
export const trials = 96;

function random(seed) {
    let x = seed >>> 0;
    return (n) => {
        x = (x + 0x6d2b79f5) >>> 0;
        let t = Math.imul(x ^ (x >>> 15), 1 | x);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n);
    };
}

// Fixed learner bias, as in the pair pilot. Unrepresented symbols default to off.
export function pupil(lesson) {
    const rows = Array.from({ length: 4 }, () => []);
    for (const [code, signal, response] of lesson) rows[code].push([signal, response]);
    return (code, signal) => {
        let nearest = Infinity, at = Infinity, answer = 0;
        for (const [x, y] of rows[code]) {
            const d = Math.abs(x - signal);
            if (d < nearest || (d === nearest && x < at)) {
                nearest = d;
                at = x;
                answer = y;
            }
        }
        return answer;
    };
}

// The teacher tries lessons on disposable pupils. Its only reward is
// agreement with its own forecasts on the practice grid. No oracle corrections.
export function teach(resident, mode, seed, priorLesson) {
    if (mode === "none") return { lesson: [], search: [] };
    if (mode === "relay" && priorLesson) return { lesson: priorLesson.map(row => [...row]), search: [] };
    const draw = random(seed);
    const pool = practice.map(([m, x]) => [m, x, resident(m, x)]);
    const search = [];
    let champion, top = -1;
    for (let trial = 0; trial < (mode === "random" ? 1 : trials); trial++) {
        const selected = new Set();
        if (!trial && mode === "revise" && priorLesson) {
            for (const [m, x] of priorLesson) selected.add(m * 16 + (x - 8) / 16);
        }
        if (trial && mode !== "sample") {
            const replace = draw(8);
            champion.forEach((n, i) => { if (i !== replace) selected.add(n); });
        }
        while (selected.size < 8) selected.add(draw(pool.length));
        const candidate = [...selected].sort((a, b) => a - b);
        const predict = pupil(candidate.map(i => pool[i]));
        let correct = 0;
        for (const [m, x, y] of pool) correct += Number(predict(m, x) === y);
        const retained = correct >= top;
        search.push({ candidate, correct, retained });
        if (retained) {
            champion = candidate;
            top = correct;
        }
    }
    return { lesson: champion.map(i => pool[i]), search };
}
