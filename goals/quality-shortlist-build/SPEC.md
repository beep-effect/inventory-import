---
type: Goal
title: "Build the quality loop's shortlist"
description: Build what Benjamin decided on the package quality loop's shortlist on 2026-12-01, 27 answers settling 255 held findings, one pull request a package, each part after the running goal that moves its package, with four new laws and the beep-effect list.
status: done
from: explorations/ideal-architecture
carriedFrom: goals/package-quality-loop
---

# Build the quality loop's shortlist

The [package quality loop](../package-quality-loop/SPEC.md) held 257 findings it could not fix without changing what a
person sees or what the code does ([held.md](../package-quality-loop/held.md)), and 137 more in the four packages
copied from beep-effect ([beep-effect.md](../package-quality-loop/beep-effect.md)). Benjamin answered the
[shortlist](../package-quality-loop/shortlist.md) of 27 questions on 2026-12-01, by dialog, and chose the
recommendation every time (pull request 477). His answers are the decisions below. A logged decision opens this goal,
so it needs no brief ([ideal-architecture DECISIONS.md](../../explorations/ideal-architecture/DECISIONS.md), "goals
without a brief").

Also on 2026-12-01, Benjamin chose, by dialog, to write this packet first, and to build now only the parts that no
running goal touches. Every other part waits until the running goal that moves its package has landed. At that time,
the orchestrator asks him again before the part starts. [PLAN.md](PLAN.md) has the parts, with what each waits for.

## Objective

Each held finding that an answer settles is fixed as the answer says, in the package where the finding is, after the
package has moved. A finding that a person can see is seen on screen. Each other finding has a test that fails without
its fix. The four law candidates that Benjamin started are laws of `bun run check`, each with a ledger at today's count.
The findings in the vendored kit are listed for beep-effect as four pull requests, one a package. They are not edited
here.

## Non-goals

- The four law candidates that wait: the spread of an `S.Opaque` or an `S.Class` value (a typed scan), `disableChecks`
  with no comment (this is step 5 of [reference-grade](../reference-grade/PLAN.md)), and a discarded `O.map` or
  `O.flatMap` statement (a syntax scan). The [answer](../../explorations/ideal-architecture/decisions/2026-12-01-four-law-candidates-start-as-laws.md)
  holds them.
- The two `/system/status` changes. They wait for version 2 of the API document
  ([answer](../../decisions/2026-12-01-system-status-shape-changes-wait-for-api-version-two.md)). This goal opens no
  version 2.
- The vocabulary's coherence rules. They stay in the gate, so nothing is built
  ([answer](../../explorations/ideal-architecture/decisions/2026-12-01-the-vocabulary-coherence-rules-stay-in-the-gate.md)).
- The `ConceptScheme` ordering. It is deferred, and only its description is corrected (the answer on the 21
  developer-only findings).
- An edit to a vendored kit file (`@beep/types`, `@beep/identity`, `@beep/utils`, `@beep/schema`). Those fixes go to
  beep-effect and come back through `bun run beep vendor sync`. No pull request to beep-effect is opened from this
  goal. They are listed in [PLAN.md](PLAN.md), "For beep-effect", for Benjamin to open.
- A move of a file or a package. The running goals do the moves. This goal changes the behaviour that an answer names
  and nothing more.

## Constraints

- **A part waits for its package.** A part starts only after the running goal that moves its package has merged its
  move: [ui-grammar](../ui-grammar/PLAN.md) for the kit, the form package, the client, the review region,
  `access/web`, `catalog/web` and the app's web folder; [schema-and-unions](../schema-and-unions/PLAN.md) for
  `packages/review` (its step 4), then for each package in its lanes; and
  [alchemy-domain-uptake](../alchemy-domain-uptake/PLAN.md) for the catalog's write side (Confirm, the take-back,
  `CreateItems`, the catalog model and its host). Once the dependency lands, the orchestrator starts any part
  covered by an answered decision. New product or architecture decisions still go to Benjamin.
