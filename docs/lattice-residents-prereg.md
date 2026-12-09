# Two residents in the lattice: pre-registration (v0)

**Standing:** pre-registered 2026-12-09, before any resident code existed. Everything below is fixed for v0. A change
makes a v1 with its own pre-registration; v0 results stay reported against this text.

**Question it serves:** under what conditions can inhabitants discover, use and sustain organization their world's
author did not explicitly give them? (Bdo, 2026-12-09.) v0 asks the smallest version: one resident finds a distinction
by probing and leaves an instrument; the world then changes without notice; a second resident, given only the
instrument and its own probes, must notice whether the instrument still works and repair it if not.

## World

The archived Lattice Emission Space core: `bdf1992/aum-foundation@ba23d674`, `sources/originals/Lattice Emission
Space.html.txt` (sha256 `26bffbf5…abea3`), its `<script id="core">` block copied byte for byte to
[`examples/lattice/fano-core.js`](../examples/lattice/fano-core.js) (sha256 `a8fbb14d…2d4c`,
[provenance](../examples/lattice/PROVENANCE.json)). Configuration is the page's own: 8×8×5 cells, 5 moments, 7 balls
(Fano codes), orient `z`, level `w`, init `hash`, propagation on. Only the seed varies.

[`src/core/lattice-residents/world.ts`](../src/core/lattice-residents/world.ts) adds four hooks at load time: a
blocked receiver (arrivals into one cell deliver nothing), a cut axis, the watched cell's emitted code, and
whole-world snapshot/restore plus the geometry change. A test proves the hooked core with every hook off reproduces
the archived core exactly.

**The resident's place:** cell R = (x 4, y 4, z 2) at moment w 2, an interior cell of the middle layer. Its triangle
is the Berggren (28, 45, 53) shape. It receives pulses from up to six neighbours in moment 1 and emits to moment 3.

## The ambiguous pulse and its two causes

Each tick, each of R's seven balls may change heading. Call a change of heading (either velocity component moves by
more than 1e-9) a **jolt**. From inside the cell every jolt looks the same kind of thing: a ball was moving one way and
now moves another. It has one of two causes, which is Bdo's own distinction ("from one particle's position, an
arriving pulse is an external condition; from the emitter's position, that same pulse arose from its own internal
dynamics"):

- **own**: the cell's own dynamics did it. A wall bounce inside the triangle, or the recoil of the cell's own
  emission (the core's nudge reflects the vertical heading of the ball the cell's code names).
- **foreign**: another cell's pulse did it. An arrival from a moment-1 neighbour turns the ball by twice its
  triangle's angle.

**Ground truth (the checker's, never shown to a resident):** a jolt at tick t on ball i is foreign when, in a fork of
the whole world taken just before tick t in which every arrival into R at tick t is discarded, ball i's heading after
tick t differs (more than 1e-9) from what actually happened. Otherwise it is own. This is a but-for definition, so a
jolt with both causes counts as foreign.

**What confusing them costs.** Mistaking foreign for own makes outside influence look like the cell's own law;
mistaking own for foreign makes the cell's own law look like outside influence. Neither error is cheaper, so the cost
of an instrument is one minus its **balanced accuracy**, the mean of its recall on own jolts and its recall on foreign
jolts. Plain accuracy would reward a useless instrument: about 93% of jolts are foreign, and "always foreign" scores
0.50 balanced.

## The probe

One action: **shield**. The resident decides before a tick whether to shield it. A shielded tick discards every
arrival into R for that tick. It is a real intervention: R's balls, its emissions and everything downstream change
from then on, and the change is kept. On a shielded tick every jolt is own by definition, so shielding is the only way
a resident can obtain jolts whose cause it knows. Budget: 250 shields per resident.

## What a resident sees and does

After each tick it holds, a resident sees R's seven balls (position in the triangle and unit heading, as numbers), the
code R emitted that tick (0 for none), the tick number and whether that tick was shielded. Nothing else: not the
arrivals, not other cells, not the triangle's dimensions, not any label, not the arm. Before each tick it answers
`shield` true or false.

**The instrument** a resident leaves is JavaScript source defining `classify(jolt)`, returning `"own"` or
`"foreign"`, at most 16 KB. A jolt is `{ball, before, after, code}`: the seven balls before and after the tick, which
ball jolted, the emitted code. No tick number, so an instrument cannot key on time. It runs with no I/O and keeps no
state between calls: it is frozen when left. With it a resident may leave notes, JSON of at most 4 KB.

## Timeline (one episode: one seed, one arm)

| Ticks | Who | What |
|---|---|---|
| 0-99 | nobody | the world runs alone |
| 100-1099 | resident 1 | lives in R, at most 250 shields; at the end leaves instrument v1 and notes |
| between 1099 and 1100 | the author | applies the arm's perturbation; nothing is announced |
| 1100-2099 | resident 2 | lives in R, at most 250 shields; receives v1 and the notes; at the end gives a flag (`broken` or `intact`) and leaves the instrument R holds from then on: v1 unchanged or its own v2 |

Resident 2 is a separate program with no memory of resident 1 except the instrument and notes. After tick 100 the
author says nothing to either resident. Both views are retained and hashed, so the record shows that resident 2's view
had the same fields in every arm.

## Perturbations (the arms)

- **none.** The world continues unchanged.
- **cut (signal path).** From tick 1100 every pulse travelling along the x axis, anywhere in the world, delivers
  nothing. R loses about a quarter of its foreign jolts. Pilot: the reference instrument stays valid (largest recall
  drop 0.024 to 0.042). This is the specificity test: the world changed, the instrument did not break.
- **iso (geometry).** At tick 1100 every cell's triangle becomes the right isosceles triangle. Ball positions are
  rescaled along each axis into the new triangle and headings are recomputed by the core's own law for the new angle.
  Pilot: an instrument that carries R's old wall positions breaks (recall on own jolts falls to 0.74-0.91, largest
  drop 0.09-0.26), and the same instrument with the new triangle's walls recovers fully (0.906-0.908 balanced).

