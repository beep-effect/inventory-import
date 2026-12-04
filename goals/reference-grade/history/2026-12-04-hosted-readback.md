---
type: History
title: "Hosted readback of reference-grade work"
description: "Record the final PR's implementation and hosted checks as they stand, with the outstanding dependencies."
---

# Hosted readback of reference-grade work

For step 2, #451 and #452 updated the expected events to carry the presser's name. After #455 removed the
duplicate field, the [model fold and mutant job](https://github.com/beep-effect/inventory-import/actions/runs/46570723085/job/142383925802)
passed.

For step 3b, the gate submitted [#1046](https://github.com/beep-effect/inventory-import/pull/1046) and printed
“merged” while GitHub still showed an open pull request in the queue. The final PR makes the gate read the
pull request after submission. It reports a merge only when GitHub confirms the merge commit and prints that
commit instead of the PR head.

[The final PR](https://github.com/beep-effect/inventory-import/pull/1043) removes the remaining
[unchecked ledger](2026-12-04-step-5-catalog-web.md). The hosted root laws are the gate for that deletion.
For step 9, line 12, the review checks for waiting rows before the Import button opens the dialog and again
before it sends the confirm. This interaction still needs browser evidence.

Preview stopped during planning because the client understood state-store version 9 and the shared store
runs version 10. The dependency update in [#1046](https://github.com/beep-effect/inventory-import/pull/1046)
has a [passing Preview](https://github.com/beep-effect/inventory-import/actions/runs/47281656566/job/144868483094).
The final PR needs its own Preview result after the pin lands. A headless visit to the
[earlier successful Preview](https://github.com/beep-effect/inventory-import/actions/runs/47279633466) reached
Cloudflare Access, which returned HTTP 400 and said “There are no login methods available for this account.”
The review interaction still needs a browser run against an isolated stack.

[Package quality](../../package-quality-loop/history/2026-12-03-close.md),
[CI speed](../../ci-speed/SPEC.md) and [CI cache](../../ci-cache/SPEC.md) are done on `main`.
[Alchemy domain uptake](../../alchemy-domain-uptake/SPEC.md) and
[repository acceptance](../../repository-acceptance/SPEC.md) are still active.