- **One pull request a package, for each answer.** An answer that settles findings in three packages is three pull
  requests. When the answer names its own split (the repository CLI's and the ontology gate's findings, one pull
  request each), that split is used.
- **The answer binds.** A part does what the answer says and does not add to it. A case that the answer does not settle
  is a new question for Benjamin. The orchestrator asks it with the ask tool, and the answer is written as its own
  decision file.
- **No sentence that a person reads changes unread.** Each pull request that changes words on screen quotes each
  sentence before and after.
- **Commands only, Effect imports, schema first.** A part follows [commands-only](../../docs/standards/commands-only.md),
  [effect-imports](../../docs/standards/effect-imports.md) and [schema-first](../../docs/standards/schema-first.md).
  Its schema comes first, then the service contract, then the code.
- **A new ledger only falls.** A new law comes in with today's places in its ledger, one part a package
  (`<package>/ledgers/<law>.json`). A lane of a running goal that removes a place lowers the ledger in the same change
  (`bun run beep laws lower`).
- **Merge through the gate.** The agent watches its pull request until the checks pass, then merges through
  the gate and reports the merge. See the [standing merge decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-merge-through-the-gate-when-green.md).

## Acceptance

- [x] **The four laws refuse.** `bun run beep laws <law>` refuses a new place of each rule and prints the fix. Each
      law's test refuses each spelling of its rule and passes the correct one (`packages/tooling/tool/cli/test/`).
      `docs/laws.md` and `docs/commands.md` name the four laws: `bun run beep docs check`.
- [x] **A slow test's cached result is keyed on its property runs.** `turbo.json` lists `PROPERTY_RUNS` in the `env`
      of `test:slow` and `test:live`, and `slowLimits` provides `propertyRuns`. A dry run (`turbo run test:slow
      --dry=json`) gives a different hash for each of `PROPERTY_RUNS=short` and `PROPERTY_RUNS=full`.
- [x] **No reader shows a wrong value or fails a whole file over one cell.** For each of the 26 findings in `@beep/xlsx`
      and `@beep/csv`, a test reads a file that has the case. The reader gives an unreadable cell with its reason, or
      the typed error that the answer names. The messy sample, with one such cell added, is seen on screen in Review:
      the cell is named with its reason, and every other row imports.
- [x] **Each other part is done or waits with its reason.** Each row of [PLAN.md](PLAN.md) is `done`, with its
      pull request, or `dropped`, with Benjamin's decision. A part that a person sees was seen on screen. Its pull
      request says what was typed and what was read.
- [x] **The beep-effect list is ready.** [PLAN.md](PLAN.md), "For beep-effect", names the four pull requests: each
      package, its findings in order (the 85 that break a stated rule first), and the `vendor sync` that brings each
      back.
- [x] **Close.** `bun run check:full` passes on main after the last part. The closing note in PLAN.md says what was
      built, what was seen, and what stays open.

[Closure evidence](history/2026-12-04-closed.md) records each row's merged pull requests, main's hosted CI at the
close, and what was not run.

## Decisions

Benjamin's answers of 2026-12-01, one a question of the shortlist. Each part in PLAN.md names its answer.

Product decisions, in the root's `decisions/`:

