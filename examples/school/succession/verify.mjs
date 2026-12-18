// Re-open through School stores, rebuild each gradebook and replay every handoff.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { SchoolClassStore } from "../../../src/store/school-classes.ts";
import { SchoolEpisodeStore } from "../../../src/store/school-episodes.ts";
import { schoolGradebook } from "../../../src/core/school-gradebook.ts";
import { schoolLearnerView, schoolTeacherView } from "../../../src/core/school-episode.ts";
import { founders, start, measure, exam, origin } from "./witness.mjs";
import { pupil, teach, trials } from "./residents.mjs";

const root = process.argv[2];
if (!root) throw Error("Supply an existing run directory");
const read = (...names) => JSON.parse(readFileSync(path.join(root, ...names), "utf8"));
const classes = new SchoolClassStore(path.join(root, "classes"));
const store = new SchoolEpisodeStore(path.join(root, "episodes"));
const summary = read("summary.json");
const handoffs = read("handoffs.json");
const modes = ["search", "random", "none", "sample", "relay", "revise"];
assert.deepEqual(Object.keys(summary.groups), modes);
assert.equal(summary.trials, trials);
assert.equal(summary.generations, 12);
assert.equal(summary.origin, origin);
assert.deepEqual(summary.initial, founders.map(f => measure(f, pupil(start(f)))));
assert.equal(classes.list().length, 16 * modes.length);
let k = 0;
for (let seed = 0; seed < 16; seed++) {
    for (const mode of modes) {
        const id = "abc-" + mode + "-" + seed;
        const records = [];
        const prior = [];
        for (let depth = 1; depth <= 12; depth++) {
            for (const seat of [0, 1]) {
                const f = founders[2 * seed + seat];
                assert.deepEqual([f.seed, f.seat], [seed, seat]);
                const op = id + "-" + seat + "-" + depth;
                const record = store.read(op);
                assert.equal(record.status, "COMPLETED");
                assert.equal(record.evidence, "SCRIPTED_FIXTURE");
                const { manifest, calls } = record;
                assert.equal(manifest.teacher.id, id + "-seat-" + seat + "-generation-" + (depth - 1));
                assert.equal(manifest.learner.id, id + "-seat-" + seat + "-generation-" + depth);
                assert.equal(manifest.class.classId, id);
                assert.deepEqual(manifest.evaluation, exam(f, depth));
                const teacher = pupil(prior[seat] ?? start(f));
                const allow = ["relay", "revise"].includes(mode);
                const budgetSeed = (seed * 2 + seat + 1) * 1000 + depth;
                const plan = teach(teacher, mode, budgetSeed, allow ? prior[seat] : null);
                const trace = read("episodes", op, "practice.json");
                assert.deepEqual(plan.search, trace.search);
                const lesson = plan.lesson;
                assert.equal(lesson.length, mode === "none" ? 0 : 8);
                assert.equal(calls.length, 33);
                const baseline = calls.slice(0, 16).map(c => c.grade);
                const retry = calls.slice(17).map(c => c.grade);
                assert.equal(calls[16].phase, "lesson");
                assert.equal(calls[16].text, JSON.stringify(lesson));
                assert.deepEqual(calls[16].reply.content, [{ type: "text", text: calls[16].text }]);
                assert.deepEqual(calls[16].view, { ...schoolTeacherView(manifest, baseline), class: record.classContext.view });
                for (const [offset, phase] of [[0, "baseline"], [17, "retry"]]) {
                    const predict = pupil(offset ? lesson : []);
                    for (const [j, item] of manifest.evaluation.entries()) {
                        const c = calls[offset + j];
                        assert.equal(c.phase, phase);
                        assert.equal(c.caseId, item.id);
                        assert.equal(c.text, String(predict(...JSON.parse(item.question))));
                        const v = schoolLearnerView(manifest, item, offset ? JSON.stringify(lesson) : undefined);
                        assert.deepEqual(c.view, { ...v, class: record.classContext.view });
                    }
                }
                assert.deepEqual(trace.stats, { id: op, mode, depth, seat, seed, budgetSeed,
                    teacherId: manifest.teacher.id, learnerId: manifest.learner.id,
                    ...measure(f, pupil(lesson)), taught: lesson, rehearsals: plan.search.length,
                    baseline: baseline.filter(g => g.correct).length, retry: retry.filter(g => g.correct).length });
                assert.deepEqual(trace.stats, handoffs[k++]);
                prior[seat] = lesson;
                records.push(record);
            }
        }
        assert.deepEqual(schoolGradebook(classes.get(id, "1"), records), read("classes", id, "1", "gradebook.json"));
    }
}
assert.equal(k, handoffs.length);
assert.equal(k, summary.episodes);
for (const mode of modes) {
    assert.equal(summary.groups[mode].length, 12);
    for (const [index, row] of summary.groups[mode].entries()) {
        const group = handoffs.filter(g => g.mode === mode && g.depth === index + 1);
        const total = field => group.reduce((s, g) => s + g[field], 0);
        assert.deepEqual(row, { depth: index + 1, total: 61440, comparisons: 30720, classTotal: 512,
            correct: total("good"), matches: total("same"), classCorrect: total("retry"),
            exact: group.filter(g => g.same === 960).length, four: group.filter(g => g.distinct === 4).length,
            corrected: total("corrected"), lost: total("lost") });
    }
}
console.log("Replayed", k, "handoffs and", classes.list().length, "School gradebooks.");
