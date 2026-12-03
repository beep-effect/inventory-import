---
type: History
title: "Step 9, the local production preview and the cache check"
description: An independent reader signed in to the production preview, loaded the clean sample through Review and checked the root commands, their help and their cache behavior.
from: goals/root-scripts
---

# What the reader saw

At `92b3d259f`, a fresh linked worktree installed the frozen lockfile and ran `bun run start` directly. The production
identity check passed on 11 Worker files. In headless Chrome at `http://localhost:4173`, the reader signed in as
Dana at Example Works, chose `Use items_clean.csv` and reached Review. The screen read 25 rows read, Ready 25, Needs
a decision 0, All 25. Row 2 was Oak Foam Insert, SKU SHH-9574, unit cost $12.33 and quantity 3,845 EA. The reader
stopped at the “Import 25 items” button. The session, sample, upload finish and model requests returned HTTP 200.

The checkout held its database record under the inventory-preview stack for the personal stage. The website and
model Worker names both carried the preview prefix and the checkout suffix `h0saw3`. The built CSS returned 126,392
bytes with identity encoding, 20,785 with gzip and 20,782 with Brotli. Vite logged a WebSocket EPIPE when Chrome
closed. After Ctrl-C, both Worker and frontend processes exited and all five observed loopback ports were free
(4173, 4174, 1339, 46439 and 36197).

## The other acceptance lines

- The 16 root script keys matched the list in the [specification](../SPEC.md). The root Turbo config declared zero
  root law tasks. Config sync agreed at 586 places.
- Five focused suites passed 91 tests, including the refusal of a 17th root name and the missing-help refusals.
  The root help listed app and ontology. The forwarded commands displayed the inventory database reset help and the
  ontology write help. The docs check matched all 345 generated command rows and verified help for 219 commands
  across four CLIs.
- In a live Claude session, a Bash call for the removed docs check name returned the PreToolUse refusal and the
  replacement `bun run beep docs check`.
- A scan for removed names still found two Turbo comments telling readers to run the old proofs script. On the follow-up base, the tooling comment already used
  `bun run beep check proofs`. The follow-up corrected the remaining review package comment. Literal matches also occur in redirect examples and records of past
  runs. The scan's original zero-match wording remains in the specification.

## The cache decision

The original acceptance line required every law to replay. The first unchanged run completed 242 tasks with 188
cache hits and 54 explicit bypasses. The tracked-ignored law, for example, checks the Git index on each run.
[Benjamin's decision](../../../explorations/ideal-architecture/decisions/2026-12-03-preserve-the-existing-cache-exceptions.md)
keeps those exceptions and requires the reader to check both replay and execution.

The second full check at the same commit passed all 242 tasks, with 173 hits. Among the tooling laws, 14 cacheable
tasks replayed, 15 cacheable tasks ran and all 54 explicitly uncached tasks ran. Comparing the two Turbo run
summaries showed why 15 hashes changed. The first full check had produced Encoded drift tests under the packages
and four Turbo logs under the patches package. Those files entered the next input hashes even with a clean Git
status. The second run alone therefore does not prove replay with identical inputs.

On the now populated checkout, the reader appended one comment to the tracked inventory server entry and ran
`throw:check` in isolation. Before the edit, hash `f20f05dc5e8cf67d` replayed. With the comment, Turbo ran
`2c72dae07ea7ffc0`. Restoring the original bytes replayed `f20f05dc5e8cf67d` again.

The 16-name and 17th-name refusal observations above belong to the tested preview commit. The later
[Drizzle decision](../../../explorations/ideal-architecture/decisions/2026-12-03-the-root-forwards-db-make-migrations-and-not-db-studio.md)
authorized the migration generator as an additional root script.

On the third run, Fallow's new local analysis cache changed three law hashes. The reader then left the checkout
alone for a fourth full check. The third and fourth Turbo summaries had identical hashes for all 83 tooling laws.
The fourth run replayed all 29 cacheable laws and executed all 54 explicitly uncached laws. Across the workspace,
242 tasks passed, 188 from cache. The clean checkout, the populated checkout and the one-file edit above account
for each part of the revised cache acceptance line.
