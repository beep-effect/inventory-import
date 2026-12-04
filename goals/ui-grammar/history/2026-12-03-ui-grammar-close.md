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

On the messy sample, accepting the two selected SKU proposals used to show a refusal for about 0.9 seconds even though all five requests succeeded. The screen now distinguishes an outstanding save from one the server refused. Going offline still offers Save again. A conflicting save still blocks confirmation until someone chooses how to resolve it.

Rows 148 and 195 explain why the confirm button kept saying “Import 155, skip 45”. Applying the proposals exposed two more SKU collisions. The count stayed correct after the requests finished and after reload. Both cold formats reached the same result on a development server and on a production build: 155 imported and 45 skipped. The production previews reported zero console errors. A separate comparison on main and the candidate reproduced the development console errors on the member WebSocket handshake: the plain Vite adapter answered HTTP 400. Both reached Review with zero uncaught exceptions.

Upload keeps the newest 50 confirmed imports and gives the number of older imports. Activity reads the complete list for the signed-in organization. A test confirms 52 files in reverse staging order at a shared timestamp and compares every ID. An independent D1 test checks the bounded and unbounded queries. On desktop and phone, the browser opened all 52 links and matched every Result ID and filename. Upload showed 50 and linked to Activity for the other two.

## Grammar checks

The repository-wide census counted zero entries and zero places across atom-builds, atom-names, block-files, component-names, event-props, module-folders, pattern-keys, props-types, and words. Each law retains an empty root ledger to hold the allowance at zero. The remaining UI internal files are the package identities for access web, form, and review. The separate exports check passed. Existing allowances for other laws follow their files, with their former paths recorded where a split needs provenance.

The full repository check passed all 699 tasks, including the production build, model search, slow integration tests, and the browser screen model comparisons.
