---
type: History
title: Closing the UI grammar
description: The final catalog and app changes, the nine UI law ledgers, and what the import and navigation checks showed.
---

# Closing the UI grammar

## Catalog and app

The [catalog history](2026-12-03-step-12-catalog-web.md) follows the reader, draft, upload, and item editor through their moves. Upload and the editor now install the state returned by `update` before running its intents. The editor tests cover a submit after close and a refused save reopened against a newer item revision.

The app keeps its frame and navigation in Shell, import history in Activity, development examples in Gallery, page services in Runtime, and browser diagnostics in Telemetry. The entry and stylesheet stay at the web root. The preloader reads the same route values as the workspace without loading its component. Navigation on desktop and phone reached each sidebar page, and Back restored the Items search.

## What the browser showed

The Review comparison used Chromium, a fresh local database with all 17 migrations, and main at `897273c24`.
Both runs opened the real “Use items_messy.csv” sample. On main, pressing “Accept for the 2 ticked” showed
“1 decision is not saved yet” and “The server did not take it” at 222 ms. The notice cleared at 1,093 ms.
On the same baseline with the Review changes applied, the warning stayed absent for the full 15.58 seconds.
All five model POSTs returned HTTP 200 in both runs. An offline decision still offered “Save again”. Retrying
after reconnecting cleared the notice. Conflicting edits from two sessions showed “1 row waits for you” and
held confirmation until someone made a choice.

The button read “Import 155, skip 45” before the press, throughout the 15.33-second observation on main and
the 15.58-second observation with the fix, and after each reload. Accepting the capitalized SKUs on rows 148
and 195 resolved the two proposals and raised the SKU clash count from seven to nine. Both rows still needed
a decision, so the correct count stayed the same. The comparison stopped at the confirmation screen.

In separate cold CSV and XLSX runs, the development server and production build both reported 155 imported
and 45 skipped. The production previews reported zero console errors. A comparison on main and the candidate
reproduced the development console errors on the member WebSocket handshake. The plain Vite adapter answered
HTTP 400. Both reached Review with zero uncaught exceptions.

Upload keeps the newest 50 confirmed imports and gives the number of older imports. Activity reads the complete list for the signed-in organization. A test confirms 52 files in reverse staging order at a shared timestamp and compares every ID. An independent D1 test checks the bounded and unbounded queries. On desktop and phone, the browser opened all 52 links and matched every Result ID and filename. Upload showed 50 and linked to Activity for the other two.

## Grammar checks

The repository-wide census counted zero entries and zero places across atom-builds, atom-names, block-files, component-names, event-props, module-folders, pattern-keys, props-types, and words. Each law retains an empty root ledger to hold the allowance at zero. The remaining UI internal files are the package identities for access web, form, and review. The separate exports check passed. Existing allowances for other laws follow their files, with their former paths recorded where a split needs provenance.

The full repository check passed all 699 tasks, including the production build, model search, slow integration tests, and the browser screen model comparisons.