1. [Confirm asks again when an item it would replace changed since the preview](../../decisions/2026-12-01-confirm-asks-again-when-an-item-it-would-replace-changed-since-the-preview.md)
2. [A lead time over the cap cannot be imported, and the reason names the cap](../../decisions/2026-12-01-a-lead-time-over-the-cap-cannot-be-imported-and-the-reason-names-the-cap.md)
3. [A value over 32,767 characters is refused in the form](../../decisions/2026-12-01-a-value-over-32767-characters-is-refused-in-the-form.md)
4. [Review history keeps the newest 200 steps, and labels shorten the value](../../decisions/2026-12-01-review-history-keeps-the-newest-200-steps-and-labels-shorten-the-value.md)
5. [The shared form applies all 11 save fixes](../../decisions/2026-12-01-the-shared-form-applies-all-eleven-save-fixes.md)
6. [Switching organization locks until the session answers](../../decisions/2026-12-01-switching-organization-locks-until-the-session-answers.md)
7. [Stored import records: new writes checked, old read leniently](../../decisions/2026-12-01-stored-import-records-new-writes-checked-old-read-leniently.md)
8. [Review refuses empty rivals and choices, and a blank reason falls back](../../decisions/2026-12-01-review-refuses-empty-rivals-and-choices-and-a-blank-reason-falls-back.md)
9. [Every failure in the app's words, and a missing chunk offers Reload](../../decisions/2026-12-01-every-failure-in-the-app-s-words-and-a-missing-chunk-offers-reload.md)
10. [Import counts are natural numbers that add up](../../decisions/2026-12-01-import-counts-are-natural-numbers-that-add-up.md)
11. [Item name, preferred vendor and tags enforced on writes](../../decisions/2026-12-01-item-name-preferred-vendor-and-tags-enforced-on-writes.md)
12. [When AI cannot answer, the person is told at once](../../decisions/2026-12-01-when-ai-cannot-answer-the-person-is-told-at-once.md)
13. [The screen kit applies all 17 fixes, and the latest action wins](../../decisions/2026-12-01-the-screen-kit-applies-all-seventeen-fixes-and-the-latest-action-wins.md)
14. [The review screen applies all 9 fixes](../../decisions/2026-12-01-the-review-screen-applies-all-nine-fixes.md)
15. [A cell the readers cannot read faithfully is unreadable, with its reason](../../decisions/2026-12-01-a-cell-the-readers-cannot-read-faithfully-is-unreadable-with-its-reason.md)
16. [The client, people, sign-in and upload plumbing apply all 26 fixes](../../decisions/2026-12-01-the-client-people-sign-in-and-upload-plumbing-apply-all-twenty-six-fixes.md)
17. [The published API document applies all 14 fixes](../../decisions/2026-12-01-the-published-api-document-applies-all-fourteen-fixes.md)
18. [The /system/status changes wait for API version 2](../../decisions/2026-12-01-system-status-shape-changes-wait-for-api-version-two.md)

Architecture decisions, in [explorations/ideal-architecture/decisions/](../../explorations/ideal-architecture/decisions/):

19. [Schemas that admit impossible states are tightened, stored data read leniently](../../explorations/ideal-architecture/decisions/2026-12-01-schemas-admitting-impossible-states-tightened-stored-data-read-leniently.md)
20. [Diagnostic schemas refuse findings their readers never emit](../../explorations/ideal-architecture/decisions/2026-12-01-diagnostic-schemas-refuse-findings-their-readers-never-emit.md)
21. [The vocabulary coherence rules stay in the gate](../../explorations/ideal-architecture/decisions/2026-12-01-the-vocabulary-coherence-rules-stay-in-the-gate.md)
22. [Settings are decoded at start-up, and a refusal names the variable](../../explorations/ideal-architecture/decisions/2026-12-01-settings-are-decoded-at-start-up-and-a-refusal-names-the-variable.md)
23. [An operator-fixable deploy failure is a named config error](../../explorations/ideal-architecture/decisions/2026-12-01-an-operator-fixable-deploy-failure-is-a-named-config-error.md)
24. [The 21 developer-only findings are fixed, one pull request a package](../../explorations/ideal-architecture/decisions/2026-12-01-the-twenty-one-developer-only-findings-are-fixed-one-pr-a-package.md)
25. [The repository CLI's and the ontology gate's findings are fixed, one pull request each](../../explorations/ideal-architecture/decisions/2026-12-01-the-repo-cli-and-ontology-gate-findings-are-fixed-one-pr-each.md)
26. [Four law candidates start as laws](../../explorations/ideal-architecture/decisions/2026-12-01-four-law-candidates-start-as-laws.md)
27. [The vendored kit's findings go to beep-effect, one pull request a package](../../explorations/ideal-architecture/decisions/2026-12-01-the-vendored-kit-findings-go-to-beep-effect-one-pr-per-package.md)
