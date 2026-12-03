---
type: Brief
title: Closing the inventory importer review
description: Delivery boundaries and acceptance evidence for all five repository scores.
---

# Closing the inventory importer review

## Problem

The 9.2/10 review of main at `48456a40` found one concrete mismatch between the chosen review behavior and the running screen. It also left questions about Alchemy maintenance, onboarding instructions and what a user sees after a hosted deploy. [Baseline by metric](README.md)

## Appetite

One acceptance goal, starting with the quick start and the pin rehearsal. Move 3 keeps its scheduled work. The goal can remain open across that migration and the first staging deploy that contains the accepted changes. The work ends at a fresh assessment against the same five weighted metrics.

## Sketch

1. Start at the repository root in a fresh checkout. Follow the corrected quick start with the pinned tools and a frozen lockfile. Locate both actual sample files, load the messy sample, and record the review counts.
2. In a disposable clone, run the documented pin procedure against a representative candidate. Record the starting and candidate pins, the step that succeeds or refuses, and the tested recovery path. Demonstrate the original tracked pin, patch set and install work after recovery. Record which check identifies an obsolete patch and how a maintainer retires it. [Repin procedure](../../vendor/alchemy/README.md) and [patch retirement](../../docs/patches.md)
3. Once the normal review uses Move 3, run two independently authenticated browsers on the same fresh import. One reviewer accepts a group. The other makes a substantive edit to one covered row. The first undoes the group. Read the edited value, retained group fix and attribution on both screens after reload. Verify a second, untouched group member lost the group fix. Make the regression fail on the former behavior. Run it in CI for changes to review, persistence, authentication and their dependencies, with examples checking that selection. [Chosen behavior](../alchemy-domain/DECISIONS.md) and [model comparison](../../packages/catalog/web/test/Review/ReviewModelFold.fold.test.ts)
4. On a verified staging revision in a dedicated test organization, record the starting inventory and use a sample with no SKU collisions against that baseline. Confirm the messy sample in the browser, reconcile 155 imported and 45 left out against the 200 source rows, read persisted items independently of the result headline, and take the import back. Compare the restored inventory with the starting IDs and values. Record the revision and actual deploy step alongside the browser evidence.
5. Re-rate all five metrics on the candidate revision. Link each score to its acceptance evidence. An open deduction keeps the goal open.

## Rabbit holes

The current review and its formal model disagree in one documented collaborative undo sequence. A local two-person test must reach the real screen and persistence boundary. Passing a model-only comparison cannot establish what either reviewer sees. A successful staging job can also contain a skipped deploy step.

## No-gos

Move 3 owns the behavior and migration order. Production release approval remains with Benjamin. The pin rehearsal runs in isolation and leaves the project's current dependency policy intact.

## Map

The proposed goal is `goals/repository-acceptance`. Its first slice corrects the root [README](../../README.md) and exercises the shipped [sample files](../../apps/inventory/public/samples/) on a fresh install. The Alchemy rehearsal uses existing tooling. The two-person browser regression and CI change selection are new work over the [existing CI](../../.github/workflows/ci.yml), gated by [Move 3](../../goals/alchemy-domain-uptake/PLAN.md). The staged import receipt is new evidence from the [existing release path](../../docs/releasing.md). [Decisions](DECISIONS.md)
