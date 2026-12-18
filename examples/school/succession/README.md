# ABC succession in School

How much of a learned communication code survives when the two residents who developed it leave?

**Result.** Give a teacher access to the lesson that taught it. Teachers who revised that lesson finished at 91.26% accuracy after twelve generations. Teachers who reconstructed a lesson from their own predictions finished at 81.01%. Repeating the first lesson cost less and scored 91.09%. Revision beat reconstruction in all 32 paired lines. Against exact replay it won 14, lost 11 and tied 7. This pilot gives little reason to spend on continual revision in a stationary world.

![Forecast accuracy by generation](survival.svg)

## Role contracts

| Role | Goal | Measurement |
| --- | --- | --- |
| Learner | Make accurate forecasts alone, then become able to teach a fresh successor. | Score on unused numeric signals after the previous resident leaves. Measure the next pupil separately. |
| Teacher | Find eight demonstrations that convey the useful distinctions it has learned. | During rehearsal, maximize a fresh pupil’s agreement with the teacher. At evaluation, check the pupil and subsequent descendants against the world. |
| Coordinator | Keep both lines running through turnover within budget. | Enforce enrolment, views, order, removal, message size and rehearsal counts. Retain failures and complete all comparisons. |
| Evaluator | Distinguish correct behavior from faithful imitation. | Compare frozen replies with the world and with the founder separately. Keep the assessment out of lesson search. |

School enrols the learner and teacher. The coordinator is deterministic scheduling code. The independent world calculation belongs to the evaluator. Neither is a third model. A teacher receives no descendant grades during optimization.

## Protocol

This is a local, class-bound scripted fixture using School's class admission, stored v2 episodes, projections, exact grader, comparisons and gradebooks. It uses a separate offline driver. No provider calls, training, weight adoption, changes to server paths or app-wide registrations are involved. View boundaries are by function interface within one process. This is a diagnostic extension of the [builder curriculum](../../../docs/builder-curriculum.md), outside the sealed qualification path.

The input is a compact extraction of all 16 two-bit pairs from ABC-Pair. The original run's SHA-256 is in [founders.json](founders.json). For each seat and symbol, read the corresponding agent's decoder on the 16 grid points. Read the opposite agent's encoder in original train-history order to get the eight incoming messages. Each founder's skill is decoding that partner's particular convention. The receiver must forecast the partner’s next lamp from a two-bit symbol and a new numeric signal.

Each experimental arm starts with both original receivers. The first teaches a new resident for its own seat and retires. The other does the same. By the second handoff both are gone. Each generation replaces both seats once, twelve times per seat, for 24 handoffs per pair per arm. The two seats are separate lines of decoder inheritance. The evaluator retains frozen peer traffic to ask the same question over time. Descendants never query a founder. We did not test whether two descendants could jointly invent new messages or keep a live bidirectional conversation going.

Each learner starts empty, defaults to off, and uses the nearest demonstrated signal for that symbol, preferring the lower signal on a tie. The next teacher is this learner. The teacher has 64 practice inputs, four codes by 16 signals. It can simulate a blank learner, score it on those 64 inputs against its own predictions and try another lesson. The labels can be wrong. Teachers discover *which examples to send* using a supplied search and learner model. We did not evolve the search algorithm or discover a general pedagogy.

| Teaching condition | G1 | G6 | G12 | G12 with four distinct behaviors |
| --- | ---: | ---: | ---: | ---: |
| Revise the inherited lesson | 91.09% | 91.12% | 91.26% | 31/32 |
| Repeat the first lesson | 91.09% | 91.09% | 91.09% | 31/32 |
| Rebuild using local search | 91.09% | 83.49% | 81.01% | 18/32 |
| Select best of 96 independent draws | 86.87% | 79.76% | 77.08% | 14/32 |
| Eight random demonstrations | 73.77% | 62.26% | 58.40% | 0/32 |
| No demonstrations | 50.00% | 50.00% | 50.00% | 0/32 |

Search evaluates 96 candidates per handoff, each with eight distinct demonstrations. It changes one example at a time and accepts ties. The independent-draw comparison has the same number of rehearsals. Random draws once. The silent control transmits an empty list. The teaching manifest still needs available examples, which are withheld from the silent learner. The replay control repeats its incoming lesson after the first generation, without further rehearsal. Revision starts each later search with that teacher's incoming examples, accepting a change only when rehearsal agreement holds or improves. Revision was added after observing the replay comparison and is exploratory. Only the previous lesson can be recalled in these two conditions. Resident tables, search logs, class records and hidden grades never pass to the successor.

At generation 12 all 32 revised lessons differed from their first versions. 316 of 352 later transmissions changed. Agreement with the founder on uniformly weighted symbol and signal pairs was 93.26%. No line reproduced every founder prediction. Against actual world behavior, those successors corrected 204 founder mistakes and lost 4,012 previously correct responses. Most loss occurred in the very first handoff. In a concrete example, seed 0, seat 0, symbol 2 was taught with (24,on) and (104,off) initially, then (8,on) and (104,off) in generation 12. Both distinguish low from high inputs, but the switch point moved.

### Reading the scores

The 16-case class check has eight extreme signals and eight memory-sensitive signals per episode. The learner responds before and after the lesson. The fixture saves ungraded replies for each phase before applying School's exact grader. The coordinator registers one class per seed and condition, retaining local records and a gradebook in each class revision directory. For revision in G12, the class check scored 487/512. It is a small sample.

The table and graph use the broader frozen assessment instead. For each decoder the evaluator scores eight histories × 240 numeric signals excluded from teaching, under unshaded conditions. The initial score was 59,876/61,440 (97.45%). G12 revision scored 56,068/61,440. The static inputs repeat across generations, arms and lines. These are paired descriptive comparisons within one law. They are not millions of independent trials. The 960-decision agreement measure uses all four symbols equally, whereas world accuracy weights the traffic of the paired sender. Distinct behaviors count unequal response curves. Repeated signals, public fixtures and deterministic simulation limit generalization. The earlier missing-input and shade shifts remain untested here.

## Reproduce

Run from the repository root with Node 24.24.0 and Python 3.10+ using a new local output directory. The fixture uses built-in modules and School source only. The full evidence occupies about 250 MB uncompressed.

```sh
node --experimental-transform-types examples/school/succession/run.mjs /tmp/abc-school-run
node --experimental-transform-types examples/school/succession/verify.mjs /tmp/abc-school-run
python3 examples/school/succession/audit.py /tmp/abc-school-run
cmp examples/school/succession/result.json /tmp/abc-school-run/summary.json
```

[Result counts](result.json) are deterministic. The verifier reopens School storage, reconstructs lessons, checks exposures against projections, replays the searches and regenerates each gradebook. The independent Python audit recalculates the 4,423,680 forecasts with a forward simulation and checks each handoff's aggregate counts. It uses the same extracted founder input. The retained run includes handoffs.json, summary.json, classes and episodes. Each operation has a record.json and practice.json. Use a fresh output directory after interruption.

**Next test.** Change the receiver law after the founders leave. Give the teacher a priced way to observe real consequences. Compare preservation, revision and rebuilding under the same observation budget. Include a blank resident with those same observations to distinguish inheritance from relearning. Keep the old world as a retention check.
