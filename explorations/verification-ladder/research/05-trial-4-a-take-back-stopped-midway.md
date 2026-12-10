---
type: Research
title: "Trial 4: a take-back stopped midway"
description: "A take-back stopped three ways on the Dev stack's real Workers (the model Worker killed mid-walk, the request hung up mid-walk, a stop inside D1's write): D1's write stayed whole every time and a second press finished it; a planted split of that write left 155 items behind with the take-back recorded and could not be repaired. A hang-up leaves the model taken back and D1 imported with no line said. New take-back journey kept; no goal for atomicity."
---

# Trial 4: a take-back stopped midway

Run on 2026-12-10 between 07:00Z and 07:22Z on DankStation, in the worktree `.claude/worktrees/ladder-trial-4` on
branch `verification-ladder/trial-4` from `origin/main` at `243c19a9d`, on the Dev stack (`bun run beep infra dev`,
Alchemy's local providers, workerd). Everything below was run and read there, unless it says "not verified". Times
are UTC from `date -u`; the stack's log prints local time (UTC−6), quoted as it printed it.

## What was asked

Benjamin chose a fourth trial ([decision](../decisions/2026-12-10-a-fourth-trial-stops-a-take-back-midway.md)):
start a take-back on a stack holding a confirmed import, stop it partway, read what is stored, and see whether a stop
can leave half an import behind or a take-back recorded before its walk finished. The trial counts only when a planted
break that makes the take-back non-atomic is seen failing and the code as it is passing. With it, the take-back
journey ([decision](../decisions/2026-12-10-the-take-back-journey-is-written-in-the-fourth-trial.md)). The census
named `abortAllDurableObjects` mid-walk as the method; this repository has no `cloudflare:test`, so the trial used
what the Dev stack already runs.

## How a take-back executes

Two writers, in one request (`takeBack` in `packages/catalog/domain/src/Import/Imports.handler.ts`):

1. **Reads.** D1's take-back state (the confirms in force) and, where the server runs the catalog's model, D1's
   counts of changed items.
2. **The model first.** `ImportCommands.takeBack` (`apps/inventory/src/server/Models.service.ts`) sends
   `TakeBackImport` to the model Worker over its service binding. The Import aggregate records `ImportTakenBack` in
   its Durable Object. The policy `TakeBackItemsOnTakenBack` starts the saga `TakeBackItems`, which walks the model's
   items in durable steps of 64 (`RemoveItem` to each Item, then a wait until `ItemRows` has written them), then sends
   `MarkItemsTakenBack`. The site then waits for the import's rows to catch up (`settled`); a failure of that wait is
   logged and the request goes on. A refusal `NotImported` (the model already took it back) also goes on.
3. **D1, one batch.** `imports.takeBack` (`packages/catalog/host/src/internal/importTakeBack.ts`) runs one D1 batch:
   mark the confirms in force, put back replaced items (one pass per confirm), count, write the Activity line
   `TookBack`, mark the outcome rows `TakenBack`, delete the items still at revision 1, settle the draft to
   `TakenBack`. Every later statement acts only on the confirms the first marked, so a second press writes nothing.
   D1 runs a batch as one transaction.

What a person sees (the Items page, the Result step, Activity) is read from D1's tables. The model's `itemRow` table
(also on D1) is what the model's next walk reads. So: D1's write is one atomic batch; the non-atomic parts are the
model's walk (many durable steps) and the gap between the model's write and D1's.

**Measured, on the first run (07:07Z):** the model's walk took `itemRow` from 155 to 91, 27 and 0 between 07:07:18.9
and 07:07:27.6, and D1's batch landed at 07:07:27.697, 0.1 s after the walk ended. The request holds open for the
whole walk, about 5 seconds for 155 items, so a stop in that window lands between the model's write and D1's. Why
`settled` waits for the walk was not traced to a line of code: observed, not explained.

## The method

No new hook in any production path. Three stops, each on a fresh Dev stack (data under `.alchemy/local` removed before
each launch) after `import-sample` imported the sample (155 items):

- **E1, the model Worker's process killed mid-walk.** The take-back pressed over HTTP (`curl`, signed in as Dana with
  the stack's local test password); `sqlite3` read `itemRow` every 50 ms from the stack's D1 file; at the first count
  strictly between 0 and 155, `kill -9` on the workerd process holding the model's `Catalog.Domain` storage (only this
  worktree's; another worktree's stack was running and was not touched).
- **E2, the request hung up mid-walk.** The same press; at the same moment, `kill -9` on `curl` instead: the client
  hangs up. (The app's own button sends its press with `outlivesThePage`, so closing the tab does not hang up; a
  dropped connection does.)
