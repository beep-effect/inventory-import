---
type: Decision
title: "ci-speed step 13: how the review model's proofs get back under 7.5 minutes"
date: 2026-11-29
state: answered
---

Answered 2026-11-29: I chose the first option, the history's length carried as a whole number; the agent recommended the same. [ci-speed](../../../goals/ci-speed/SPEC.md) asks for the proofs in at most 7.5 minutes with
nothing replayed. They take 526 to 780 s on main since #226, against 301 to 347 s before it. Why is in
[ci-speed's PLAN](../../../goals/ci-speed/PLAN.md), "Step 13": almost all of `Deciding`'s proof (577 of 589 s) is
Z3 failing to answer one question, whether a path can be taken when a row's history (`below`) is longer than
`MOST_BELOW`, a million characters. The answer is taken as "possible" either way. #226 doubled the paths that ask
it, from six to twelve.

The agent recommends the first option.

1. **The model carries the history's length as a whole number** (recommended). The row's state gets a `belowSize`
   beside `below`, set wherever `below` is, the way `Level` already carries `bySize`, `stepSize`, `labelSize` and
   `flagsSize` beside its texts. The two branches (`Row/events/RowDecided.event.ts`, and the rule
   `AndWhatWasBelowStaysBelow` in `Review/Deciding.transition.ts`) then test the number, and Z3 answers a question
   about a number in milliseconds. No rule is dropped and none is weakened. The state and `StepUndone` gain a
   field, and the proofs' path counts and stories move with it. To be measured before it stays: the twelve
   questions should go from about 50 s each to milliseconds.
2. **The pinned prover asks a path's question with a smaller work limit.** An answer of "unknown" already means
   "possible", so a path question that runs out sooner keeps the same paths, unless an "impossible" answer needed
   more work than the new limit, which would then add paths. A change to `@alchemy.run/domain`, made upstream and
   pinned again here (`vendor/alchemy`), and to every other model's proofs too.
3. **Keep the proofs as they are and move the limit.** "Proofs in at most 7.5 minutes" becomes about 13 minutes,
   and ci-speed's median-run box (420 s) cannot be met while the proofs set the run's length.
