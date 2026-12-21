---
type: Goal
title: Reopen a new inventory CSV in Review without a connection
description: Prove cold offline startup, manual matching, durable editing and recovery for one prepared editor on a local test profile.
status: active
from: explorations/local-first-import
---

# Reopen a new inventory CSV in Review without a connection

**Seeded on 2026-12-21. Implementation has not started.** Benjamin [confirmed the brief and requested this handoff](../../explorations/local-first-import/decisions/2026-12-21-brief-confirmed.md). The [plan](PLAN.md) is ready for a later launch.

## Objective

A signed-in editor prepares a local test profile, closes the browser and loses the network. From a cold start they choose a new CSV, match an unfamiliar column, change one quantity in Review and close the browser again. On reopening offline, the chosen column and quantity are still there. They can undo and redo the edit. The device has made no upload or inventory change.

## Non-goals

- No exposure to ordinary operators, hosted infrastructure, deployment or change to the normal online import journey.
- No real inventory copy, PostgreSQL relay, Electric subscription, automatic upload, shared replay, offline Confirm, Take back or new Result behavior. Reconnecting this rehearsal sends no draft work.
- No new spreadsheet rules, standalone parser, workbook support in the offline route, AI suggestions, offline item editing or migration of existing shared drafts. The [brief’s later goals](../../explorations/local-first-import/BRIEF.md#map) cover the remaining import behavior.

## Constraints

- At most four small pull requests. Limit access to isolated local accounts and synthetic data. Exercise real application code, built assets and a real selected file. Keep the existing route usable before and after every change.
- Follow the [package and migration map](../../explorations/local-first-import/research/05-migration-and-proof.md). Extend the generator and boundaries alongside the new packages. Use [schema-first contracts](../../docs/standards/schema-first.md), a browser-safe PGlite driver and catalog-owned local tables and queries. No SQL in screens, no host imports in the browser and no second transaction manager.
- Reuse [the reader](../../packages/catalog/web/src/Reading/Reader.main.ts), [column matching](../../packages/catalog/domain/src/Review/Mapping.rules.ts) and [Review](../../packages/catalog/domain/src/Review/Review.rules.ts). Save immutable source references, ordered chunks, mapping and local row intent under a private draft identity. Respect existing parsing limits and [saved progress](../../docs/standards/saved-progress.md).
- Apply [the access matrix](../../explorations/local-first-import/research/04-offline-and-reconnect.md#access-and-ownership) before displaying any data. Exercise only the incomplete comparison state. The test profile must explicitly say that its rehearsal never shares work. The later sharing goal owns the operator disclosure and actual automatic staging.

## Acceptance

The new local journey below is a deliverable. Add it to the [inventory CLI](../../apps/inventory/cli/src/commands/Journey/Journey.command.ts) as `bun run beep app journey offline-import-draft`. That command does not exist at seeding. Run against the built local app and a fresh profile, then reopen the same profile offline. Preserve screen evidence and the observed request counts. The [isolated experiments](../../explorations/local-first-import/research/02-one-writer.md) provide test cases only.

- [ ] `bun run check:changed` and the [CLI boundary tests](../../packages/tooling/tool/cli/test/Boundaries.test.ts) accept the new local worker graph and reject screen SQL, browser-to-host, domain-to-storage and Node migration imports. The production build keeps the page policy strict and loads no database engine during ordinary online startup.
- [ ] The offline journey shows the enrollment disclosure, deadline and preparation result. Close every tab and restart the browser with network access blocked before navigation. The real Upload screen loads. An unprepared profile, expired grant or other membership exposes no rows. The app never serves a cached session or authenticated response.
- [ ] The journey selects [the 25-row CSV](../../apps/inventory/public/samples/items_clean.csv) as an automatic-match control. On a separate run replace only its `sku` heading with `Bin X7`. Match opens with only SKU unmatched. Map column A manually and continue. Review shows all 25 rows counted once, inventory checks pending, no insertion promise and no usable Confirm.
- [ ] On file row 2, change SHH-9574 from 3,845 to 3,846. After another cold restart, the same mapping, quantity and step remain. Inspect the private store for one mapping intent followed by one dependent edit. Undo returns to 3,845 and removes only the unsent edit. After reopening, Redo restores 3,846 once. A further edit after Undo ends local Redo.
- [ ] The journey’s two-tab and storage cases interrupt a second write at 3,999, close the active owner and recover the acknowledged 3,846 with its pending action exactly once. A duplicate-key failure, quota failure or rejected migration preserves prior work and never presents a failed change as saved. A corrected migration runs once on reopen.
- [ ] Local access tests cover both expiry boundaries, a clock rollback, switch, viewer downgrade, removal and [sign-out across organizations](../../apps/inventory/src/web/Shell/SignOutProgress.browser.ts). An incomplete cleanup stays locked on restart. Check the visible messages, absence of row data and the surviving records for an unrelated account.
- [ ] From first file selection through reconnection, the journey records zero upload, mapping, edit or Confirm requests and no new shared draft, item or activity. Run the [targeted existing suites](../../explorations/local-first-import/research/05-migration-and-proof.md#tests-run-against-the-existing-importer) and `bun run beep app journey import-sample` on a separate normal local profile. Confirm the online sample still reaches its stored Result.

## Decisions

- [First slice and appetite](../../explorations/local-first-import/decisions/2026-12-21-first-slice.md) and [the confirmed brief](../../explorations/local-first-import/BRIEF.md).
- [Browser driver and catalog-local](../../explorations/ideal-architecture/decisions/2026-12-21-local-import-database-boundary.md), [single transaction path](../../explorations/local-first-import/decisions/2026-12-21-local-writers.md) and [worker ownership](../../explorations/local-first-import/decisions/2026-12-21-worker-ownership.md).
- [Opt-in](../../decisions/2026-12-21-offline-access-opt-in.md), [offline entry](../../explorations/local-first-import/decisions/2026-12-21-offline-entry.md), [permission window](../../decisions/2026-12-21-offline-permission-window.md), [removal](../../decisions/2026-12-21-offline-membership-removal.md) and [role changes](../../decisions/2026-12-21-offline-role-change.md).
- [Provisional counts](../../decisions/2026-12-21-offline-provisional-review.md), [failed saves](../../decisions/2026-12-21-offline-save-failures.md) and [Undo](../../decisions/2026-12-21-offline-undo.md).
