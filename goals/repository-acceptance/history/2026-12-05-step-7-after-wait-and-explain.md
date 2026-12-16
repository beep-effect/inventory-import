---
type: History
title: Step 7 staging receipt after the wait-and-explain change
description: Exact revision, fresh-clone results, import reconciliation and the Result screen's disabled Take back action.
---

# Step 7 staging receipt after the wait-and-explain change

The rerun used main at `ead92516456581a30a29d8a30565420e6ac8b90d`, the merge of
[#1219](https://github.com/beep-effect/inventory-import/pull/1219). **The import reconciled. Take back remained disabled,
so the inventory baseline was not restored.** No Take back request was sent and there is no refusal status or body.
Step 7 remains open for independent release-confidence re-rating.

## Revision, deployment and the served app

[Main CI run 47499433263](https://github.com/beep-effect/inventory-import/actions/runs/47499433263) was a successful
push run on the full candidate SHA. All 15 jobs passed, including the [aggregate check](https://github.com/beep-effect/inventory-import/actions/runs/47499433263/job/145613805757),
the [catalog screens](https://github.com/beep-effect/inventory-import/actions/runs/47499433263/job/145609893094)
and the [root laws](https://github.com/beep-effect/inventory-import/actions/runs/47499433263/job/145609893191).
The root job held 2,007 documents to OKF and 2,001 typed documents to their schemas.

The [Staging job](https://github.com/beep-effect/inventory-import/actions/runs/47501480270/job/145616275255)
checked out `ead925164` and passed the full SHA to `ci staging-turn` as `CHECKED`. Its **Deploy staging** step
ran from 09:00:13 to 09:00:35 UTC and succeeded. The log reports `[Website] updated`, `[ModelWorker] noop` and
`Done: 1 succeeded`. The earlier staging job [145610264788](https://github.com/beep-effect/inventory-import/actions/runs/47499557093/job/145610264788)
checked `f74d5dfe7`, a predecessor without the fix, even though its surrounding deployment record named
`ead925164`. The rerun waited for the later executed deploy.

At 09:01:11 UTC the staging origin returned `/assets/index-CIxYa0nM.js`, which references
`ResultStep.screen-CV5HbXnF.js` and `ReviewScreen.catalog-CQKkTJCY.js`. The browser reloaded that entry.
The catalog contained the wait-and-explain sentence, which the previously served catalog lacked. A second
read at 09:03:44 returned the same entry and both chunk hashes. The Deploy run list had no newer run across
the journey. The Result chunk SHA-256 was
`3f1f456b0241b3a94e9d63cd4744741dd731b1f9ebe501a05b0ec37dca3ff7b4`; the catalog chunk SHA-256 was
`f5ff28714531ad43e6b5eaca73f5c4c763cf2090f8df018c64faf359ddfe830c`.

## Fresh-clone quick start

A fresh detached clone at the same SHA used Bun 1.4.4 and Node v22.23.4. The frozen install installed 601
packages. `bun run dev` applied 24 local migrations, reported test accounts ready and served the Website
at localhost:1337 and ModelWorker at localhost:1338. The stack reported `Done: 8 succeeded (5.9s)`.

The browser opened as Dana Whitfield, Admin of Example Works (test). **Use items_messy.csv** yielded
200 rows read, 20 values fixed automatically, Needs a decision 24, Cannot import 21, Ready 155 and All 200.
**20 auto-fixed** opened a view with 17 items. The clean sample yielded 25 rows, Needs a decision 0,
Ready 25 and All 25. The quick-start server was stopped after those observations.

## One staging import in Acceptance (test)

The session endpoint returned HTTP 200 and Ready. It identified Acceptance Admin with the admin role and
only Acceptance (test). The independent unpaged `GET /api/v1/items` at 09:01:14 returned HTTP 200 and zero
items. The staging sample bytes matched the candidate's unchanged CSV, SHA-256
`b00a9ea40c80cd4cf078a2e8f89c927ae267edda4e0686d6cd0092dbefa1965e`, with 200 data rows and 192 distinct
nonblank case-insensitive SKUs.

The browser pressed **Use items_messy.csv**, **Import 155, skip 45**, then **Import 155 items** without changing
any choices. The confirmation dialog accounted for 24 needing a decision and 21 that could not import.
For import `73e71670-4eef-4894-8b96-ab6dc07fe97d`, the only commit POST returned HTTP 200. Its Result read
Imported 155, Not imported 45, Already there 0 and All 200. The Result also reported 20 values fixed in 17 rows.

The independent inventory read at 09:02:25 returned HTTP 200 and 155 records with distinct IDs. All 200
source records had one Result outcome by CSV record number. All 45 excluded records had a reason and matched
their source SKU and name. The stored SKU/name multiset had zero missing and zero extra pairs against both
the other 155 source records and the 155 created Result rows. The comparison preserved repeated pairs.

## First enabled Take back and final inventory

Chromium began waiting for the exact **Take back this import** button when the confirm was sent. It would
click once as soon as the browser found the button enabled. At 09:02:25 the button appeared disabled beside
“Checking whether this import can be taken back.” It remained disabled throughout the 90-second
locator wait and still showed the same message at 09:04:23. The captured network actions contain one commit
POST and zero take-back POSTs. There was no first-request status, response body or retry.

At 09:03:44 the independent final inventory read returned HTTP 200 and the same 155 full item records as the
post-confirm read. Compared with the empty baseline there were zero missing IDs, 155 extra IDs and zero changed
values. The 155 test items remain in Acceptance (test).

## Code finding for the independent reviewer

The Result reads a streaming atom through
[`watchOne`](../../../packages/client/src/Model.atoms.ts), which uses `apiRuntime.atom(open(who))`.
The installed Effect 4.2.0 streams implementation emits each successful value with `waiting: true` while
the stream stays open (`effect/src/reactivity/Atom.ts`, `makeStream`). The
[`takeBackAvailability`](../../../packages/catalog/web/src/Result/ResultStep.rules.ts) gate returns
`Checking` for that flag before it reads a successful snapshot. This explains how an open watch can hold
the Result at “Checking” even while it supplies snapshots. This rerun recorded socket opens and the UI status.
It did not capture the model state inside the individual WebSocket frames.
