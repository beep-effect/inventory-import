---
type: History
title: Named functions and import screens
description: The step 6 round of 2026-12-09, the named functions and the five import screens brought under 7 cyclomatic and 10 cognitive, how they were checked, the screens seen on main, and what is left over the limits.
---

# Named functions and import screens

This round took the functions the orchestrator named for step 6 (FieldLinks, `valueSaid`, `historicalBaseline`,
the retyped readers, `Origins.rules`, `AgainstMain`, DecideRow's `decide`) and the five import screens under the
agreed limits, one pull request at a time, each merged through the gate.

| Pull request | Merged as | What was split |
| --- | --- | --- |
| #1389 | `352a96b2f` | the CLI docs and tool readers ([earlier history](2026-12-05-cli-docs-and-tool-readers.md)) |
| #1416 | `418f0ce` | Laws readers |
| #1430 | `3345741` | FieldLinks |
| #1439 | `13d4f9541` | `valueSaid`, `historicalBaseline`, the retyped readers |
| #1445 | `92c494b50` | `originAction` in Origins.rules, `againstMain` |
| #1459 | `ada4bdf25` | DecideRow's `decide`, into `coveredBehind`, `coveredAct`, `olderMatching`, `uncoveredBehind`, `uncoveredAct` |
| #1467 | `4fb54c45a` | the import page |
| #1469 | `4052b5daa` | the review body |
| #1464 | `6a49772b8` | the Result step |
| #1471 | `988eb91f6` | the upload step |
| #1473 | `30c0780e3` | the Items page |

## How behaviour was kept

- `decide`: each helper returns true for no change and refuses with the same refusal as before. Its 46 mutants in
  `packages/catalog/domain/mutants/mutants.json` were re-anchored on the helpers, and each still applies once and is
  killed by `test/Deciding.prove.test.ts` in CI. The two refusal branches behind the row stay apart, with one clone
  entry in `.fallowrc.jsonc` (`dup:b19084b1:2`), because each branch has its own mutants.
- The screens: the split moved words and helpers into rules and components without changing what is said. The plural
  words that moved are listed in `packages/catalog/web/ledgers/plural-helpers.json` with `from` the screen, and the
  count fell (the Result step's 8 places are 7). Two similar-code pairs on the Result step answer different questions
  and are recorded as related but distinct.
- Every pull request passed CI, including the model's proofs, the mutants, the root and documentation laws and, from
  #1470 on, the required similar-code review.

## Seen on screen

The previews were removed at merge and staging is disabled, so the screens were seen on main `39ca0fe91` run locally
on dankserver (`bun run dev`, the Alchemy stack, AI turned off), in a headless browser, as Dana Whitfield, Admin:

- Upload: pressed "Use items_messy.csv"; it read "Reading 202 of 202 rows", "Saving 0 of 200 rows", "Preparing the
  review".
- Review: "200 rows read · 20 values fixed automatically"; Needs a decision 24, Cannot import 21, Ready 155, All 200.
  Row 4 "Oak Cutting Oil" (SKU clash with row 10): typed `OCO-9001` as another SKU; it read `YDR-8742` struck
  through, then `OCO-9001`, Ready. Counts became 22, 21, 157 (200), and the button "Import 157, skip 43".
- Result: confirmed "Import 157 items"; the header read "Dana Whitfield · Dec 9, 2026, 4:18 PM · 20 values fixed
  for you in 17 rows"; tabs Not imported 43, Imported 157, Already there 0, All 200. "Take back this import" offered
  "This removes the 157 items that items_messy.csv created".
- Items: "157 items"; typed `Cutting` in Search items, it read "5 of 157 items, best matches first", one row
  "Oak Cutting Oil | OCO-9001 | supplies | L | $21.37 | 0 L".

No console error.

### Residuals seen on screen

- The Result step's "Not imported 43" has no named parts beside it: a follow-up splits it
  ([decision](../../../decisions/2026-12-09-the-result-step-names-the-not-imported-parts.md)).
- The lightweight `bun run --cwd apps/inventory dev` leaves the review read-only (its member socket gets 400 in
  memory): `docs/commands.md` now says the review's edits need the Alchemy stack, and #1484 tracks the socket
  ([decision](../../../decisions/2026-12-09-the-review-needs-the-alchemy-stack-until-the-member-socket-is-fixed.md)).
- The upload's progress bar has an empty `aria-valuenow`: #1485.
- The upload reads "Reading 202 of 202 rows", then "Saving 0 of 200 rows"; the two counts differ without a word.
- Confirm took about 37 seconds for 157 rows, and the table switched to the Cannot import rows meanwhile.
- An edited row's pill says "Edited", not one of the five outcome words.
- The Alchemy stack's printed plain-http address refuses the test password with a 403; only the HTTPS address signs
  in.

## Measured on merged main

On `39ca0fe91`, `fallow health --complexity` lists 204 functions over 7 cyclomatic or 10 cognitive (221 with the 17
over the CRAP limit only); none in the import page, the Result step or `DecideRow.command.ts`. Three remain in the
screen folders: `Review/LiveReview.atoms.ts` `run` (22/35), `Upload/Upload.atoms.ts:541` (21/19) and
`Items/ItemEditor.component.tsx` `ItemEditor` (6/13). `fallow dupes` prints 0 clone groups (20 traced entries).

| Package | Over the limits |
| --- | --- |
| @beep/repo-cli | 72 |
| @inventory/catalog-domain | 23 |
| @inventory/scratchpad | 22 |
| @inventory/app | 15 |
| @inventory/catalog-web | 13 |
| @inventory/review | 10 |
| @beep/app-map | 7 |
| @inventory/ui, @inventory/ontology, @inventory/access-web, @beep/xlsx, @beep/agent-record | 5 each |
| @inventory/access-host, @beep/csv | 4 each |
| @beep/agent-record-ingest | 3 |
| @beep/utils | 2 |
| @inventory/taxonomy, @inventory/patches, @inventory/catalog-host, @beep/locale | 1 each |

Step 6 stays doing: the 204 are the next rounds.