- **E3, a stop inside D1's write.** A trigger planted in the running stack's D1 file before the press:
  `CREATE TRIGGER trial4_stop BEFORE DELETE ON item BEGIN SELECT RAISE(ABORT, 'trial-4: stopped …'); END;`. Only the
  take-back deletes from `item`, so the stop lands at its second-to-last statement, after the confirms are marked and
  the Activity line is written. A kill cannot be timed inside a batch that takes milliseconds; a statement that refuses
  stands in for it, since D1 rolls a batch back either way. The take-back was pressed by the new journey, then the
  trigger dropped and the take-back pressed again.

After each stop, one `sqlite3` read of what is stored, with a verdict: **WHOLE (nothing taken back)** is 155 items, no
confirm marked, no `TookBack` line, no outcome `TakenBack`, the draft `Imported`; **WHOLE (taken back)** is 0 items, the
confirm marked, one `TookBack` line, 155 outcomes `TakenBack`, the draft `TakenBack`; anything else is **HALF**. The
read also prints `itemRow` (the model's rows) and the count of failure lines.

## What was seen

| Run | Stop | Read right after | Read after | Second press |
| --- | --- | --- | --- | --- |
| E1 | 07:10:42.332, `itemRow=91`: model Worker killed | `item=155 itemRow=91 … verdict=WHOLE (nothing taken back)` | 07:11:02: `item=0 itemRow=0 batchTakenBack=1 tookBackLines=1 outcomesTakenBack=155 draft=TakenBack verdict=WHOLE (taken back)` | Not needed |
| E2 | 07:12:42.501, `itemRow=91`: client hung up | `item=155 itemRow=91 … verdict=WHOLE (nothing taken back)` | 07:12:47 to 07:12:57: `item=155 itemRow=0 batchTakenBack=0 tookBackLines=0 failedLines=0 … draft=Imported verdict=WHOLE (nothing taken back)` | 07:13:51 from the Result step: `verdict=WHOLE (taken back)` |
| E3, code as it is | Trigger | `item=155 itemRow=0 batchTakenBack=0 tookBackLines=0 failedLines=1 … draft=Imported verdict=WHOLE (nothing taken back)` | Same | 07:16:29, HTTP 200: `verdict=WHOLE (taken back)` |

**E1.** The stack's log: at 01:10:42.343 `The import's rows did not catch up with its command`, at 01:10:42.353
`Took back the import` (D1's batch), at 01:10:42.594 `The Workers runtime for "inventory-modelworker-dev-…" exited
unexpectedly (exit code null, signal SIGKILL); starting a replacement on the same ports.` The press answered
`HTTP 200 after 6.609232s`. The replacement Worker found the walk in its Durable Object storage and finished it:
`itemRow` reached 0. A reopen afterwards was accepted (HTTP 200, draft `Open`), where an unfinished walk is refused
"still being taken back", so the walk was recorded.

**E2.** The site's log has no line at all for the hung-up press: no span, no warning, no failure line. The model took
the import back and walked every item (`itemRow=0`); D1 still held all 155 items as imported. At 07:13:48 the Result
step (looked at in the headless browser) read "Imported items_messy.csv" with **Take back this import** enabled; its
confirm read "Take back 155 items". Pressed, the heading read "Took back items_messy.csv", "removed 155 items", and
the log said `The catalog's model and D1 disagree: D1's write goes ahead {"d1":{"kept":0,"keptReplaced":0},
"model":{"status":"TakenBack","inForce":0,"replaced":0}}` (screenshots `e2/11-result.png`, `e2/12-took-back-on-retry.png`).

**E3 as is.** The journey (below) read: `Result: Imported items_messy.csv · …`, `Items, after: 155 items`, no
take-back line, and failed naming four pages. Activity held a `TakeBackFailed` line. Here too the model walked every
item before D1 refused (`itemRow=0`).

## The planted break and how it failed

The break splits D1's one batch in two, uncommitted, in `importTakeBack.ts`:

```diff
         markOutcomes(scope),
-        markReplacedOutcomes(scope),
-        removeItems(scope),
-        settleDraft(scope)
+        markReplacedOutcomes(scope)
       ])
