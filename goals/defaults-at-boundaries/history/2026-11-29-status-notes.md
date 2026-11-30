---
type: History
title: "Status notes moved out of the plan's table"
description: What each longer status cell of PLAN.md said before it became one word, word for word.
from: goals/defaults-at-boundaries
---

# Status notes, 2026-11-29

Since 2026-11-29 a status cell of a plan is one word (`todo`, `doing`, `done` or `dropped`), by [the
decision](../../../explorations/merge-conflicts/decisions/2026-11-29-plan-status-four-words.md). Each cell of
[PLAN.md](../PLAN.md) that said more is here word for word, under the first cell of its row, with the word the cell
has now. "Below" and a quoted heading in a note mean PLAN.md. Only a link's path is changed, to read from this folder.

## 1

Now `done`. It said:

> done: `skuKey` in its own exempt file, `Item/SkuKey.rules.ts` (SPEC, question 3)

## 2

Now `done`. It said:

> done: no line of the baseline names it. The text a file cell gives the review is read in
> `Review/CellRules.rules.ts`; it and five files that compare words are exempt for clean-ups only (SPEC, questions 1,
> 2 and 4)

## 3

Now `done`. It said:

> done: the number filters' trim is `TypedNumberText`'s, a contract schema

## 4

Now `done`. It said:

> done: `backend.md` has the boundary shape from `ImportStore.adapter.ts`; the README has the paths that stand in

## 5

Now `done`. It said:

> done: items 1 to 3 counted (a test's branch on an Option, Result or Exit; a literal `onNone`; an unwrapped
> `optionalKey`). The 74 places they named in the pilot packages and the ontology's tests are cleared but for
> `Cell.shown` and `Cell.formula`. Decided 2026-11-25 and in a second lane: `onNone` narrowed to data stand-ins,
> `getOrThrow` and `runSync` counted, `Spreadsheet.rules.ts` exempt for absence

## 6

Now `done`. It said:

> done in two rounds: the first cleared the law with `Result.getOrThrow` decodes and was refused. Left as on main: the
> session hook's null context and `undefined` result in `internal/authOptions.ts` (2 places, Better Auth's own API; an
> exemption candidate for row 15)

## 7

Now `done`. It said:

> done in two rounds: a model policy and a script's options are stated by every caller; no line of the baseline names
> them

## 8

Now `done` (it read `doing` from the one-word change until the correction below). It said:

> partly, in two lanes: 88 places cleared, 81 exempt in eleven files that read bytes and markup (decided 2026-11-26),
> 17 left in the two codecs and the xlsx schema files (sheet and column names compared without case; a codec's own
> cell reading)

## 9

Now `done` (it read `doing` from the one-word change until the correction below). It said:

> partly, in four lanes (the fourth made a row's cells total; 110 places left, see the evidence below): the region's
> optional data are Options from `ReviewRow` to the last step of each screen (321 of 474 source places), the tests
> narrow with asserts (74 of 94), and the browser's reads are in `internal/browser.ts` (exempt for absence, decided
> 2026-11-26). Left: about 120 in source, most in `internal/ReviewGrid.tsx` (50) and `ReviewRegion.atoms.ts` (19):
> sparse cell lookups (`view.cells[id] ?? ""`), counters, and a component's own optional props, which stay counted
> (decided 2026-11-26); 20 in two test fixtures the gallery imports, which cannot use the test asserts

## 10

Now `done` (it read `doing` from the one-word change until the correction below). It said:

> partly, in three lanes: every caller states its reactivity keys, `keep`, toast lead and `sayError` fields; the
> browser's reads are in `client/src/Storage.browser.ts` and `ui/src/internal/browser.ts` (exempt for absence). Left:
> about 55, named in VERDICTS: `Effect.runSync` in `Json.codec.ts` and `Api.atoms.ts`, `ListTable`'s facet counts and
> search clean-ups, `SayError`'s path wording, and components' own optional props

## 11

Now `done`. It said:

> done but for 19 places in its tests and two in source: 292 of 324 source places cleared, the editor is Closed or
> Open, worker messages cross encoded; five files that show or repair a reviewed cell are exempt for clean-ups and
> `internal/browser.ts` for absence (decided 2026-11-26). Left in source: the table hook's page count before the first
> read (`ItemsPage.screen.tsx`) and a ReactNode check in `ImportPage.screen.tsx`

## 12

Now `done`. It said:

> done: no line of the baseline names it but the two exempt edges (`Session.atoms.ts`, `internal/authClient.ts`: the
> browser's and Better Auth's own APIs, decided 2026-11-26). The slug of a new organization is a schema's
> (`OrganizationSlugStem`), compared with the old helper on five names; not seen on screen, since sign-up is closed in
> development

## 13

Now `done` (it read `doing` from the one-word change until the correction below). It said:

> partly: tests 95 to 4 (a first round that read `.valueOrUndefined` was refused and redone; the law now counts it),
> source 51 to 18. Left: the OpenAPI document's JSON (`api/v1/Document.ts`), `SameOrigin`'s header reads, and gallery
> pages

## 14

Now `done`. It said:

> done: 15 places under the new reader, all cleared; the stage plan is unchanged and no alchemy command was run. Two
> `onFailure: () => []` branches stay, which the law does not count

## 15

Now `done`. It said:

> done: the edges are on `exemptions` as Benjamin decided each (2026-11-25, 2026-11-26 twice): the byte readers,
> Better Auth's and the browser's APIs, the reviewed cell's display files, four browser-edge modules. The Items
> example a new feature copies (CLAUDE.md, "Adding a feature") was run through the law: `Item.read.ts`,
> `ItemQuery.command.ts`, `Items.handler.ts`, `ItemStore.adapter.ts` and `ItemEditor.screen.tsx` hold no counted
> place; `ItemsPage.screen.tsx` holds one, the page count the vendored table hook wants before the first read

## Correction, 2026-11-29

Rows 8, 9, 10 and 13 became `doing` when their "partly" cells became one word, but [the close-out
goal](../../defaults-closeout/PLAN.md) had already finished them (pull requests 17 to 22, closed by 25). On `main` at
`4f0fa4f2`, `bun run beep laws defaults` over each row's files reads 0 fallback, 0 absence, 0 unwrap and 0 normalise:
csv 22 files, xlsx 27, vocabulary 10, review 60, client 33, ui 42 (the kit's `components` and `hooks` left out) and
`apps/inventory` 106. Every entry of the law's `exemptions` in those packages carries Benjamin's dated word, and
no new one was added. The cells now read `done`.
