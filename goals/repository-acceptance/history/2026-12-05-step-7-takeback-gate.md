---
type: History
title: Step 7 take-back gate, fresh clone and the held staging deploy
description: The cause of the disabled Take back confirmed in code, the fix on main seen working locally at 56f6dd9ec, and why staging could not be redeployed.
---

# Step 7 take-back gate, fresh clone and the held staging deploy

This follows the [receipt after wait and explain](2026-12-05-step-7-after-wait-and-explain.md), where Take back on
staging stayed disabled beside “Checking whether this import can be taken back” and all 155 items remained. The [independent re-rating](2026-12-05-step-7-independent-rerating.md) kept step 7 open for it.
**The cause is confirmed in code and the fix is on main and seen working at `56f6dd9ec`. Staging was not
redeployed: its deploys are switched off for the account cutover, so the hosted rerun is still open.**

## The cause

- The installed Effect 4.2.0 `makeStream` (`node_modules/effect/src/reactivity/Atom.ts`) sets each pulled value as
  `AsyncResult.success(value, { waiting: true })` and clears `waiting` only when the stream ends. The Result's
  `ImportStatus` watch is a stream that stays open, so every snapshot it delivers says `waiting`.
- At `ead925164`, `takeBackAvailability` began `if (status.waiting || AsyncResult.isInitial(status)) return
  "Checking"`, so it never read a snapshot from the open watch. That is the button seen on staging.
- [#1246](https://github.com/beep-effect/inventory-import/pull/1246), merged as `7c39c817e`, keeps `Checking` only
  for no answer yet and for a failure that is retrying, and reads a successful snapshot's own confirm and write
  markers whatever its `waiting` flag ([the rule](../../../packages/catalog/web/src/Result/ResultStep.rules.ts),
  with its cases in `packages/catalog/web/test/Result/TakeBackAvailability.test.ts`). No other change to the Result's
  take-back code has landed since the staging deploy at `be7b66276`.

## The closing candidate and staging

`56f6dd9ecc68a17e6602a545bd0c980d628c9abc` is the newest main commit whose push CI passed
([run 47546338386](https://github.com/beep-effect/inventory-import/actions/runs/47546338386)). It contains `7c39c817e`.
Every later main commit's CI failed, as of 19:50 UTC.

The last executed **Deploy staging** step ran at 10:20 UTC on `be7b66276`
([job 145637981419](https://github.com/beep-effect/inventory-import/actions/runs/47508449227/job/145637981419)),
which predates #1246. Staging therefore still serves the old rule. The deploy run for `56f6dd9ec` was cancelled in
the `deploy-staging` group at 17:46 UTC. Run again at 19:51 UTC
([job 145805056120](https://github.com/beep-effect/inventory-import/actions/runs/47549772266/job/145805056120)),
it took `CHECKED: 56f6dd9ec…` and stopped at **Require staging cutover**: “Staging is disabled. Verify the isolated
staging cutover before setting STAGING_DEPLOY_ENABLED=true in the staging environment.” The other cancelled run,
rerun too, was `ba43ff368` and printed “Not deploying … a newer commit of main, passed CI already”.

The flag is unset on purpose. The [security audit's staging cutover](../../security-audit/PLAN.md#staging-cutover)
keeps GitHub pointed at the legacy stage with activation off and direct provider writes paused until model
continuity and state adoption are verified. A workstation deploy of the legacy stage would be such a write, so none
was made. The flag and the cutover are not this goal's to change.

At 19:52 UTC, signed in on staging as Acceptance Admin, the session read Ready. The staging entry was
`/assets/index-8ZMs9sJS.js` and the unpaged `GET /api/v1/items` returned HTTP 200 with 155 items, which are the
items left by import `73e71670-4eef-4894-8b96-ab6dc07fe97d`. The acceptance organization's inventory is therefore
not at its empty baseline. Nothing on staging was changed in this session.

## Fresh-clone quick start at `56f6dd9ec`

- A fresh clone of `beep-effect/inventory-import`, detached at `56f6dd9ec`. Through mise: Bun 1.4.4 and Node
  v22.23.4, matching `.bun-version`, `packageManager` and `.tool-versions`. `bun install --frozen-lockfile`
  installed 706 packages in 22.75 s.
- `bun run dev` applied 25 local migrations and readied the test accounts, then stopped at “Trust the local HTTPS
  certificate using docs/local-development.md.” That is the README's one-time certificate step. This guest has no
  sudo, so instead of installing the CA system-wide, its curl was given a bundle with the Portless CA for this run
  only. Then `[ModelWorker] ready at http://localhost:1338`, `Local app: https://inventory-fresh-5aa9x2.localhost:2443`
  and `Done: 9 succeeded (1m 2s)`.
- In headless Chromium on that address, opened signed in on Example Works (test), “Import items” offered “Use
  items_messy.csv” and “Use items_clean.csv”, each with its Download link.
- “Use items_messy.csv” showed “200 rows read · 20 values fixed automatically · “Internal Notes” is not imported (20
  rows have a value)”, with Needs a decision 24, Cannot import 21, Ready 155, All 200 and “Import 155, skip 45”. These
  match the README.
- “Use items_clean.csv”, then Continue on its draft, showed “25 rows read”, Needs a decision 0, Ready 25, All 25 and
  “Import 25 items”.
- `bun run beep docs check`: “docs:check OK 2194 documents held to the schema of their type”. The clone had no
  changes afterwards.

## The fixed gate, seen locally at `56f6dd9ec`

This was seen in the same clone and browser on the local stack, not on staging.

- Items before: 0.
- Pressed “Import 155, skip 45” and then “Import 155 items”. The Result read “Imported items_messy.csv”, with Not
  imported 45, Imported 155, Already there 0 and All 200, and showed “Checking whether this import can be taken back.”
- Items after the confirm: 155.
- “Take back this import” was disabled at 0 s and enabled at 6 s.
- Pressed it. The dialog read “Take back this import? This removes the 155 items that items_messy.csv created.”
- Pressed “Take back 155 items”. The Result read “Took back items_messy.csv · removed 155 items”, “Then: Took back 155
  items, Dana Whitfield”, with Taken back 155, Not imported 45, Imported 0, Already there 0 and All 200.
- Items afterwards: 0, the baseline.

## What is left for step 7

Benjamin answered by dialog at about 22:05 UTC: “Wait for the move to finish”, the recommended option, against “One-off deploy of 56f6dd9ec now” and “Count the local run as evidence for now” ([decision](../decisions/2026-12-05-wait-for-the-staging-move.md)). Step 7 waits on the staging move.

Once staging is active and serves a main commit containing `7c39c817e`, run the hosted journey in Acceptance
(test). First take back import `73e71670…` from its Result and confirm the inventory is empty again. Then repeat the
recorded journey with a fresh import and take-back, compare the final inventory with the baseline, and send the
evidence for an independent re-rating.
