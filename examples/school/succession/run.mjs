/** Offline School fixture. Usage from repository root:
 * node --experimental-transform-types examples/school/succession/run.mjs NEW_DIRECTORY
 */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { admitSchoolClassEpisode } from "../../../src/core/school-class.ts";
import { parseSchoolEpisode, schoolLearnerView, schoolTeacherView, gradeSchoolReply,
    compareSchoolGrades } from "../../../src/core/school-episode.ts";
import { schoolGradebook } from "../../../src/core/school-gradebook.ts";
import { SchoolClassStore } from "../../../src/store/school-classes.ts";
import { SchoolEpisodeStore, schoolManifestSha256 } from "../../../src/store/school-episodes.ts";
import { founders, origin, start, exam, measure } from "./witness.mjs";
import { trials, pupil, teach, practice } from "./residents.mjs";

const modes = ["search", "random", "none", "sample", "relay", "revise"];
const generations = 12;
const world = { id: "abc-receiver", revision: "1", subject: "Forecast the next lamp",
    instructions: "For [symbol,signal] return 0 or 1. A lesson contains [symbol,signal,prediction] examples." };
const now = () => new Date().toISOString();
const write = (file, data) => writeFileSync(file, JSON.stringify(data) + "\n", { flag: "wx" });
const participant = id => ({ id, model: { provider: "custom", id: "abc-table-fixture-v1" } });
const person = (id, seat, age) => id + "-seat-" + seat + "-generation-" + age;

function classroom(id) {
    const roster = [0, 1].flatMap(seat => Array.from({ length: generations + 1 }, (_, age) => ({
        participantId: person(id, seat, age), roles: age === 0 ? ["teacher"] :
            age === generations ? ["learner"] : ["learner", "teacher"],
    })));
    return { version: 1, id, revision: "1", title: "ABC succession " + id, roster,
        curriculum: { id: "receiver", revision: "1", title: "Receiver succession", units: [{
            id: "handoff", title: "Teach a new resident", prerequisites: [],
            objectives: ["Predict without the previous resident.", "Demonstrate the behavior to a successor."],
            world: { id: world.id, revision: world.revision },
        }] }, schedule: { mode: "self-paced" }, assessment: { evaluator: "trimmed-exact-v1", scale: "case-count" },
        peerPolicy: { work: "private" } };
}

function episode(store, registered, teacher, founder, mode, depth, inherited) {
    const { definition, sha256 } = registered;
    const seat = founder.seat;
    const id = definition.id + "-" + seat + "-" + depth;
    const reference = { classId: definition.id, revision: "1", unitId: "handoff" };
    const teacherId = person(definition.id, seat, depth - 1), learnerId = person(definition.id, seat, depth);
    const admitted = admitSchoolClassEpisode(definition, reference, { learnerId, teacherId, world, now: now() });
    const seed = (founder.seed * 2 + seat + 1) * 1000 + depth;
    // Practice answers come from this teacher's private policy, including errors.
    // The manifest includes eight available examples even in the silent control.
    const plan = teach(teacher, mode, seed, inherited);
    const available = plan.lesson.length ? plan.lesson : practice.slice(0, 8).map(([m, x]) => [m, x, teacher(m, x)]);
    const teaching = available.map(([m, x, y], i) => ({ id: "demo-" + i, question: JSON.stringify([m, x]),
        expected: String(y), observations: [] }));
    const manifest = parseSchoolEpisode({ version: 2, operationId: id, class: reference, world,
        learner: participant(learnerId), teacher: participant(teacherId), teaching, evaluation: exam(founder, depth) });
    const record = { version: 2, operationId: id, manifest, manifestSha256: schoolManifestSha256(manifest),
        classContext: { ...admitted, definitionSha256: sha256 }, calls: [], events: [],
        evidence: "SCRIPTED_FIXTURE", status: "RUNNING", createdAt: admitted.admittedAt, updatedAt: admitted.admittedAt };
    assert(!store.claim(record).replayed);
    function checkpoint(kind) {
        record.updatedAt = now();
        record.events.push({ kind, sequence: record.events.length, at: record.updatedAt });
        store.write(record);
    }
    function retain(role, phase, view, text, caseId) {
        const actor = manifest[role];
        const call = { id: id + "-" + record.calls.length, phase, role, participant: actor, caseId,
            systemPrompt: "Local deterministic ABC table fixture", view: { ...view, class: admitted.view },
            state: "REPLY_RETAINED", completion: "REPLY_RETAINED", text,
            reply: { role: "assistant", content: [{ type: "text", text }], stopReason: "stop",
                provider: actor.model.provider, model: actor.model.id, api: "fixture", timestamp: Date.now() } };
        record.calls.push(call);
        return call;
    }
    function assess(phase, lesson) {
        const predict = pupil(lesson ? JSON.parse(lesson) : []);
        const calls = manifest.evaluation.map(item => {
            const view = schoolLearnerView(manifest, item, lesson);
            const text = String(predict(...JSON.parse(view.problem.question)));
            return retain("learner", phase, view, text, item.id);
        });
        checkpoint(phase + "-replies-before-grades");
        return calls.map((call, i) => {
            call.grade = gradeSchoolReply(manifest.evaluation[i], call.text);
            return call.grade;
        });
    }
    const baseline = assess("baseline");
    const view = schoolTeacherView(manifest, baseline);
    const message = mode === "none" ? [] : view.teachingExamples.map(item => [...JSON.parse(item.question), +item.expected]);
    assert.deepEqual(message, plan.lesson);
    const lesson = retain("teacher", "lesson", view, JSON.stringify(message)).text;
    checkpoint("lesson-retained");
    const retry = assess("retry", lesson);
    record.comparison = compareSchoolGrades(baseline, retry);
    record.status = "COMPLETED";
    checkpoint("graded");
    const stored = store.read(id);
    const received = JSON.parse(stored.calls.find(c => c.phase === "lesson").text);
    const successor = pupil(received);
    const stats = { id, mode, depth, seat, seed: founder.seed, budgetSeed: seed, teacherId, learnerId,
        ...measure(founder, successor), taught: received, rehearsals: plan.search.length,
        baseline: baseline.filter(x => x.correct).length, retry: retry.filter(x => x.correct).length };
    write(path.join(store.root, id, "practice.json"), { stats, search: plan.search });
    return { stats, successor, received, stored };
}

