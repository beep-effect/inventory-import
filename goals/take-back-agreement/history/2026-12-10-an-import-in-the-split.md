---
type: History
title: An import in the split, and what each action does to it
description: "Step 1 of take-back-agreement: a take-back hung up mid-walk on three fresh Dev stacks, then reopen, confirm again, import the same file again, take back again and an item edit, each seen on screen and read from D1; and where the request waits for the walk."
---

# An import in the split, and what each action does to it

Step 1 of the [plan](../PLAN.md). On 2026-12-10 from 22:32 to 22:41 UTC, in a worktree of `main` at `6fd3a4c64`,
on the Dev stack (`bun run beep infra dev`, `.alchemy/local` removed before each of the three starts). Each run
imported the sample with `bun run beep app journey import-sample` (155 items in, the journey's own check passing),
then put the import into the split as trial 4's run E2 did
([report 05](../../../explorations/verification-ladder/research/05-trial-4-a-take-back-stopped-midway.md)): the
take-back sent as `POST /api/v1/imports/<id>/take-back` from the signed-in headless browser's own request context, with
a client timeout of 1.5 s, so the client hung up mid-walk. A `sqlite3` loop read `itemRow` (the model's rows, kept in
D1) and `item` every 100 ms. Times are UTC. Nothing in the code was changed; no stored row was edited by hand.

## The split

In all three runs the walk went on after the hang-up and finished: `itemRow` went 155, 91, 27, 0 in about four
seconds, while `item` stayed at 155. Read after each split:

`item=155 itemRow=0 batchTakenBack=0 draft=Imported outcomes=Created:155,NotImported:45 activity=Uploaded:1`

The stack's log has no line for the press: no warning, no failure. Activity has no take-back line and no failure line.

**What the Result step shows in the split** (looked at in the headless browser; screenshots in `.scratch/shots/`,
not committed). The heading reads "Imported items_messy.csv" and **Take back this import** is offered, read from D1.
The counts under it read "Taken back 155 · Not imported 45 · Imported 0 · Already there 0 · All 200" and "Not
imported 45 + Taken back 155 = 200 rows in items_messy.csv", read from the model's rows. The screen contradicts
itself; it does not say that a take-back failed. Trial 4 had read only the heading.

## The five actions

| Action | Run | Seen on screen | Read from D1 after |
| --- | --- | --- | --- |
| Reopen ("Fix 45 not imported" on the Result step) | A, 22:36 | Accepted. Review: Needs a decision 24 · Cannot import 21 · Ready 0 · Already there 155 · All 200, "No items ready yet". Items: 155 items. Activity, Events: "Reopened an import · items_messy.csv: to review again after it was taken back", where no take-back line exists. Activity, Imports: "Opened again", 155 items | `item=155 itemRow=0 draft=Open activity=ReopenedAfterTakeBack:1,Uploaded:1` |
| Confirm again (after the reopen) | A, 22:38 | Not reachable: the review offers no import button, since every row that could load is counted Already there. Accepting the "SKU 2" fix ("2 fixes accepted") left Ready at 0 | Unchanged |
| Import the same file again ("Use items_messy.csv", a new import) | B, 22:38 | Review: Needs a decision 24 · Cannot import 21 · Ready 0 · Already there 155: "200 won't be imported: … Already there 155". True of D1, which still stores the 155 | A second draft, `Open`; nothing written |
| Take back again (the Result step's button) | B, 22:39 | Dialog: "This removes the 155 items that items_messy.csv created", **Take back 155 items**. Pressed: 2.1 s to "Took back items_messy.csv · removed 155 items", "Then: Took back 155 items", status "Took back 155 items from items_messy.csv". The open re-import's review then read Ready 155, "155 to import: Stock value $40,259,038.27 …" | `item=0 itemRow=0 batchTakenBack=1 draft=TakenBack outcomes=TakenBack:155 activity=TookBack:1`. Log: "The catalog's model and D1 disagree: D1's write goes ahead {d1:{kept:0,keptReplaced:0}, model:{status:TakenBack,inForce:0,replaced:0}}" |
| Edit an item (Items, Brass Washer M6, Qty on hand 2455 to 2400, Save), then take back | C, 22:40 | The editor said "An item you change stays if its import is taken back." Saved: "Saved AAT-7076", the row reads 2,400 BX. The Result step then read "One item changed after this import … keeps this one: AAT-7076 Brass Washer M6"; dialog **Take back 154 items**. Pressed: "Took back items_messy.csv · removed 154 items", "Kept 1 item that was changed after the import", "Then: Took back 154 items, kept 1"; but the counts still read "Taken back 155 … Not imported 45 + Taken back 155 = 200" | After the edit: `activity=ItemEdited:1`, `itemRow=0` (no refusal, no warning). After the take-back: `item=1` (AAT-7076, quantity 2400) `itemRow=0 batchTakenBack=1 draft=TakenBack outcomes=Created:1,TakenBack:154`. Log: the same disagreement line with `d1:{kept:1}` |

## What this shows

1. **Take back again mends the split**, as trial 4 found, and says so on screen; the press D1 runs is whole. It is
   the only action that does. Nothing tells the person to press it: the heading says the import is in.
2. **Reopen makes it worse.** It is accepted, writes a line that the import was taken back when D1 holds no
   take-back, and leaves 155 items stored whose import is open again. The review then counts the import's own rows
   as Already there, so it cannot be confirmed again. Whether a take-back can still be reached from the reopened
   import was not looked at.
3. **A second import of the file is held off truthfully** (Already there 155, nothing to confirm), and reads Ready 155
   once the take-back is pressed again.
4. **An item edit in the split goes through to D1 but not to the model**: the model's walk had already removed the
   item, so after the take-back D1 keeps AAT-7076 and the model holds no row for it. That disagreement outlasts the
   take-back; this goal's mend has to cover a kept item as well as the import.
5. **The Result step's counts come from the model and its heading from D1**: in the split, and after a take-back
   that kept an item, the two disagree on the same screen.

## Where the request waits for the walk

The take-back request goes, in order:

1. `takeBack` in `packages/catalog/domain/src/Import/Imports.handler.ts`, line 1508, sends the take-back to the model
   (`ImportCommands.takeBack`), and only after it returns runs D1's batch at line 1543.
2. `ImportCommands.takeBack` in `apps/inventory/src/server/Models.service.ts` (from line 900) sends `TakeBackImport`
   and then, at line 932, `settled`: the query `ImportReview` with the command's receipt as `atLeast` (line 745).
3. `ImportReview` waits for `DraftRows` (`waitsFor: [DraftRows]`, `packages/catalog/domain/src/Draft/ImportReview.query.ts`
   line 263). The library runs that wait before the query's handler (`Query.host`,
   `node_modules/@alchemy.run/domain/src/Query.ts` line 532, 2.0.0-beta.88) until `DraftRows`' checkpoint for the
   import has reached the command's event (`projectionProgress`, `Model.ts` line 2468).

The request is held at step 2's `settled`: trial 4's run E1 killed the model's Worker mid-walk and the site logged
"The import's rows did not catch up with its command" at that moment, which only that wait logs. The walk itself is
started without waiting (`TakeBackItemsOnTakenBack.policy.ts` line 49; the engine's `start` in
`node_modules/alchemy/src/Workers/DurableObjectEngine.ts` commits the run and schedules it, then returns). **Not
traced:** why `DraftRows`' checkpoint for the import stays behind the walk's events. `DraftRows` handles
`ImportTakenBack` itself, and the walk's per-item events go to `ItemRows`, so the wait should not cover the walk. It
does, on every run. The checkpoint sits in the projection's Durable Object storage as serialized values; the
telemetry collector would show the spans (`Domain.caughtUp DraftRows`) but did not start on this machine (its HTTPS
route was held by another checkout). This is left for step 3, where the build has to choose between not waiting and
mending after a hang-up.

## Not checked

- On the preview: whether a dropped connection cancels the handler on deployed Workers as it does in workerd here.
- The app's own button: it sends its press with `outlivesThePage`, so only a dropped connection, not a closed tab,
  makes the split. Not tried here.
- A kept item's later edits, and a take-back of an import that replaced stored items (`keptReplaced`), in the split.
