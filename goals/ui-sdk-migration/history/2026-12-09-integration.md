---
type: History
title: ui-sdk migration steps 0 to 18, the integration branch
description: How the integration branch was started, how the lanes were merged into it, and what Benjamin chose along the way, moved out of the plan, which on a branch that changes code takes only status cells.
---

- 2026-12-09. Benjamin chose by dialog (relayed by the portfolio orchestrator) to start the goal. Step 0 done:
  [history](2026-12-09-step-0-spike.md). The spike's screen look is owed to step 19, since DankStation runs no
  browser. The jsdom stubs are `test/support/TopLayer.twin.ts`, not a setup file. Step 1 done: [CONTRACT.md](../CONTRACT.md),
  drafted by four Opus 5.5 children after headless Codex declined the job, with the orchestrator's rulings on top.
  Step 2: the catalog pin, `layer.css`, the `side-*` variants and `@ui-sdk/react` for client and review are at
  ae20fc7945. On beep-worker at 2c40461888, `bun install --frozen-lockfile` exited 0. The kit's type-check is red only in files the lanes rewrite (action-bar, alert-dialog, calendar, combobox, sidebar, tour) and on two points of the Button wrapper's API, which go to L4. Wave 1 (L1, L2, L3, L4, L6) started. Lanes edit on DankStation (at most
  five at once, no installs) and are checked on beep-worker (LANE.md, "Machines and worktrees").
- 2026-12-09. Steps 3 to 16 merged into the integration branch with `--no-ff` but C4 (L1–L4, L5a, L5b, L6, L8, L9,
  C1–C3, C5), each lane an Opus 5.5 child editing on DankStation. The kit type-check on beep-worker is clean outside
  files still being changed; the skeleton test's markup changed only by `data-[state=selected]` becoming
  `data-selected` (diffed against main). Benjamin chose by dialog to keep the upload's new refusal words and the match
  picker's "None" item (root `decisions/`). Step 18 begun: the replaced libraries are out of every `package.json`, the
  catalog and `bun.lock`, and `animate-caret-blink` is the theme's own.
- 2026-12-09. Benjamin chose by dialog to count the shadcn search's remaining hits as covered
  ([decision](../../../explorations/ui-sdk-migration/decisions/2026-12-09-the-shadcn-search-counts-the-lint-and-the-generator-line-as-covered.md)):
  the `lint:shadcn` script, kept by [@shadcn/lint stays](../../../explorations/ui-sdk-migration/decisions/2026-12-09-shadcn-lint-stays.md),
  and the create-beep-app skill's line on its template, which waits for that tool's template to move. ui-sdk's 166
  open issues re-read against the contract the same day: 18 touch a part we wrap, named with their workarounds in the
  pull request body. Not hit, as we use neither the prop, mode nor part: #2131, #2106, #2109, #2091, #1988, #1433,
  #483, #2006, #1186, #1282.
- 2026-12-09. Benjamin chose by dialog to keep the 357 similar-code verdicts and merge the five real duplicates in a
  follow-up, and to keep `HoverCardTrigger`'s `variant="text"`, now in the contract. The follow-up, in a pull request
  of its own after the migration's lands: merge `attachRef` in tour and stepper, `TourArrow` and `PopoverArrow`,
  `StepperContent` and `TabsPanel`, `StepperPrev` and `StepperNext`, `browserLint` and `screenLint`, and drop their
  similar-code verdicts
  ([decision](../../../explorations/ui-sdk-migration/decisions/2026-12-09-the-kits-look-alike-wrappers-keep-their-verdicts-and-five-duplicates-merge-later.md)).
