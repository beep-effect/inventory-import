---
type: History
title: "GitHub refuses a rewrite and a deletion under the reference ruleset"
description: "The matched ruleset passed a forward update and refused both protected operations on a synthetic GitHub branch."
---

[Benjamin chose an isolated fixture](../decisions/2026-12-04-prove-reference-refusals-in-an-isolated-fixture.md).
The private fixture `beep-effect/reference-grade-ruleset-fixture-20261204` contained only synthetic commits.
Its [ruleset 28743126](https://api.github.com/repos/beep-effect/reference-grade-ruleset-fixture-20261204/rulesets/28743126)
was created from the corresponding fields of [live ruleset 28639534](https://github.com/beep-effect/inventory-import/rules/28639534).
GitHub's branch-rules endpoint showed exactly those two active rules on the fixture branch. Both rulesets
target `refs/heads/reference` with no exclusions or bypass actors and enforce `deletion` and `non_fast_forward`.

| Time UTC | Operation on the fixture | GitHub rule suite | Result |
| --- | --- | --- | --- |
| 11:47:52 | Advance `6fbdcf5340f912fc735846a2e18175a9858a4aa2` to its child `f45e262a7908be6e76b6c2b234add9a24f09c40c` | [5569091893](https://api.github.com/repos/beep-effect/reference-grade-ruleset-fixture-20261204/rulesets/rule-suites/5569091893) | Both rules passed. GitHub moved the fixture ref. |
| 11:48:02 | Force an update of the child back to its parent | [5569095082](https://api.github.com/repos/beep-effect/reference-grade-ruleset-fixture-20261204/rulesets/rule-suites/5569095082) | HTTP 422. `non_fast_forward` failed with “Cannot force-push to this branch”. Request `AA5E:1417F2:1A4D461:510CD6B:6B12A872`. |
| 11:48:03 | Delete the fixture's `reference` branch | [5569095434](https://api.github.com/repos/beep-effect/reference-grade-ruleset-fixture-20261204/rulesets/rule-suites/5569095434) | HTTP 422. `deletion` failed with “Cannot delete this branch”. Request `AAB8:2A29C0:1BBBF24:558A49D:6B12A873`. |

The same repository-admin actor, `kriegcloud`, made all three requests. After each denied request, the fixture ref
still resolved to `f45e262a7908be6e76b6c2b234add9a24f09c40c`. The live ref was read at
`ad277c494c5c856b5d3190db1543c783dedf6efe` and its ruleset still matched. Live move and skip evidence is in
[step 4](../PLAN.md#step-4-the-reference-point).

The fixture is archived. Its ref and rule-suite records were still readable after archiving by an account with
access to the private repository.
