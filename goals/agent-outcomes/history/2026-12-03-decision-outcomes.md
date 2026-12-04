---
type: History
title: Decision agreement outcomes
description: Which decision files the local command reads and how it records agreement.
---

`bun run beep docs decision-outcomes OWNER/REPO --enrollment FILE` reads regular decision files from the
enrolled clone's locally swept main commit. Each JSON line names the repository, the pinned commit, the
decision's path and its agreement. The command uses the [existing agreement rule](../../decisions-frozen/history/2026-12-03-step-2-who-chose.md)
for answered and superseded decisions. Open decisions and decisions without enough structured evidence have
unknown agreement.

The [synthetic repository test](../../../packages/tooling/tool/cli/test/DecisionOutcomes.test.ts) covers an
agreed answer, a superseded answer in the person's own words, an unanswered decision and a legacy decision.
It also checks that editing a decision in the working tree leaves the result for the pinned commit unchanged.

A read-only run at `8e93159cc` emitted 793 rows for 793 committed decision files. Each row named the
same pinned commit, and no decision path appeared twice.
