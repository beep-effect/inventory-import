---
type: History
title: "Step 4: each package keeps its part of a ledger"
description: What step 4 of the merge-conflicts goal built, how the ledgers were split, the totals before and after, and what was planted to prove the refusals.
from: goals/merge-conflicts
---

# Step 4, 2026-11-29

Built on the branch `merge-conflicts/step-4-ledgers-per-package`, on Benjamin's two answers
([ledgers per package](../../../explorations/merge-conflicts/decisions/2026-11-29-ledgers-per-package.md),
[the root's part](../../../explorations/merge-conflicts/decisions/2026-11-29-root-ledger-part.md)).

- **A law names its ledger as `ledgers/<law>.json`** (`ledgerShard` in `Laws/internal/ledger.ts`). Its parts are that
  path under every folder of `apps/` or `packages/` that holds a `package.json`, and at the root. A file is listed in
  the part of the deepest package that holds it; one listed elsewhere is refused with the part to move its line to.
- **Reading joins the parts** (`ledgerPartsIn`, `joinParts`), from what git would commit; a tree git does not hold
  (a test's folder) is read from the root's part and each workspace's. A ledger with no part lists no file, so
  `diagnostics.json`, which was `{}`, is gone.
- **The base is every part the base commit held, wherever it kept it** (`joinedAt`): a base from before this step
  holds one file in the CLI's folder, and is read whole. CI's choice of `LEDGER_BASE` now asks that a candidate holds
  a part of each ledger HEAD keeps, by name, and the defaults baseline.
- **Writing splits** (`writeLedger`): `beep laws lower` writes each package's part in name order and removes
  a part left empty.
- **The split itself** was a throwaway Python run, not committed. Totals at the branch's base and after, per law:
  assertions 204 and 204, dual 528 and 528, fast-refresh 54 and 54, promises 154 and 154, readonly 1142 and 1142,
  scripts 22 and 22, unsafe-asserts 4 and 4, waits 163 and 163, diagnostics 0 and 0. `packages/tooling/tool/cli/ledgers`
  keeps only the CLI's own files (`dual.json`, `waits.json`).
- **Proved by planting** in `packages/review/ledgers/waits.json`: a line for `packages/client/test/x.test.ts` failed
  `beep laws waits` with "is a file of another package: move its line to packages/client/ledgers/waits.json"; a
  number raised by one failed with "above the 1 main holds it to", read from main's single file in the CLI's folder.
  Both were put back.
- **Not covered**: `defaults-baseline.json` at the root is the defaults law's own baseline, not one of the CLI's
  ledgers, and stays where it is.

## After merging main at `a567efc6`

Main had removed the dual ledger and ported CI's baseline selection to `beep ci ledger-base`. The command
now finds each law by its ledger name across committed parts. Its fixture checks a baseline from before
the move when HEAD has both a package part and a root part.

The joined entries match main's ledger entries exactly. The counts after the merge are 195 for assertions,
0 for diagnostics, 50 for fast-refresh, 1,876 for fn-gen, 137 for promises, 1,137 for readonly, 6 for
scripts, 4 for unsafe assertions and 58 for waits.
