---
type: Decisions
title: Repository acceptance decisions
description: Benjamin's choices about ownership and the evidence that closes the repository review.
---

# Decisions

> Frozen on 2026-11-29: this log takes no further entry. A new decision is its own file in the folder `decisions/` beside
> this file, named `<date>-<slug>.md`; `bun run beep decisions move` moves an entry a branch added here. The reason is in
> `explorations/merge-conflicts/decisions/2026-11-29-old-logs-frozen.md`.

## Open

No open decision blocks the goal.

## 2026-11-29 — Ownership of collaborative undo

**Question.** When should the live review gain the agreed collaborative undo behavior?

**Answer.** “Use the existing migration (Recommended). Move 3 delivers the behavior on its current schedule. The new goal owns the two-person browser proof and stays open until it passes.”

**Rationale.** Benjamin chose the recommendation. The migration already owns the live behavior. Bringing undo forward would reorder that work. Patching the current screen would create a second implementation to maintain.

**Reverse.** Revisit if the migration is dropped or Benjamin changes its priority.

## 2026-11-29 — Release acceptance on staging

**Question.** What hosted evidence earns 10/10 for release confidence?

**Answer.** “Staging browser proof (Recommended). On the exact deployed revision, import the messy sample in a dedicated staging organization, reconcile the stored counts, take it back, and verify the organization returns to its starting inventory.”

**Rationale.** Benjamin chose the recommendation. This exercises the deployed Worker, database and authenticated browser together. The alternatives would also have tied acceptance to a production release, with either readback or a second import.

**Reverse.** Revisit if the staging stack ceases to represent the supported release path.

## 2026-11-29 — Alchemy maintenance rehearsal

**Question.** What closes the deduction for maintaining the Alchemy pin?

**Answer.** “Rehearse maintenance (Recommended). Keep the current pin policy. In a disposable checkout, verify the frozen install, exercise a representative pin change and recovery, and record how to identify a patch that can be retired.”

**Rationale.** Benjamin chose the recommendation. Checking the current install alone misses the update path. Waiting for a stable upstream release puts completion outside this repository's control.

**Reverse.** Revisit if the upstream distribution or the repository's pin policy changes.

## 2026-11-29 — When the browser regression runs

**Question.** Where should the repeatable two-person browser regression run after Move 3 lands?

**Answer.** “On relevant pull requests (Recommended). Use two isolated local browser sessions and a fresh database when review, persistence, authentication, or their shared dependencies change. Keep hosted acceptance as a separate staging run.”

**Rationale.** Benjamin chose the recommendation. Relevant changes get browser coverage before merging. Running on every change adds cost for unrelated work, and running on demand leaves regressions undetected between acceptance runs.

**Reverse.** Revisit if the change selection misses a dependency or the CI cost makes another cadence preferable.

## 2026-11-29 — Graduation

**Question.** Does the brief match the goal Benjamin wants to graduate?

**Answer.** “Yes, graduate it (Recommended). Lock these four decisions and create the goal packet with named owners, dependencies and measurable acceptance criteria.”

**Rationale.** Benjamin accepted the brief after resolving ownership, hosted evidence, dependency upkeep and the CI cadence. The alternative was another revision before graduation.

**Reverse.** Reopen the brief with Benjamin if the agreed scope changes.

## 2026-11-29 — The dedicated staging organization

**Question.** Which staging organization does the hosted import of `items_messy.csv` and its take-back use, given that the run compares the organization's final inventory with its starting one, ID by ID? Staging had two test organizations, Example Works (test) and Sample Supply Co. (test).

**Answer.** “A new org for it (Recommended). You create an acceptance organization and one test admin through the account process.” Benjamin chose the recommendation.

**Rationale.** No other session imports into a new organization, so a concurrent import cannot disturb the before-and-after comparison, and no existing organization's data is touched. The two test organizations were ready at once, but previews, QA and other sessions import there, which would force a repeat.

**Reverse.** Revisit if the account process cannot create the organization, or if an existing organization is set aside for acceptance alone.

## 2026-11-29 — How the dedicated organization is made

**Question.** How is the new staging organization made? Staging's sign-up is gated by the `staging` environment's `SIGN_UP` secret (emails separated by commas, no email verification). The secret was set on 2026-11-25 and cannot be read back. The 1Password item "Sean Inventory Login" was saved 21 seconds later, so the secret most likely holds that one address. Staging's database persists across deploys, so an organization made once stays.

**Answer.** “Sign up, keep Sean (Recommended)”: set `SIGN_UP` to Sean's address, read from that item, plus one dedicated `.test` address, sign up in the browser and create "Acceptance (test)". The admin's password goes in “a new 1Password item (Recommended)” in BEEP_SECRETS, with a generated password, apart from the previews' shared password. Benjamin chose both recommendations.

**Follow-up, the same day.** The agents' service account can read BEEP_SECRETS but not write to it ("You do not have permission to perform this action"). Benjamin: “create a script using op-human I can run in a one liner.” He runs it, it makes the Login item "Inventory staging acceptance admin" (username `acceptance@inventory-acceptance.test`, the staging address, a generated 32-character password) and prints only its title and id, and the agent reads the password through the service account without printing it.

**Rationale.** No code change, nothing on previews or in local development, and no other organization's data touched. A seeded third organization needed a merge and would have appeared everywhere. Setting the secret himself was exact but waited on him. A separate password leaves either credential free to rotate.

**Reverse.** If the secret held more than Sean's address, Benjamin adds the others back. Revisit if staging's database stops persisting across deploys.
