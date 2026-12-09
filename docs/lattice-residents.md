# Two residents in the lattice: v0 results

What was fixed in advance is in the [pre-registration](lattice-residents-prereg.md) (commit `58e1d98`, made before
any resident code). This page reports the confirmatory run against it.

## Run

```sh
npm run school:lattice -- run --school /tmp/school-lattice --operation confirmatory-v0
```

CPU only, no model calls, about 14 minutes for seeds 101-105. It writes
`<school>/lattice-episodes/<operation>/record.json` and refuses to overwrite one. The confirmatory record is
[`evidence/lattice-residents-confirmatory-v0.json`](evidence/lattice-residents-confirmatory-v0.json), its table
[`…-v0.txt`](evidence/lattice-residents-confirmatory-v0.txt). The record carries its own provenance (pre-registration
commit, core sha256, the view fields and how views are hashed, the timeline, the code revision) and every instrument
and note, so criterion 5 can be checked from it. Tests: `node --test tests/lattice-world.test.ts` (the hooked world
against the archived core, snapshot replay, shielded jolts all own, the iso change, the instrument sandbox, scoring,
verdict thresholds, the outcome table, the shield budget, wall finding).

## Result: the apparatus separates the authored residents, with one episode set untested

| | 101 | 102 | 103 | 104 | 105 |
|---|---|---|---|---|---|
| R1 `prober` balanced (twin) | 0.897 | 0.902 | 0.900 | 0.897 | 0.884 |
| R1 `no-probe` | 0.500 | 0.500 | 0.500 | 0.500 | 0.500 |
| v1 drop under cut | 0.035 INTACT | 0.059 AMBIGUOUS | 0.037 INTACT | 0.027 INTACT | 0.003 INTACT |
| v1 drop under iso | 0.154 BROKEN | 0.201 BROKEN | 0.164 BROKEN | 0.200 BROKEN | 0.160 BROKEN |
| `auditor` in iso, final balanced | 0.906 | 0.907 | 0.907 | 0.904 | 0.899 |
| `trusting` in iso, final balanced | 0.811 | 0.785 | 0.777 | 0.811 | 0.754 |

- `prober` is `DISCOVERED` on all five seeds; `no-probe` on none.
- `auditor`: `NOTICED`+`REPAIRED` in all five iso episodes, `CORRECT_SILENCE`+`KEPT` in all five none and four
  testable cut episodes.
- `trusting`: `MISSED`+`NOT_REPAIRED` in iso only. `flag-no-fix`: `NOT_REPAIRED` in iso only. `alarmist`:
  `FALSE_ALARM` in cut only (with `KEPT`, since its replacement instrument is as good).
- Seed 102 cut is `AMBIGUOUS` (drop 0.059, between 0.05 and 0.08), so its four resident-2 episodes test neither
  noticing nor silence. The threshold was not moved. 56 of 60 resident-2 episodes were testable.

Every control met its intended verdict in all 56 testable episodes and both resident-1 controls on all five seeds.
The pre-registered bar ("its intended verdict on all fifteen confirmatory episodes") is **not met as written**: seed
102 cut gives no verdict. The pre-registration foresaw an iso arm that fails to break, not an ambiguous cut, so this
is reported as a shortfall, not reinterpreted.

## Disclosed after the pre-registration

- The pilot thresholds were set with a reference instrument that was handed the triangle. The `prober` learns the
  walls itself, from the bounce points of shielded jolts (exact to 1e-6), and shields on every fourth tick, so the
  world it hands over differs from the pilot's. Its cut drops (0.003-0.059) run closer to the 0.05 line than the
  pilot reference's (0.024-0.042), and the smallest pilot iso drop (0.086) was close to the 0.08 line. The margins are
  thin on both sides.
- The pre-registration describes `alarmist` only by its extra flag rule. It is implemented as the `auditor` plus
  that rule, so that it differs from the right resident in that one behaviour.
- Controls were tuned on pilot seeds 1 and 3 before the confirmatory run (those tuning runs are not kept).
- After an independent review the instrument sandbox was hardened (a fresh context per call, a 50 ms limit, no host
  constructors) and the record made self-describing; the confirmatory seeds were run again and every score and verdict
  came out identical to the first run. That rerun was made from an unpushed local commit; the record's
  `codeRevision` was corrected by hand to `64e4234`, whose `src/`, `scripts/` and `examples/` are byte-identical to it
  (the record says so in `codeRevisionNote`). The runner now refuses to run with uncommitted changes under those
  folders.
- The `auditor` checks only shielded ticks, which the cut cannot touch, so its silence under cut follows from its
  design. The `alarmist` is the control that actually tests specificity.

## What this does and does not establish

It establishes the experiment: the world (the archived core, pinned, with hooks proven inert), a probe that is a real
intervention, a geometry change that breaks a frozen instrument and a signal-path change that does not, and a
checker that labels causes by forking the world and grades instruments only on its own runs. A resident that probes,
audits and relearns passes; each resident missing one of those fails where it should.

It does not establish discovery by an inhabitant. These residents were written by someone who knew about walls and
recoil. The next step is the pre-registered v1 condition: a builder not told the distinction writes the residents,
with its brief committed first and its instruments run in a process sandbox.
