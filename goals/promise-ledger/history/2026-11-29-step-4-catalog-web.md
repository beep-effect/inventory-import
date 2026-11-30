---
type: History
title: "Promise ledger, step 4: catalog/web"
description: What step 4 took off the ledger, the two helpers it added to packages/client, the changes a person may notice when a write is cut off, and what was seen on screen.
from: goals/promise-ledger
---

# Step 4: `packages/catalog/web`

**Taken off: 40 places in 15 files against main. The ledger goes from 137 places in 34 files to 97 in 19.** No file of
`packages/catalog/web/src` is left on it. `test/TabRows.test.ts` keeps 9 places (15 before), its stand-in for
`navigator.locks`, which [the step's decision](../../../explorations/ideal-architecture/decisions/2026-11-29-promise-ledger-step-4-press-and-the-stand-ins.md)
leaves for step 8. `packages/client/test/Connection.atoms.test.ts` keeps its one `fetch` stand-in for the same reason.

## What changed

- **Two helpers in `packages/client/src/Api.atoms.ts`.** `onceEnded(ended)` hands a follow-up how its work ended, an
  interrupt included (`Effect.onExit`), one microtask after it ends, as a Promise's `.then` did, and logs a throw in
  the follow-up at Error. `press({ registry, write, value, ended })` sets the write in the same click, then runs
  `AtomRegistry.getResult(registry, write, { suspendOnWaiting: true })` on the page's runtime and hands the follow-up
  its exit: atom-react's `promiseExit` with the Promise left out. `registryOf` is exported for the screens. Five tests
  in `test/Press.atoms.test.ts`.
- **A call to the API is an Effect** (`Call<Client>`): `makeApi`'s call reads the runtime's context when it runs, and
  `callWrite` keeps its retry round the request alone. `Catalog.runtime.ts` lost `runExit`.
- **The draft** (`Draft.atoms.ts`, `ReviewDraft.atoms.ts`): its follow-ups (`forgetIfRemoved`, the review's Send, Ask
  and Confirm) run on the page's runtime. Send and Confirm go through `onceEnded`. Ask and `forgetIfRemoved` say every
  failure they drop at Debug. A cause is read with `failureOf`, never squashed.
- **The upload** (`Upload.atoms.ts`, 11 places): `discard` returns an Effect ending with whether the server answered.
  A switch of organization during an upload stops the upload and deletes it detached (`Effect.forkDetach`, started at
  once) and joins them, so a switch cut off while it waits stops waiting and the two still finish. Cancel's guard and
  its Cancelling state stay in the press, and its two steps run on the catalog's runtime.
- **The screens' write buttons press**: Match (Match step), the column match and Suggest fixes (Review step), Reopen
  and Take back (Result step), and the table assistant's Ask. Each follow-up (the toast, opening the review, the Taken
  back filter, the assistant's line) gets how its write ended one microtask later, as before. The assistant keeps its
  request mounted with `useAtomMount`.
- **The tests wait on Effects.** ImportPage watches `useAtomMount` with a spy, RemoveImport and RemoveImportAddress
  wait with `Effect.exit(AtomRegistry.getResult(…))`, readInPieces runs on `it.live`, and UploadOwner stands in at
  `@inventory/client/Http`'s `request` instead of `fetch`, so its one place goes too. TabRows' other tab holds its lock
  through `holdLock`, the app's own Web Locks edge.

## What a person may notice

Only when a write is cut off (an interrupt: the tab is closed or the organization switched while it runs):

- A save cut off ends as SaveFailed, where it was refused (SaveRefused).
- A confirm cut off ends as ConfirmFailed, with no toast. It used to toast "Something went wrong".
- A defect that carries no words of its own reads "Something went wrong on our side".

Two quick presses of one write may both read the same run's answer, as they did with `promiseExit`; tying each press
to its own run is a change for later (the decision's first answer).

## Review

A separate Codex reviewer (gpt-6.2-sol) read the branch against main and reported five findings. Three were fixed:

- A delete of an upload that did not go through, on a switch of organization or after a failed upload, was dropped
  with no word (main dropped it too). `discard` now says it at Warning, unless it was only interrupted. Not tested: the
  test's runtimes do not record that fiber's log.
- `UploadOwner` could not tell whether a switch waits for the delete's answer. A new case holds the delete: the switch
  is still waiting, then ends once the delete answers. With the join taken out of `beforeSwitch`, it fails.
- The press tests would pass if a second press took the write's earlier answer. A new case presses a mounted write
  that already holds an answer: the follow-up runs once, with the new answer, after it comes. With `suspendOnWaiting`
  taken out of `press`, it fails.

Two were left:

- The detached stop and delete of a switch belong to no runtime's scope, so disposing the page's runtime would not
  interrupt them (marked plausible by the reviewer). No route of the app disposes that runtime.
- The page-close test does not check `keepalive` on the delete. Main's test did not either; its stand-in moved from
  `fetch` to `@inventory/client/Http`'s `request`.

## Checked

- `check:changed` on each commit. Its only failures were `@beep/repo-cli`'s binary-spawning tests (PrHook, PushHook
  and others) hitting their 30 s timeout at load averages from 100 to 280; this step touches no tooling.
- The catalog/web tests (435) and the client tests (126), `press` and `onceEnded` among them.
- `promises:check`, and the dual, squash, swallow, runs and fn-return checks.

**Seen on screen** (dev server on 5174, Benjamin's yes for this step; headless browser, signed in as Dana Whitfield,
Example Works (test), no AI key):

- Upload, Cancel: pressed "Use items_messy.csv", then Cancel while it read "Reading". The step went back to "Drop a
  file here".
- Upload, a switch of organization: with the network slowed, pressed "Use items_messy.csv" and picked Sample Supply
  Co. (test) while it was on its way. The toast read "items_messy.csv was not uploaded. You changed organization while
  it was on its way. It is kept for the one you chose it in: switch back there and continue it.", the Upload step read
  "Stopped before it was saved. Continue reads it again from this browser.", and the page then opened Sample Supply
  Co. (test), "Importing needs an editor".
- Match: a copy of items_clean.csv with its `sku` heading renamed "stock code" opened the Match step, "13 of 15 fields
  matched" and "Match SKU to a column to review: it is required." Chose "A: stock code" for SKU: it read "14 of 15
  fields matched" and the line about SKU went.
- Review, the column match: the same file's Review, reached before SKU was matched, had a "Match SKU" choice in the
  SKU column's header and 25 rows Cannot import. Chose "stock code (QQZ-9574, GZN-1338, NMN-3238)": the toast "Matching
  stock code" showed, then went, and the counts read Cannot import 0, Ready 25.
- Review, Suggest fixes (items_messy.csv): it read "Suggested 2 names from the description. Left 2 categories for you:
  a rule does not guess a category. Answered by the fixed rules, not a model". With its request answered 503 in the
  browser, the toast read "Something went wrong on our side. No suggestions were made. It may not have gone through."
- Result, Take back: "Take back 25 items" in its dialog. It read "Taking back", then "Took back step4-unmatched.csv ·
  removed 25 items", the toast "Took back 25 items from step4-unmatched.csv", and the "Taken back 25" filter was
  selected.
- Result, Reopen ("Review again"): it read "Opening the review", then opened the Review step of the same file.
- Items, the table assistant: asked "only packaging and sort by name". It answered by the rules, "Applied changes:
  Filtered: Category is packaging, Sorted by Name, A to Z", and the table read "5 of 25 items", its address
  `?sort=name.asc&category=packaging`.

The console showed no error but the 503s forced in the browser.

**Not checked:** a press cut off by an interrupt on screen (the three changes above), and a second quick press of one
button.
