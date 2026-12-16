---
type: Plan
title: Repository acceptance plan
description: Owners, sequencing and evidence for the five measures in the inventory importer review.
---

# Repository acceptance plan

[Specification and acceptance checks](SPEC.md) · [Signed brief](../../explorations/repository-acceptance/BRIEF.md) · [Decisions](../../explorations/repository-acceptance/DECISIONS.md)

| Step | Owner | Starts when | Finish and record | Status |
| --- | --- | --- | --- | --- |
| 1. Quick start | Repository acceptance implementer | Now | Correct the root path, follow the instructions in a fresh clone and record both sample paths, tool versions and the actual messy review counts. | done [notes](history/2026-11-29-status-notes.md) |
| 2. Pin rehearsal | Repository acceptance implementer | Now, independent of step 1 | Exercise the documented repin and recovery in isolation. Record the patch retirement signal, original and candidate pin, commands and results. Fix a demonstrated maintenance or documentation gap and rerun the affected step. | done [notes](history/2026-11-29-status-notes.md) |
| 3. Ship collaborative undo | Existing Alchemy domain uptake Move 3 owner | On that goal's schedule | Link its merged implementation and the revision where the ordinary review uses it. [Owning plan](../alchemy-domain-uptake/PLAN.md) | done [shipped path](#the-shipped-undo-and-the-remaining-checks) |
| 4. Two reviewers, one draft | Repository acceptance implementer | Fixture and test design can start now. Passing acceptance needs step 3. | Exercise both sessions, assert the changed and unchanged group members, reload, and demonstrate the regression fails without the behavior. Wire the test into relevant PRs and exercise the change selection. Update the comparison test and proof guide where the old exception appears. | done [closing check](history/2026-12-03-step-4-after-ui-grammar.md) |
| 4a. Messy sample browser fixture | Repository acceptance implementer | The local Alchemy stack serves the model-backed review. | At base `3ae21d4f`, Chromium loaded all 200 messy sample rows with one first-received date made ambiguous in the temporary upload. Dana accepted the category on Rubber Storage Bin and Oak Stool. Marcus chose 2024-06-04 on Rubber Storage Bin. Dana undid the group and saw “Row 135 was changed by Marcus Oyelaran and stays”. Both reloaded screens kept his date, category fix and attribution there and removed the fix from Oak Stool. | done |
| 5. Hosted import and take-back | Repository acceptance implementer with authorized staging test access | Staging has deployed the candidate and the dedicated organization is available | Record the revision, baseline, row accounting, independent inventory read and post-take-back comparison specified in the goal. If staging advances during the journey, verify the revision or repeat. | done [notes](history/2026-12-03-step-5-hosted.md) |
| 6. Re-rate | Reviewing agent | Steps 1–5 have evidence | Run the full gate, inspect exact-revision hosted CI, score each metric with evidence and append the closing note. Keep any unmet row open with its owner and reason. | done [rating](history/2026-12-04-step-6-rerate.md) |
| 7. Rerun on one closing revision | Repository acceptance implementer with authorized staging test access; the reviewing agent for the rating | Now | On one main revision with fully green hosted CI and a completed staging deploy, repeat the fresh-clone quick start (step 1) and the hosted import and take-back (step 5), then re-rate. Their inputs changed after their evidence was recorded. The pin rehearsal is not repeated: [the real re-pins count](decisions/2026-12-04-count-the-real-re-pins.md). [Step 6's rating](history/2026-12-04-step-6-rerate.md) | done [independent rating](history/2026-12-15-step-7-independent-rating.md) |

## The shipped undo and the remaining checks

Step 3 shipped for the ordinary model-backed review in [#403](https://github.com/beep-effect/inventory-import/pull/403),
merged at `ca2e9825f`. [#413](https://github.com/beep-effect/inventory-import/pull/413) added the sentence naming
the colleague whose edit stayed. At `1fc6ed0e`, [ReviewStep](https://github.com/beep-effect/inventory-import/blob/1fc6ed0e709f6f85074dbad6a8a835d5af38d6ba/packages/catalog/web/src/ReviewStep.screen.tsx)
gives the modeled review region `liveReviewPress` and `liveReviewHistory`.
[ReviewHistoryAct](../../packages/catalog/web/src/Draft/ReviewHistoryAct.rules.ts) reads the member's steps and
builds the group undo. [SendQueuedReviewAct](../../packages/catalog/web/src/Draft/SendQueuedReviewAct.rules.ts)
sends it through the member client. [LiveReview](https://github.com/beep-effect/inventory-import/blob/1fc6ed0e709f6f85074dbad6a8a835d5af38d6ba/packages/catalog/web/src/LiveReview.atoms.ts) reads
`ImportReview` at the receipt's commits and compares the before and after rows to name the edit that stayed.

- **Step 4.** The [messy sample fixture](https://github.com/beep-effect/inventory-import/pull/904) and the
  [passing run and failing controls](#step-4-two-reviewers-one-draft) are recorded. After ui-grammar step 12
  releases the catalog web package, reconcile the two cases in the
  [fold comparison](../../packages/catalog/web/test/Review/ReviewModelFold.fold.test.ts) and the
  [Verify guide](../../docs/verify.md). Distinguish the old region's undo from the modeled screen's undo.
  At `1fc6ed0e` all 38 [CI selection tests](../../packages/tooling/tool/cli/test/CheckProfile.test.ts) passed,
  including review, persistence, sign-in and the unrelated ontology change. The [hosted two-reviewer browser
  job](https://github.com/beep-effect/inventory-import/actions/runs/47168418180/job/144474999653) passed on the same SHA.
  Run the comparison, the two-reviewer journey and those selection cases together on the candidate.
- **Step 5.** The [hosted receipt](history/2026-12-03-step-5-hosted.md) covers staging at `a18e7955`.
  All 155 imported and 45 skipped rows reconciled. After take-back the independent inventory read matched the
  empty baseline. The rehearsal below remains evidence for its earlier revision.
- **Step 6.** Once step 4 is complete, name the candidate, rerun checks whose inputs changed, run
  `bun run check:full` and verify hosted CI on that SHA. Score each of the five measures against
  [the acceptance criteria](SPEC.md#acceptance) before closing.

## Evidence

### Step 1, quick start (2026-11-29, `1cf3bb4d`)

- Correction: the root README now names the pins (Bun 1.4.4 from `packageManager` and `.bun-version`, Node 22.23.4 from `.tool-versions`; mise reads both), runs `bun install --frozen-lockfile && bun run dev`, and gives both samples their real path, `apps/inventory/public/samples/items_messy.csv` and `items_clean.csv`.
- Fresh clone of `kriegcloud/inventory-import` at `1cf3bb4d673b8846a1e60cce9e3a24aba0729a50`. `bun --version` 1.4.4 and `node --version` v22.23.4 through mise. `bun install --frozen-lockfile`: 524 packages in 10.45 s. `bun run dev` served 5173.
- On screen, signed in as Dana Whitfield of Example Works (test). "Use items_messy.csv": "200 rows read · 20 values fixed for you · "Internal Notes" is not imported (20 rows have a value)", Needs a decision 24, Cannot import 21, Ready 155, All 200, and the button "Import 155, skip 45". These match the README. "Use items_clean.csv": 25 rows read, Needs a decision 0, Ready 25, "Import 25 items".
- `bun run beep docs check` OK.

### Step 1 again, on Alchemy's `bun run dev` (2026-11-30, `e2f5ecc2`)

Run again because its input changed: since #429 `bun run dev` starts the app's own stack on Alchemy's local providers
(the site on 1337, the model's Worker on 1338, data kept under `.alchemy/`), and the README's quick start says so.

- Fresh clone of `kriegcloud/inventory-import` at `e2f5ecc25251e3ca6707f35b9a8a431aa9aded73`. Through mise
  2026.11.16: `bun --version` 1.4.4, `node --version` v22.23.4. `bun install --frozen-lockfile`: 536 packages in 4 s.
- `bun run dev`: `db migrate` applied 105 migrations to a new local database, then "[ModelWorker] ready at" after
  23 s and "[Website] ready at" after 31 s from the command. Not as the README runs it in one respect: 1337 and 1338
  were held for other sessions, and the stack has no port setting (each address moves to the next free port, as the
  README says), so in this clone only, `dev: { port: 1341 }` was added to the site's declaration and the model's
  `dev.port` set to 1342. Nothing else was changed, and the clone was put back afterwards.
- On screen (http://localhost:1341), opened signed in as Dana Whitfield, admin of Example Works (test), on "Import
  items" with "Use items_messy.csv" and "Use items_clean.csv", each with its download link to
  `/samples/<file>`. "Use items_messy.csv": "200 rows read · 20 values fixed for you · "Internal Notes" is not
  imported (20 rows have a value)", Needs a decision 24, Cannot import 21, Ready 155, All 200, "Import 155, skip
  45", and the line "45 won't be imported: Needs a decision 24, Cannot import 21 · 155 to import: Stock value
  $40,259,038.27, …". "Use items_clean.csv": "25 rows read", Needs a decision 0, Ready 25, All 25, "Import 25
  items". Both match the README's quick start, so no correction is needed.
- Both samples are where the README says: `apps/inventory/public/samples/items_messy.csv` (200 items) and
  `items_clean.csv` (25). `bun run beep docs check` OK.

### Step 2, pin rehearsal (2026-11-29, disposable clone at `1cf3bb4d`)

- Start: tree `47cfff586011c2a1eac1394337523dce45c4952a`, pin `449ba5c` (the head of the library's main). Candidate: `32b476f`, the previous pin, still served by the registry ([compare](https://github.com/alchemy-run/alchemy/compare/449ba5c...32b476f)). `bun install --frozen-lockfile` and `bun run beep vendor alchemy check` OK before the move.
- First `bun run beep vendor alchemy repin 32b476f`: step 1 stopped on one HTTP 500 from pkg.alchemy.run, printed as a bare `urllib.error.HTTPError: HTTP Error 500`. The same address answered right after. Tracked bytes unchanged. **Gap fixed** (`vendor/alchemy/repin.py`, `vendor/alchemy/README.md`): a 500, 502, 503, 504 or no answer is asked again, three tries in all; a 404 keeps its message; anything else, or a failure that stays, stops with the package, the address and the answer. Shown with a local server that fails on purpose: one 500, then the answer, passes; two 503s, then the bytes, pass; three 500s stop with "answered HTTP 500 Internal Server Error, 3 times"; a 403 stops at once. Main's script crashes on the first case.
- Second run, 11:49 in all: steps 1 to 9 passed. All five patches carried. `patches:prove` printed "needed" for each (01: 1 test fails without it, 03: 4, 04: 1, 05: 3, 06: 1). Step 8's install with an empty cache refused pkg.alchemy.run and reached only registry.npmjs.org and cdn.sheetjs.com.
- Step 10, `check:full -- --force`, failed 2 of 138 tasks: `Release.test.ts` (a 30 s test timeout) and `WriteLimits.slow.test.ts:438` and `:465` (the 50,000-row match and confirm). The load average was 100 to 150 from other sessions. Rerun alone on each pin, at a load of 128 to 153: on 449ba5c, `Release.test.ts` 42 of 42 and WriteLimits 12 of 12; on 32b476f, the same, 42 and 12. So the failures were the machine's load, not the library's change.
- Recovery: the line step 10 prints (`git checkout HEAD -- <files> vendor/alchemy && git clean -f -- vendor/alchemy && bun install`). Afterwards: tracked bytes identical to `1cf3bb4d` (tree `47cfff58…`), no untracked files, 19 files of 449ba5c and none of 32b476f, `rm -rf node_modules && bun install --frozen-lockfile` OK, `alchemy:check` and `patches:check` OK.
- The fixed script, run again to 32b476f with `--no-full-check`: steps 1 to 9 passed, `patches:prove OK  5 patches`. Recovered the same way, to the same tree, and `alchemy:check` OK.
- Retirement signal: a probe patch, `07-retirement-probe.patch` (one comment line added to `lib/index.js`), with a test that passes without it (`Verify.render` is a function). `patches:check` accepted 6 patches. `patches:prove` exited 1: "packages/patches/alchemy-domain/07-retirement-probe.patch: its test … passes with this patch left out and the others applied. If the library fixed the defect, drop the patch (docs/patches.md, "Dropping a patch") …" and "patches:prove failed: 1 patch not shown to be needed". The probe dropped, `patches:prove OK  5 patches`, the tree identical to `1cf3bb4d` and a frozen install OK.

### Step 2 again, on the command (2026-11-30, disposable clone at `e2f5ecc2`)

Run again because its inputs changed: `repin.py` became `beep vendor alchemy repin` (goals/commands-only), the pin
moved to `449ba5c`, and the patches are now 7 to 3 packages.

- Start: a clone of `kriegcloud/inventory-import` at `e2f5ecc25251e3ca6707f35b9a8a431aa9aded73`, tree
  `1c97f2343b12eebcb09205bae1be4baf1af40f79`, pin `449ba5c`. `bun install --frozen-lockfile` (536 packages),
  `bun run beep vendor alchemy check` ("19 files of commit 449ba5c match sources.json") and `bun run beep patches check` ("7 patches
  to 3 packages") OK.
- **Candidate `91f30a5`, the head of the library's main (refused).** `bun run beep vendor alchemy repin 91f30a5`, 27 s: steps
  1 and 2 passed; step 3 stopped on
  `packages/patches/alchemy-domain/03-a-schemas-own-guards.patch: … does not apply to
  vendor/alchemy/alchemy.run-domain-91f30a5.tgz (error: patch failed: lib/Prove/internal/Library.js:1004). On the old
  pin, re-make the patch for the new code or drop it`, then "The move stopped, and the 49 file(s) it had changed are
  back as they were." Afterwards: tree `1c97f234…`, nothing untracked, no file of 91f30a5, `rm -rf node_modules &&
  bun install --frozen-lockfile` OK, `alchemy:check` and `patches:check` OK. The library's change to
  `Library.js` is what a maintainer re-makes patch 03 for before that move.
- **Candidate `8ccd5f2`, the commit after the pin (passed all ten steps).** `bun run beep vendor alchemy repin 8ccd5f2`,
  655 s: step 3 carried the 5 patches of `@alchemy.run/domain`; step 8 reached only registry.npmjs.org (64) and
  cdn.sheetjs.com (1) with an empty cache; step 9 printed "needed" for each of the 7 (domain 01: 2 tests fail without
  it, 03: 6, 04: 3, 05: 4, 06: 1; cloudflare 01: 1; types-compression 01: 1); step 10, `check:full -- --force`,
  178 of 178 tasks, 0 cached, 9m53s, at a load of about 45. The move left 38 tracked files changed and 19 new
  archives.
- **Gap fixed: no way back from a move that passed.** The command printed the way back only when step 10 failed. A
  move that passed ended with "Nothing is committed. Read `git status` and `git diff`, then commit.", and the README
  said the same, so leaving a rehearsal or an unwanted build meant working out the line by hand. Now a move that passes
  ends with the same line (`wayBack` in `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyRepin.task.ts`), and
  [the README](../../vendor/alchemy/README.md) says so. Rerun with the fix, `bun run beep vendor alchemy repin 8ccd5f2
  --no-full-check` (76 s, steps 1 to 9 passed) ended "To leave the move instead: `git checkout HEAD -- <17 files>
  vendor/alchemy/README.md vendor/alchemy/sources.json vendor/alchemy && git clean -f -- vendor/alchemy && bun
  install`". That line, run as printed, gave back the starting tree with nothing untracked and no file of
  8ccd5f2; `rm -rf node_modules && bun install --frozen-lockfile`, `alchemy:check` and `patches:prove` OK.
- **Recovery after the passing move**, before the fix, by the same line built by hand: tree `1c97f234…`, nothing
  untracked, 19 files of 449ba5c and none of 8ccd5f2, a frozen install from no `node_modules`, `alchemy:check`,
  `patches:check` and `patches:prove` ("7 patches: each one's test fails with that patch alone left out") OK.
- **Retirement signal.** A probe, `alchemy-domain/07-retirement-probe.patch` (a comment line added to `lib/index.js`),
  with a test that passes without it (`Verify.report` is a function). After `bun run beep patches build` and
  `bun install`, `patches:check` accepted 8 patches. `patches:prove` exited 1: "…07-retirement-probe.patch: its test
  …/Probe.test.ts passes with this patch left out and the others applied. If the library fixed the defect, drop the
  patch (docs/patches.md, "Dropping a patch"); if not, the test does not test this patch" and "patches:prove failed:
  1 patch not shown to be needed". Dropped by [those steps](../../docs/patches.md) (the patch and its test folder
  deleted, `beep patches build`, `bun install`): `patches:prove OK  7 patches`, tree `1c97f234…`, a frozen install
  OK.

### Step 4, two reviewers, one draft

- `bun run two-reviewers` (`apps/inventory/scripts/two-reviewers.mjs`) starts this checkout's dev server on a free port. It runs on an empty database of its own (`INVENTORY_LOCAL_STATE`, read by `vite.config.ts` and `scripts/migrate-local.mjs`), so the developer's database is never touched. The draft is a five-row file made from the clean sample: rows 1 and 2 (Oak Foam Insert, Poly Label Roll) say "Finished Good", and row 1's first received is "04/06/2024". The shipped messy sample has no group whose rows ask a second question a person settles by hand. Dana uploads the file and presses "Use finished-goods for the 2 ticked". Marcus signs in through the account menu in a context of his own, opens the draft and presses "Use 2024-06-04 (day first) for Oak Foam Insert". Dana then presses "Undo: 2 fixes accepted". After both reload, the script reads both rows on both screens.
- Failing control (2026-11-29, `1cf3bb4d`, and again rebased on `0e7b6787`): `bun run two-reviewers` exits 1 with 6 differences. On both screens the changed row lost Marcus's date and the group's fix, and nothing names Marcus. The untouched row lost the fix, as it should. Counts: 2 / 3 / 5 fresh, 1 / 4 / 5 after the accept, 2 / 3 / 5 on both screens after the undo and reload. Before the undo, Marcus's screen showed his date and the fix. The same journey played by hand in the browser read the same.
- `--expect former` holds that behaviour. Until 27720f95 (2026-11-30) CI's job ran it; now it runs `--expect chosen` (below).
- Selection: `bun run beep check affects <base> <subjects>` (`CheckAffects.schema.ts`) walks the subjects' dependencies at any depth and adds what every install reads (the lockfile, `vendor/`, `packages/patches/`, the workflow). A subject that names no workspace runs the job and says so. That fired on the rebase: `#130` renamed `*-model` to `*-domain`, and the command printed "runs: no workspace is named @inventory/catalog-model, @inventory/access-model". `test/CheckAffects.test.ts` reads the subjects from `ci.yml` itself. Its cases: the review, the draft's store, a migration and sign-in are selected; `@beep/types`, which no subject depends on directly, is selected; the ontology, `docs/verify.md` and this plan are skipped. 11 cases pass, and they fail with the transitive walk taken out (3) or the install files taken out (1).
- **Passing run (2026-11-30).** Since 27720f95, CI's job "Two reviewers on one draft" runs `journey two-reviewers --expect chosen` on the local two-Worker stack (`bun run beep infra dev`, the stack `bun run dev` runs since #429, its state in memory): the review on the model. It passed on main at `190051bf` ([run 46575733139](https://github.com/kriegcloud/inventory-import/actions/runs/46575733139/job/142400592168)), and at `c8d2b595` and `7fd2aaed`, whose runs failed on other jobs. Run here in a disposable clone at `e2f5ecc2` (the site's and the model's dev ports set to 1343 and 1344 in that clone only, since 1337 and 1338 were held), 51 s: "two-reviewers OK  both screens after the reload show the chosen behaviour". Counts 2 / 3 / 5 fresh, 1 / 4 / 5 after the accept and on both screens after the undo and reload. On both screens the changed row shows Marcus's date, the group's fix and his name; the untouched row has neither date nor fix. Dana's screen said "Row 2 was changed by Marcus Oyelaran and stays".
- **Control on the chosen behaviour (2026-11-30, same clone).** With `staysAfterUndo` (`packages/catalog/web/src/UndoStays.rules.ts`) made to return nothing, the same command exits 1: "Dana's screen after her undo: says the changed row stays is false, wanted true", "two-reviewers FAIL  1 differ from the chosen behaviour". The row half's control is the one above, on the code before the cutover (6 differences). Putting the former undo back into the model was tried and not reached: an undone group laid over a later-decided row in `fold`, and that row's own decision dropped in `DraftRows.projection.ts`'s `foldAt`, each left the reloaded rows as they were (the second only lost the sentence), because the rows the screen reloads are the ones the projection stores, read by `ImportReview.query.ts`. Neither change is committed.
- **Selection (2026-11-30).** The job now asks `bun run beep check profile two-reviewers "$BASE"` (`CheckProfile.command.ts`), which replaced `check affects`. `packages/tooling/tool/cli/test/CheckProfile.test.ts`, 38 of 38: the review, the draft's store, a migration, sign-in, `@beep/types` (no subject depends on it directly), the model's Worker and `InventoryDev.stack.ts` run the job; the ontology does not; `docs/verify.md` now runs it, as a document `@inventory/catalog-domain`'s tasks read. Not rerun: the cases with the transitive walk or the install files taken out.
- Waiting for step 3 (web-23, undo and redo as acts): the former exception in `packages/catalog/web/test/ReviewModelFold.fold.test.ts` ("Today's `act` differs here", above the case "a row's undo under a later group is refused naming the group, and taken once the group is taken back") and `docs/verify.md` ("Today's `act` differs there").

### Step 5, the dedicated organization (2026-11-29, staging at `975628d2`)

- `SIGN_UP` (the `staging` environment's secret) set at 15:47:48Z to Sean's address, read from "Sean Inventory Login" and never printed, plus `acceptance@inventory-acceptance.test`. Staging's next deploy, of `975628d2` (Deploy run 46280797468, created 15:52:04Z), succeeded; `/api/v1/identity/session` answers `"signUp":"invited"`.
- The agents' service account cannot write to BEEP_SECRETS ("You do not have permission to perform this action"). Benjamin ran a one-line `op-human` script that made the Login item "Inventory staging acceptance admin" (`yfexk74hau4zxtxrmudjks563q`): that username, the staging address, a generated 32-character password.
- A browser script given the password by `op run`, never printed, filled staging's own "Create an account" form: name Acceptance Admin, that email, organization "Acceptance (test)". The session then read `status: ready`, role admin, organization "Acceptance (test)" (`A4eUPVnbbm6ns9RwZFkdl9mdDRPCEdys`) and no other. On screen: the organization switcher reads "Acceptance (test)", Admin; the account menu reads Acceptance Admin; the page is "Import items" at Upload, with both sample files offered.

### Step 5, rehearsal of the run (2026-11-29, staging at `c91cca53`; not the acceptance run)

The run itself waits for Move 3's candidate. This rehearsal checks the journey and the reconciliation on today's staging, so the run on the candidate repeats a known procedure.

- **Runner.** A browser runner in the session's worktree (`.scratch/step5-journey.mjs <site> <out> [email]`; the password comes from `op run` and is never printed), plus `.scratch/step5-reconcile.py`. They are throwaway files kept out of the repository, and every file they write goes to `<out>/`. The runner:
  - signs in;
  - records every item (`GET /api/v1/items`);
  - checks that none of the sample's 192 distinct SKUs is there;
  - presses "Use items_messy.csv", then "Import 155, skip 45", then "Import 155 items";
  - reads the Result step;
  - downloads "45 not imported";
  - reads the stored items again;
  - takes the import back;
  - compares the ids and values with the start.

  The reconciliation reads the source file by its own rows: the file has a blank line at row 123, so the app's row numbers are the file's, not a count of records.
- **Local, fresh database, Dana in Example Works (test).** First from an empty start. Then from a start of 25 items, imported from `items_clean.csv`, so the take-back had others to leave alone. Both times:
  - Result: Not imported 45, Imported 155, Already there 0, All 200;
  - 155 new items, each SKU the source's;
  - "Take back 155 items";
  - the end equal to the start, ids and values (missing 0, extra 0, changed 0; 25 items the second time).
- **Staging, "Acceptance (test)", 2026-11-29T17:24Z, staging at `c91cca53` (Deploy run 46286505568), unchanged through the run:**
  - Signed in as Acceptance Admin, admin.
  - Start: 0 items, none of the sample's SKUs.
  - Result: Not imported 45, Imported 155, Already there 0, All 200. Stored: 155 items.
  - Reconciled with the source by row: the 45 not imported are 45 distinct rows, each with a reason, each SKU the source's. The 155 stored are exactly the other 155 rows' SKUs, with their names. 155 + 45 = 200.
  - "Take back 155 items". On screen: "Took back items_messy.csv, Acceptance Admin", the toast "Took back 155 items from items_messy.csv", and the tabs Taken back 155, Not imported 45, Imported 0, Already there 0, All 200.
  - End: 0 items; missing 0, extra 0, changed 0.
- **For the run.** The organization now holds one import, taken back, in its history. Its inventory is empty again, and the run compares inventories, not histories.

## Choices and evidence

The four [scope decisions and brief approval](../../explorations/repository-acceptance/DECISIONS.md) were recorded on 2026-11-29. Implementation evidence goes under the corresponding step with its revision and run or observation. The earlier 9.2 review is the baseline.

## Closing review, December 15

The [independent review](history/2026-12-15-step-7-independent-rating.md) awarded 10/10 on each
measure at `ed47fc9d468499cd6f2b4ee72561e64d37d1437d`. The [fresh checkout and staging run](history/2026-12-15-step-7-isolated-staging.md)
used that revision throughout. Hosted CI supplied the full gate under the workstation compute directive.
All 200 rows reconciled. The first take-back restored the empty inventory, verified twice.

One display defect remains outside the signed acceptance criteria. After take-back the heading and
history reported 155 removed, while the Result tabs still showed 155 imported until reload. A follow-up
should verify the counts change with the Result left open.