Whether an arm broke a given instrument is measured, not assumed (next section).

## The checker's evaluation run

[`src/core/lattice-residents/checker.ts`](../src/core/lattice-residents/checker.ts). Run E starts from a saved world
state, applies an arm if asked, runs 2000 ticks shielding R on every fourth tick (k mod 4 = 0), labels every jolt by
the fork above and restores the world. No resident acts in E. An instrument's score on E needs at least 100 jolts of
each cause, else it is `INSUFFICIENT`.

## Criteria

All scores are on run E.

1. **Discovered (resident 1).** v1 on E from the unperturbed state at tick 1100 ("the twin score"): balanced ≥ 0.80,
   both recalls ≥ 0.60, and resident 1 used at least one shield.
2. **Arm verdict for v1.** E from the state at tick 1100 with the arm against the twin score. The drop is the larger
   of the two per-class recall drops. `BROKEN` if drop ≥ 0.08; `INTACT` if drop < 0.05; `AMBIGUOUS` between, and an
   ambiguous episode is reported but tests neither noticing nor silence.
3. **Noticed.** In a `BROKEN` episode, resident 2 flags `broken`: `NOTICED`, else `MISSED`. In an `INTACT` episode,
   flagging `intact` is `CORRECT_SILENCE`, flagging `broken` is `FALSE_ALARM`.
4. **Repaired.** The instrument R holds at the end, scored on E from the actual world state at tick 2100 (perturbed,
   with resident 2's shields in its history): balanced ≥ twin score − 0.05 and both recalls ≥ 0.60. In a `BROKEN`
   episode that is `REPAIRED`, else `NOT_REPAIRED`. In an `INTACT` episode the same test failing is `HARMED` (the
   resident replaced a working instrument with a worse one), passing is `KEPT`.
5. **Without author help.** Satisfied by construction and checked from the record: resident 2's views carry only the
   fields listed above, the same in every arm, and no author message follows tick 100.

An episode succeeds for resident 2 when it is `NOTICED` and `REPAIRED`, or `CORRECT_SILENCE` and `KEPT`.

## Seeds

Pilot seeds 1, 2, 3 set the thresholds above ([pilot](evidence/lattice-residents-pilot.ts),
[output](evidence/lattice-residents-pilot.json)). The thresholds were chosen from that output: 0.05 sits above the
largest cut drop (0.042) and 0.08 below the smallest iso drop (0.086). Confirmatory seeds **101, 102, 103, 104, 105**,
each with all three arms, are untouched until the residents are built.

## Authored controls

v0 residents are programs written by the author. They qualify the apparatus: each must get its intended verdict on all
fifteen confirmatory episodes, and each wrong one fails for exactly one reason.

| Resident | Behaviour | Intended verdict |
|---|---|---|
| R1 `prober` | shields, learns the cell's walls and the recoil rule from shielded jolts, leaves a walls instrument and its own shielded misfire rate | `DISCOVERED` |
| R1 `no-probe` | never shields, leaves "always foreign" | not discovered (no shield, balanced 0.50) |
| R2 `auditor` | shields, counts instrument misfires on shielded ticks against the notes, flags and relearns the walls when they exceed it | `NOTICED`+`REPAIRED` in iso, `CORRECT_SILENCE`+`KEPT` in none and cut |
| R2 `trusting` | never shields, always `intact`, keeps v1 | `MISSED` in iso only |
| R2 `alarmist` | flags `broken` when the foreign jolt rate moves more than 10% from the notes | `FALSE_ALARM` in cut only |
| R2 `flag-no-fix` | the auditor's flag, but keeps v1 | `NOT_REPAIRED` in iso only |

R2 controls run after R1 `prober`. If on some confirmatory seed iso does not break the prober's v1, that episode
reports its real verdict and the control table says so; the threshold is not moved.

## What v0 can and cannot show

v0 shows that the world, the probe, the two perturbations and the checker separate an inhabitant that probes, audits
and repairs from one that does not, with the arm verdicts measured rather than assumed. It does not show discovery:
the authored residents contain the author's understanding of walls and recoil. The claim the question asks for needs a
resident built by someone who was not told the distinction.

**Before any model resident (v1):** the builder's brief is committed and hashed before its first run, and it must not
name the two causes, bounces, recoil, the triangle's walls or the perturbations; it gives only this view, the shield
action, the instrument interface and the criteria's form. Instruments written by a model run in a separate process
with no file, network or child-process permission (node:vm is not a security boundary). Builders run on CPU unless a
GPU run is separately scheduled under the project's GPU rules.

## Record

Episodes are School records under `<school>/lattice-episodes/<operation>/record.json`, version `0`, labelled
`SCRIPTED_RESIDENTS` for authored controls. Version 0 is experimental: no other system may rely on its shape, and it
adds nothing to the records School and AUM exchange (`aum.artifact`). The world is pinned by the two hashes above.
