---
type: Brief
title: A useful README from the first commit
description: Generate a truthful starting guide, check local facts and migrate every workspace in one goal.
---

# A useful README from the first commit

## Problem

A reader landing in 79 of 84 workspaces has no local guide. The other five carry useful material in different
forms. The [audit](research/01-entry-points.md) explains why checking only generator families misses workspaces.

## Appetite

[One staged goal](decisions/2026-12-15-readme-rollout.md) covers generation, enforcement and the full migration.
Spend review time on actual examples and boundaries. Stop at the root and workspace READMEs.

## Sketch

At the [root](decisions/2026-12-15-root-outline.md), lead with the outcome and preview. Use Run it, Find your
workspace, Verify a change, and Help and security in order. Preserve the existing material. Link readers to
workspace guides and agents to the operating rules.

For [each workspace](decisions/2026-12-15-workspace-outline.md), use the manifest name and a short purpose.
Here is a proposed rendering for a newly generated foundation package, assuming the author supplies the lead.
The links are relative to the hypothetical package directory.

```markdown
# @beep/money

Use this package to represent monetary amounts with their currency.

## Use

There is no public API yet. From this directory, run `bun run test` to exercise the package identity.

## Boundaries

Only package metadata is exported. Keep imports out of src/internal.

## Verify

From this directory, run `bun run check` to type-check the package and its tests.

## Related docs

- [Package conventions](../../../../docs/standards/new-packages.md)
```

[Require --description](decisions/2026-12-15-new-package.md) and remove the fallback. Once the package exposes
an entry point, replace the initial Use text with a public example. Show tools by invocation and apps by their
actual launch path. Keep provenance, trust limits and other useful detail.

## Rabbit holes

A heading in a code fence can fool a line search. Parse Markdown. Resolve local links from the file and imports
against package exports. Distinguish the root from the workspace when checking scripts. Prove the transition
from metadata alone to a public entry, including a CLI binary. Keep the temporary baseline limited to existing
violations and shrink it with each batch. Review whether a reader can actually use the example.

## No-gos

[Check local facts](decisions/2026-12-15-checks.md) without executing README commands, compiling arbitrary
snippets, fetching external URLs or scoring prose. Do not copy agent policy into every package or overwrite
handwritten material on regeneration.

## Map

The goal is `readme-standards`. [Coverage](decisions/2026-12-15-coverage.md) follows the
[root manifest](../../package.json) plus the root itself.

1. First slice — generate a foundation package through [CreatePackage](../../packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts),
   check its README, then prove the checker rejects a stale example when a public export appears. Extend to every
   family before shipping. Update [parity tests](../../packages/tooling/tool/cli/test/CreatePackageParity.test.ts),
   command callers and the [standard](../../docs/standards/new-packages.md). NET-NEW checker and temporary baseline
   ship with the template in the existing [laws](../../docs/laws.md) and check workflow.
2. Once new workspaces are protected, migrate the [root](../../README.md) and existing workspaces in reviewed
   batches. NET-NEW guides for missing files. Keep existing specialist guidance.
3. Once the inventory is clean, remove the baseline and prove full enforcement on a fresh workspace discovery.
   No deferred scope decisions.
