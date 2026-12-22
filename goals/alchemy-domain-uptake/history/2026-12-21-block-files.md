---
type: History
title: Verify the block endings and the five payload renames
description: The law refused the policy in a view file. The clean checkout and main read different numbers of generated tests.
---

# Verify the block endings and the five payload renames

On December 21 at `a04ec2c364` I ran `bun run beep laws block-files` and the
[70 block file tests](../../../packages/tooling/tool/cli/test/BlockFiles.test.ts).
Both passed. The fixture that puts a policy in `Thing.view.ts` checks the
refusal at line 3 and the suggested name `Thing.policy.ts`. A second fixture
requires the law to rename a hand-written service from `Pricing.external.ts`
to `Pricing.port.ts`.

## Files read

The standalone run read 4,571 files in 119 packages. The standard check on the
same commit ran the law inside `ledger-laws:check` and read 5,415 files in
119 packages. Both the ledger laws and the first CLI test project ran without
a cache hit in Turbo summary `3NnZfg18lR7xhClm1VZyOGeW7nv`.

I compared the two checkouts under the domain and web test folders that
[the law](../../../packages/tooling/tool/cli/src/commands/Laws/BlockFiles.check.ts)
reads. The standard check had 840 more TypeScript files under `doc-examples`
and four domain `Encoded.types.test.ts` files. Git ignored all 844.
The law excludes the two generated web type tests.

## Locations and exports

Commit `c891bb033f` renamed five payload files without changing their bytes.
The Access contract exports `People`. The Catalog contract exports `Decision`,
`ItemQuery`, `Upload` and `View`. Each path now ends in `.payload.ts` and
the old command file is absent.

I expanded the package export patterns against those five paths, the Catalog
actor context and session middleware, its two hand-written ports and eight API
files across Access, Catalog and Usage. All 17 matched. The APIs each declare
a `Domain.Api`. `Answerer` and `ModelAllowance` declare `Context.Service`
in port files. The [kind registry](../../../packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts)
reserves the external ending for `Domain.ExternalSystem`.

## Proof counts at the move

The [move 1 record](../PLAN.md) reports Verify passing after the move.
I compared the parent and `c891bb033f`. Both have the same Catalog lock blob,
`13478788c8d86e1c25c714a4dc83de1eb4b60bef`. The four proof tests at that
commit assert 152 paths for Deciding, 138 for Undoing, 22 for DecidingGroup
and 38 for UndoingGroup. Those counts belong to the original decisions.
The current standard check replayed the Catalog proof task from cache.