+      yield* batch([removeItems(scope), settleDraft(scope)])
```

On a fresh stack with the same trigger (07:16:54 to 07:18:35), the journey printed
`Activity: Took back an import Dana Whitfield items_messy.csv: removed 155 items Dec 10, 1:17 AM` beside
`Items, after: 155 items`, and ended `take-back FAIL  3 things disagree between the import, the take-back and what is
stored`. What was stored:

```
item=155 itemRow=0 batchTakenBack=1 tookBackLines=1 failedLines=0 outcomesTakenBack=155 draft=Imported  verdict=HALF
```

The take-back is recorded, the outcomes say taken back, and every item is still there. With the trigger dropped, a
second press (07:18:42, HTTP 200) changed nothing: the view said `confirms in force: [] removable: 0`, so nothing was
left for a take-back to act on and the 155 items stay for good. No failure line was written either: the handler writes
one only while no confirm is marked with the press.

## The restore and how it passed

`git checkout --` of the file, a fresh stack, the same trigger (07:19:03 to 07:20:58):
`verdict=WHOLE (nothing taken back)` with one failure line; the trigger dropped and pressed again (07:20:58, HTTP 200):
`verdict=WHOLE (taken back)`. E3 on the code as it is, before the break, read the same.

## The take-back journey

`bun run beep app journey take-back --origin <origin>` (`apps/inventory/cli/src/commands/Journey/TakeBack.command.ts`,
`TakeBack.rules.ts`, `apps/inventory/cli/test/TakeBack.test.ts`): it imports the sample as `import-sample` does, reads
the Items page, presses **Take back this import** and its confirm, reads the Result step, then the Items page again and
Activity's **Events**. It fails when the confirm, the Result step's "removed N" or Activity's "removed N" differ from
what the import created, when the Items page still lists any, or when the heading does not read "Took back
items_messy.csv". A failed take-back does not stop it at the heading: it reads the pages and names each one.

The clean run on a fresh stack, 07:21:13 to 07:22:06 (53 s):

```
Items, before: 155 items
Take back: Take back 155 items
Result: Took back items_messy.csv · Dana Whitfield · Dec 10, 2026, 1:22 AM · removed 155 items
Items, after: 0 items
Activity: Took back an import Dana Whitfield items_messy.csv: removed 155 items Dec 10, 1:22 AM
take-back PASS  took back 155 items: the Items page lists none of them, and the Result step and Activity record the take-back
```

Read on the screenshots: `08-items-after.png` shows "0 items" and "No items yet. Import a file to create them.";
`09-activity.png` shows the Events table with "Took back an import, Dana Whitfield, items_messy.csv: removed 155 items".
Stored after it: `verdict=WHOLE (taken back)`. The skill's feature map points "Take back an import" to it.

The two journeys share their browser start (`opened`) and their judging (`judged`) in `ImportSample.command.ts`, so the
new one copies none of `import-sample`'s lines. After that change, each was run again on its own fresh stack: `take-back`
at 07:34 read the same lines and passed, and `import-sample` at 07:35 passed ("confirmed 155, the Result step agrees,
and its counts add up to the 200 rows read").

## Real defects

1. **`import-sample` no longer read the Review's counts on `main`.** The ui-sdk migration (`5380da74d`) made the
   Review's **Show** a group of buttons, not radios; the journey read nothing Ready and stopped with "this app has
   imported items_messy.csv before" on a fresh stack (07:00:45). Fixed here: it reads
   `getByRole("group", { name: "Show" })`'s buttons, and passed after (07:03:05). CI's journeys did not catch it: not
   verified whether CI runs `import-sample` at all.
2. **A hung-up take-back leaves the two writers disagreeing, silently.** Not half an import in D1, which stayed whole
   in every run. But after E2 the model held the import taken back, its walk done and its `itemRow` empty, while D1 held
   155 items imported, with nothing in Activity or the logs. Only a second press brings them together, and the Result
   step does offer it. E3 showed the same split when D1 refused, with a failure line. Not tried: what a reopen, a
   second confirm or another import of the same file does in that state, and how long a deployed request holds for the
   walk.

## Cost and limits

- About an hour and a half, thirteen stack launches (the first read "Done: 10 succeeded (6.3s)"), runs of 1 to 2 minutes, one headless browser at a time.
- The stop inside D1's write is a refusing statement placed in the database file, not a kill: it shows that a stop at
  that statement rolls the batch back, and that a split batch leaves half. A kill landing inside the batch was not
  timed and is not verified.
- E1 and E2 each stopped once, at one point of the walk (`itemRow=91`, after its first piece). Other points, a stop
  of D1's own process, and a stop during a confirm's write were not tried.
- The model Worker was killed alone; the site Worker and D1's storage host were not. On deployed Workers, whether a
  hang-up cancels the handler the way local workerd did is not verified.
- The reads are ad hoc `sqlite3` lines against `.alchemy/local`, kept in the session's scratch space, not a command of
  the repository: a goal would make them one.

## Recommendation

**No goal for the take-back's atomicity.** D1's batch held in all three stops, the walk resumed after its Worker was
killed, and a second press finished every stopped take-back. The planted split, which no existing test is known to
catch (not verified against the suite), is caught by one stop placed inside the write. The cheapest lasting form is a
slow test beside `TakeBack.slow.test.ts` that plants the same refusing trigger on its workerd D1 and reads the five
counts. It needs no goal; it is a step for whichever goal next changes `importTakeBack.ts`.

**Keep the take-back journey** with the skill, as built.

**The silent disagreement after a hang-up** (defect 2) is a question for Benjamin, not for this packet: a goal would
have to show what a person can do to an import the model holds taken back and D1 holds imported, before deciding
whether the site should say a failed press, or the model's take-back should wait for D1's.