function calculate(rows) {
    const grouped = {};
    for (const mode of modes) {
        grouped[mode] = [];
        for (let depth = 1; depth <= generations; depth++) {
            const group = rows.filter(r => r.mode === mode && r.depth === depth);
            assert.equal(group.length, founders.length);
            const sum = key => group.reduce((n, r) => n + r[key], 0);
            grouped[mode].push({ depth, correct: sum("good"), total: sum("count"), matches: sum("same"),
                comparisons: sum("decisions"), four: group.filter(r => r.distinct === 4).length,
                exact: group.filter(r => r.same === 960).length, corrected: sum("corrected"), lost: sum("lost"),
                classCorrect: sum("retry"), classTotal: 16 * group.length });
        }
    }
    return grouped;
}

const out = process.argv[2];
if (!out || process.argv.length !== 3) throw Error("Supply a new output directory");
mkdirSync(out);
const classes = new SchoolClassStore(path.join(out, "classes"));
const store = new SchoolEpisodeStore(path.join(out, "episodes"));
const rows = [];
const baseline = founders.map(f => measure(f, pupil(start(f))));
for (let pair = 0; pair < founders.length / 2; pair++) {
    const originals = founders.slice(2 * pair, 2 * pair + 2);
    for (const mode of modes) {
        const id = "abc-" + mode + "-" + pair;
        const registered = classes.create(classroom(id));
        const active = originals.map(f => pupil(start(f)));
        const archive = [null, null];
        const records = [];
        for (let d = 1; d <= generations; d++) {
            for (const f of originals) {
                const { stats, successor, received, stored } =
                    episode(store, registered, active[f.seat], f, mode, d, archive[f.seat]);
                active[f.seat] = successor;
                // Only relay and revision can recall their own incoming lesson.
                if (mode === "relay" || mode === "revise") archive[f.seat] = received;
                rows.push(stats);
                records.push(stored);
            }
        }
        const book = schoolGradebook(classes.get(id, "1"), records);
        assert.equal(book.learners.flatMap(l => l.episodes).length, 2 * generations);
        write(path.join(out, "classes", id, "1", "gradebook.json"), book);
    }
}
const summary = { origin, trials, generations, pairs: founders.length / 2, episodes: rows.length,
    initial: baseline, groups: calculate(rows) };
write(path.join(out, "handoffs.json"), rows);
write(path.join(out, "summary.json"), summary);
for (const [mode, curve] of Object.entries(summary.groups)) console.log(mode,
    curve.map(r => (100 * r.correct / r.total).toFixed(2)).join(" "));
