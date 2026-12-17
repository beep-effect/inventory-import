---
type: History
title: Access after integration
description: Coverage and six review findings after the demo invitation changes merged into the access domain.
---

# Access after integration

[PR #2115](https://github.com/beep-effect/inventory-import/pull/2115) merged
as `6ecfd2505a`. Five files changed between the pilot and the merge.
The inventory grew from 777 items in 149 batches to 800 in 152. Both readers
covered every item. The run took 13 minutes 4 seconds and made 34 calls.
Six findings remained open and none needed escalation.

Both readers requested links between the two demo services and their
interfaces, from the read-only claim service to the invitation service, and
from the founding handler to its authority and target. On the two splits,
the edits link the refusal that the model worker tests expect for unverified
and impersonating operators and the function that derives a workspace from
a stored grant. The next full review must verify these six edits.

## Verification after the six edits

[PR #2122](https://github.com/beep-effect/inventory-import/pull/2122) merged as
`12fb4e6f3e`. The first root-laws run caught missing frontmatter in this
record. All four required checks passed after the correction on `2c5cc86caa`.

The full reread took 7 minutes 44 seconds and made 16 reader calls. Both
readers returned Keep on all six corrections. The same 800 items appeared
in 152 batches, with no exclusions, open findings or escalations. Verification
matched both verdicts and the block hash for every item. All 195 source and
target file hashes matched the merge. The SHA-256 of the archived report,
reader receipts and run log is
`a5d1897dd8a786d2491f2a6f0777b75fb8b59143ad0ba1cb4064bc5872d76552`.

## Workspace inventory at the merge

On `12fb4e6f3e`, `bun run beep docs link-inventory` listed 7,112 modules.
The 133 exclusions cover 115 hashed kit files, 13 vendored design skill
files and five generated modules. All 7,245 paths were distinct.

Applying the reviewer's item rules to that inventory produced 56,317 items
across 119 owners, including 931 items in 61 root modules. The 149 access
domain modules matched the receipt file list. All 800 item identifiers and
source ranges matched as well. The next package, `@inventory/access-contract`,
has 173 items in 39 modules.

All four companion alias diagnostics belong to the root review. The
[Bombadil experiment](../../../scratchpad/experiments/bombadil-import-screens/import-screens.bombadil.ts)
re-exports `noConsoleErrors`, `noHttpErrorCodes`, `noUncaughtExceptions` and
`noUnhandledPromiseRejections` from the external default properties module.
The inventory includes these exports even though they are exempt from a
required block. Their companion classification remains unresolved.
