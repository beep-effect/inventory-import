---
type: History
title: Step 7 on isolated staging
description: Fresh checkout and hosted checks for the first main candidate after staging activation.
---

# Step 7 on isolated staging

## Fresh checkout

I fetched main and checked out `ed47fc9d468499cd6f2b4ee72561e64d37d1437d` detached in a fresh
clone with its own Git objects and local database. The [quick start](../../../README.md#run-it) worked.
With Bun 1.4.4 and Node 22.23.4, `bun install --frozen-lockfile` installed 1,192 packages. Bun blocked
two postinstall scripts. Neither needed enabling. I put Node 24.22.2 on PATH for Portless as the
[local guide](../../../docs/local-development.md) directs. `bun run dev` applied 42 migrations, added
14 alternate ledger names and prepared the test accounts. Alchemy reported “Done: 11 succeeded”.
The workstation already trusted the local CA.

At the printed HTTPS origin, `inventory-quick-1oqu60a.localhost:2443`, the browser opened as Dana
Whitfield, Admin of Example Works (test). I used both sample buttons on Import and compared the screens
with the files in [the samples directory](../../../apps/inventory/public/samples/).

| File | Rows read | Values fixed automatically | Needs a decision | Cannot import | Ready | Action |
| --- | --- | --- | --- | --- | --- | --- |
| items_messy.csv | 200 | 20 | 24 | 21 | 155 | Import 155, skip 45 |
| items_clean.csv | 25 | No count displayed | 0 | No tab displayed | 25 | Import 25 items |

Both reviews agreed with the README. I left the local drafts unconfirmed and verified a clean checkout.

## Hosted checks

In [main CI](https://github.com/beep-effect/inventory-import/actions/runs/49638622421),
the [fold comparison](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879644648)
passed 13 cases. The [two-reviewer journey](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879645229)
reported “Row 135 was changed by Marcus Oyelaran and stays” and passed on both screens after reload.
All 54 CheckProfile tests passed in the [CLI job](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879645136).
The [root laws](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879644765)
checked 3,413 documents and proved all 18 patches needed by omitting each in turn. The
[decision on real re-pins](../decisions/2026-12-04-count-the-real-re-pins.md) still applies.
