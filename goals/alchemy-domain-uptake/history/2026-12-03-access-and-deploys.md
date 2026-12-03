---
type: History
title: "Access and the deploys, as they stand on 2026-12-03"
description: Where Cloudflare Access, the previews, staging and production stand on 2026-12-03, the steps left that are Benjamin's, and the two reports filed upstream.
from: goals/alchemy-domain-uptake
---

# Access and the deploys, as they stand on 2026-12-03

Read from GitHub and the repository on 2026-12-03 by lane 1. No Cloudflare setting was changed and nothing was
deployed for this note.

## What is already done

- **Cloudflare Access is on** for the previews' account since 2026-11-29 (`goals/infra/PLAN.md`, "Not on the list").
  A pull request's "Deploy" run has passed since; six passed between 09:43 and 09:47 UTC today.
- **Staging is on yesterday's code.** Corrected the same day: this note first said staging had deployed from `main`
  today. It had not. Its last real deploy was 2026-12-02 09:36 UTC, commit e5202eb9 (run 46852768006). Each "Deploy"
  run on `main` since then passed with its step "Deploy staging" skipped ("Not deploying …: main is at … now"),
  because `main` had moved on before that commit's CI finished. So staging has none of 2026-12-03's work, the
  `ItemRows` rekey (#723) included, and gets it only when a commit's CI finishes while it is still `main`'s head.
  Staging answers at `https://inventory-website-staging-udqx6w33wfxvivtb.elpresidank.workers.dev`, for anyone, with
  sign-in as the lock; the previews' shared test password signs the seeded accounts in there (checked 2026-12-03).
- **Production** answers at `https://inventory.beep-effect.com`, still release v0.7.0 of 2026-11-25. It has none of
  this goal's work: the model's Worker and the Durable Objects arrive with the next release.

## What is left, and whose it is

Each step below is Benjamin's, or is done by an agent only after his yes for that one step.

1. **Measure on staging**: done, before and after #723, both below. The brief asks for the group act and one confirm measured on a deployed stage before the
   Review step moves. Sign in on staging with a test account, load `items_messy.csv`, accept one fix for a group of
   rows and note the time to the saved state, then confirm the 155 items and note the time from the press to the
   Result step. Do it once on a stage with no items (cold) and once again (warm).
2. **Watch D1's limits on that confirm**: it held, as the second measurement below shows; the model Worker's
   log was not read. Since #723, `ItemRows` writes up to 100 events in one D1 batch, about 300
   statements in one invocation. The paid plan allows 1,000 queries an invocation. A cold confirm of 155 items on
   staging that ends on the Result step with 155 stored shows it holds; a failure would show in the model Worker's
   log as a D1 error on `ItemRows.write`.
3. **The next release.** Production gets the model only by a release (`docs/releasing.md`): a `release/<major>.<minor>`
   branch cut from `main` and its tag pushed together, CI on the branch, then his approval in the `production`
   environment. Before it: the two items `goals/infra/PLAN.md` still lists as his (Always Use HTTPS is off;
   production has no model key).
4. **A runner on a preview** is not wanted now: tests-21 runs on the local stack
   ([decision](../../../explorations/alchemy-domain/decisions/2026-12-03-the-whole-flow-test-runs-on-the-local-stack-only.md)).

## The baseline on staging, measured 2026-12-03

Measured by lane 1 in a headless browser, signed in as elena@sample-supply.test, whose organization held 0 items.
Staging ran commit e5202eb9: `ItemRows` keyed by the item, before #723. Each time is from the press to the words on
the screen, read once; no request answered 400 or above during any of them.

| Step | What was pressed | What the screen read | Time |
| --- | --- | --- | --- |
| Review of the file | "Use items_messy.csv" | "200 rows read", Ready 155, Needs a decision 24, Cannot import 21 | about 13 s |
| A group act | "Leave out 2" on the SKU group | Left out 2, Ready 157, Needs a decision 20 | not timed |
| A group act | "Use finished-goods for the 2 ticked" | "2 fixes accepted", Ready 159, Needs a decision 18 | under 0.1 s on screen |
| Cold confirm | "Import 159 items" | Result: Imported 159, Not imported 41, Already there 0, All 200 | 12.3 s |
| The same file again | "Use items_messy.csv" | Ready 0, Already there 159, "No items ready yet" | 11.4 s to the review |
| Take back | "Take back 159 items" | "Took back items_messy.csv … removed 159 items"; Items read "0 items" | 6.9 s |

- **The cold confirm wrote 159 items, not 155**: the two group acts made four more rows Ready before it.
- **The group acts held after a reload**: the review read Ready 159 again. A notice with "Save again" showed for a
  moment about 2.5 s after the second act and was gone when read again; its words were not captured.
- **On Cloudflare the old key is not slow.** The same cold confirm took 235 to 276 s on `bun run dev` before #723
  and a median of 40.6 s after. The slowness #723 mends is the local stack's (alchemy-run/alchemy#4029), so the
  second measurement on staging checks that #723 holds there (step 2's D1 batch), not that it is faster.
- **Not checked:** the model Worker's log, a confirm while another person reviews, and the time of the first group
  act. Staging was left as found but for its history: Sample Supply Co. has 0 items and one import marked "Taken
  back".

## After the rekey, measured on staging the same day

Staging deployed b25e7f48 at 12:01 UTC (run 47101501517), the first deploy since 2026-12-02; it holds #699, #723 and
#757. Measured the same way, as elena@sample-supply.test, from 0 items.

| Step | What the screen read | Before (e5202eb9) | After (b25e7f48) |
| --- | --- | --- | --- |
| Review of the file | "200 rows read", Ready 155 | about 13 s | 15.4 s |
| Cold confirm, "Import 159 items" | Imported 159, Not imported 41, Already there 0, All 200 | 12.3 s | 10.4 s |
| Items after it | "159 items" | not read | read |
| The same file again | Ready 0, Already there 159 | 11.4 s | 13.9 s |
| Take back, "Take back 159 items" | "removed 159 items"; Items read "0 items" | 6.9 s | 8.7 s |

- **The rekey holds on Cloudflare.** The cold confirm of 159 items ended on the Result step with 159 stored, and no
  request answered 400 or above: the batch of up to 100 events in one D1 write stays inside D1's limits there.
- **It is no faster and no slower on Cloudflare**, within what one reading each can show. The gain is the local
  stack's.
- **A notice that is wrong for about five seconds.** Right after "Use finished-goods for the 2 ticked", the review
  showed "1 decision is not saved yet. The server did not take it. It is kept in this browser and sent with your
  next decision, or now. … Save again" from 0.1 s to 4.9 s after the press, then it went away by itself with the
  decision saved (it held after a reload). Every request in that time answered 200. A reload inside those five
  seconds asks whether to leave the page. The same notice showed for a moment on the old build, so the rekey did not
  bring it. It is `packages/catalog/web`'s, which is frozen until ui-grammar step 12; not looked into further.
- **Not checked:** the model Worker's log, and a confirm while another person reviews. Staging was left with 0 items
  in Sample Supply Co. and three imports in its history, two "Taken back" and one never confirmed.

## Reported upstream today

- [alchemy-run/alchemy#4028](https://github.com/alchemy-run/alchemy/issues/4028): `alchemy dev` binds a model's
  retiring version 0 classes (our patch `packages/patches/alchemy-cloudflare/01-local-dev-binds-no-retiring-class.patch`).
- [alchemy-run/alchemy#4029](https://github.com/alchemy-run/alchemy/issues/4029): the first event of a new instance is
  slow to reach a new projection key under `alchemy dev`; related to the closed #3372.
