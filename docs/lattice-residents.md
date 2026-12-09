# Two residents in the lattice: v0 results

What was fixed in advance is in the [pre-registration](lattice-residents-prereg.md) (commit `58e1d98`, made before
any resident code). This page reports the confirmatory run against it.

## Run

```sh
npm run school:lattice -- run --school /tmp/school-lattice --operation confirmatory-v0
```

CPU only, no model calls, about 8 minutes for seeds 101-105. It writes
`<school>/lattice-episodes/<operation>/record.json` and refuses to overwrite one. The confirmatory record is
[`evidence/lattice-residents-confirmatory-v0.json`](evidence/lattice-residents-confirmatory-v0.json), its table
[`…-v0.txt`](evidence/lattice-residents-confirmatory-v0.txt). Tests: `node --test tests/lattice-world.test.ts`
(the hooked world against the archived core, snapshot replay, shielded jolts all own, the iso change, the instrument
sandbox, scoring, verdict thresholds, wall finding).

## Result: the apparatus separates the authored residents as pre-registered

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
- Seed 102 cut is `AMBIGUOUS` (drop 0.059, between 0.05 and 0.08), so that episode tests neither noticing nor
  silence for any resident. The threshold was not moved. 59 of 60 resident-2 episodes were testable.

Every control met its intended verdict in every testable episode.

## Disclosed after the pre-registration

- The pilot thresholds were set with a reference instrument that was handed the triangle. The `prober` learns the
  walls itself, from the bounce points of shielded jolts (exact to 1e-6), and shields on every fourth tick, so the
  world it hands over differs from the pilot's. Its cut drops (0.003-0.059) run closer to the 0.05 line than the
  pilot's (0.024-0.042); pilot seed 1 was also ambiguous under cut.
- The pre-registration describes `alarmist` only by its extra flag rule. It is implemented as the `auditor` plus
  that rule, so that it differs from the right resident in that one behaviour.
- Controls were tuned on pilot seeds 1 and 3 before the confirmatory run; the confirmatory seeds were run once.

## What this does and does not establish

It establishes the experiment: the world (the archived core, pinned, with hooks proven inert), a probe that is a real
intervention, a geometry change that breaks a frozen instrument and a signal-path change that does not, and a
checker that labels causes by forking the world and grades instruments only on its own runs. A resident that probes,
audits and relearns passes; each resident missing one of those fails where it should.

It does not establish discovery by an inhabitant. These residents were written by someone who knew about walls and
recoil. The next step is the pre-registered v1 condition: a builder not told the distinction writes the residents,
with its brief committed first and its instruments run in a process sandbox.
