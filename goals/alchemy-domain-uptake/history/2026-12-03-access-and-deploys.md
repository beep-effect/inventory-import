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

1. **Measure on staging**, first as it is (the old key, a baseline) and again once it has deployed a commit with #723. The brief asks for the group act and one confirm measured on a deployed stage before the
   Review step moves. Sign in on staging with a test account, load `items_messy.csv`, accept one fix for a group of
   rows and note the time to the saved state, then confirm the 155 items and note the time from the press to the
   Result step. Do it once on a stage with no items (cold) and once again (warm).
2. **Watch D1's limits on that confirm.** Since #723, `ItemRows` writes up to 100 events in one D1 batch, about 300
   statements in one invocation. The paid plan allows 1,000 queries an invocation. A cold confirm of 155 items on
   staging that ends on the Result step with 155 stored shows it holds; a failure would show in the model Worker's
   log as a D1 error on `ItemRows.write`.
3. **The next release.** Production gets the model only by a release (`docs/releasing.md`): a `release/<major>.<minor>`
   branch cut from `main` and its tag pushed together, CI on the branch, then his approval in the `production`
   environment. Before it: the two items `goals/infra/PLAN.md` still lists as his (Always Use HTTPS is off;
   production has no model key).
4. **A runner on a preview** is not wanted now: tests-21 runs on the local stack
   ([decision](../../../explorations/alchemy-domain/decisions/2026-12-03-the-whole-flow-test-runs-on-the-local-stack-only.md)).

## Reported upstream today

- [alchemy-run/alchemy#4028](https://github.com/alchemy-run/alchemy/issues/4028): `alchemy dev` binds a model's
  retiring version 0 classes (our patch `packages/patches/alchemy-cloudflare/01-local-dev-binds-no-retiring-class.patch`).
- [alchemy-run/alchemy#4029](https://github.com/alchemy-run/alchemy/issues/4029): the first event of a new instance is
  slow to reach a new projection key under `alchemy dev`; related to the closed #3372.
