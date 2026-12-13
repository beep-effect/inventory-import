---
type: History
title: "Step 3: the journeys take a preview"
description: "journey import-sample and journey take-back gain --preview; take-back --cut-off --preview passed on pull request 1761's preview, and two of four runs there caught the walk mid-way."
---

# Step 3: the journeys take a preview

## What changed

- `journey import-sample` and `journey take-back` take `--preview`. It reads the agents' client id and secret and
  the previews' test-account password from the environment, which `op run` fills from the owner's references file.
  It refuses an origin that is not `https://`, so neither the token nor the password goes in clear.
- `AccessRoute.task.ts` sets the token's two headers on the browser context. A route cannot add headers to a
  WebSocket, and Access sets no cookie for a service token (seen: the token's 200 answer sets none). Without the
  headers on the context, the live model's WebSocket was refused, and the Result step's Take back stayed on "Checking
  whether this import can be taken back." Every request and WebSocket to another host is refused before it is sent,
  so the headers reach the preview only. The file is a `promiseEntryPoints` entry of `laws promises`, as the app
  map's Playwright route handlers are.
- The first page signs in as `dana@example-works.test` with the previews' password and waits until the form is gone.
- The take-back's direct requests (`--cut-off`) carry the headers too.
- A reloaded Result step is waited for (60 s) before its heading is read: on a deployed preview it took longer than a
  read's own 30 s wait.
- The GitHub stack was not applied and was not needed
  ([decision](../decisions/2026-12-13-the-github-stack-apply-is-held-for-benjamin.md)).

## The proof

Pull request 1761's preview, `https://inventory-website-pr-1761-4inr4qpljfrwifio.elpresidank.workers.dev`, deployed
by CI at `7ed41443a`, run from this branch's working tree on 2026-12-13 at 04:29 local time (10:29 UTC):

    op run --env-file <the owner's op.env.local> -- \
      bun run beep app journey take-back --origin <the preview> --cut-off --preview --evidence .scratch/shots/preview-1761/take-back-1

The record (`record.txt` in that folder, the address in its `record.json`):

    Review: 200 rows read · 20 values fixed automatically · "Internal Notes" is not imported (20 rows have a value)
    Review, Show: Needs a decision 24 · Cannot import 21 · Ready 155 · All 200
    Confirm: Import 155 items
    Result, Rows to show: Not imported 45 · Imported 155 · Already there 0 · All 200
    Items, before: 155 items
    Take back: Take back 155 items
    Cut off: 3000 ms: cut off, then reload 1 read "Imported items_messy.csv"
    Cut off: 3000 ms: cut off, then reload 2 read "Took back items_messy.csv"
    Result, notice: The take-back of items_messy.csv was interrupted and has now finished: removed 155 items.
    Items, after: 0 items
    Activity: Finished a take-back that was interrupted Dana Whitfield items_messy.csv: removed 155 items Dec 13, 4:29 AM
    take-back PASS

## What else was seen, and not proved

- **The preview is not fresh between runs.** Its D1 database and model persist for the pull request's life. The first
  run stopped at the disabled Take back (the WebSocket above) with its import confirmed, so the next run read every
  row as Already there. That import was taken back through the app's own API (`POST /api/v1/imports/<id>/take-back`,
  signed in as Dana, the same request the Result step sends), never by editing rows. Each later run ended with its
  import taken back, so the next one started from no items.
- **The cut is timing-dependent on a deployed Worker.** Five runs reached the cut. One timed out reading the reloaded
  heading, which the 60 s wait above fixes. Of the other four, two found the walk interrupted and finished on reload
  (one of them with debugging screenshots added, not kept). Two found the
  take-back already finished at the first reload, so no notice was shown, and the journey failed on that. Whether a
  deployed Worker cancels a handler whose client hung up is the open question
  [whether deployed Workers cancel a dropped handler](../../../explorations/verification-ladder/decisions/2026-12-13-the-deployed-workers-question-stays-open.md);
  these runs suggest that it sometimes runs on.
- **Activity can match an earlier run's row** on a reused preview. Its check looks for the first row with the
  interrupted-take-back words, which an earlier run also wrote. The passing run's row carries its own time (4:29),
  which the record shows.
