---
type: History
title: Manifest enforcement acceptance
description: Local checks, publication evidence, rollback points and remaining limits of workspace manifest enforcement.
---

# Manifest enforcement acceptance

[Implementation PR #2054](https://github.com/beep-effect/inventory-import/pull/2054) merged into main as
`392099943f1484f80cdf0dc18579baf4553485f6`. It contains the
[workspace census](2026-12-16-inventory.md) and [reviewed rollout](2026-12-16-rollout.md).
The latter includes the nine drivers added during the migration and the disposable failure and repair.
The [maintenance guide](../../../docs/standards/new-packages.md#check-and-repair-workspace-manifests)
covers the check, preview, scoped write and review responsibilities.

## Command discovery and fixtures

`bun run beep --help` lists `manifests`. I checked the four examples in `bun run beep manifests --help`
against the maintenance guide. Only the last command writes files.

```sh
bun run beep manifests
bun run beep manifests --inventory
bun run beep manifests --preview --workspace packages/drivers
bun run beep manifests --write --workspace packages/drivers/d1
```

Each finding includes the path, field, expected value, actual value and remedy. The
[metadata tests](../../../packages/tooling/tool/cli/test/ManifestMetadata.test.ts) cover scoped repair,
authored fields, version ownership and consumer review. The
[reachability tests](../../../packages/tooling/tool/cli/test/ManifestReachability.test.ts) change source
files under an unchanged manifest. A valid addition appears in the inventory. An exposed internal file
or a deleted exact target produces a finding.

## Verification at 56739dc18a

The local `bun run check:changed` receipt `mxq7q9pi-u7kvxj` recorded 4 and 315 passing tasks in its
two groups. The CLI type-check, lint, 1,951 first-shard tests and 2,753 second-shard tests passed.
The 114 changed workspace manifests exclude all three vendor packages. Neither the lockfile nor the
upstream provenance records changed. The new check reported no owned issues and 58 upstream findings.
Config sync agreed at 1,770 places and a second write left the diff unchanged.

I also tested the prospective merge with main at `ce40aded59` in a disposable checkout of tree
`9420e2ba72`. All 117 workspaces still passed the ownership check. The inventory gained 15 public
paths in the knowledge domain, from 2,410 to 2,425. The additional paths are present in main's sources.

I hashed all 11,113 files in the disposable tree (root manifest, apps and packages) before and after
running `manifests --preview`, `manifests --inventory` and `manifests`. The SHA-256 of the sorted
file digests was `fb378313b194edc4060694cbfc798c64e5c0fa01e783b8b65447596b8e748f1c` both times.
The inventory and check reports matched their first runs byte for byte. Preview proposed no repairs.

## Hosted verification at fb138f3333

[CI run 49837992832](https://github.com/beep-effect/inventory-import/actions/runs/49837992832)
passed on `fb138f3333ea2eb1f80bb4ae8c0fdb9be8243469`. The PR reported 36 passing checks,
none pending and no failures. The [documentation laws](https://github.com/beep-effect/inventory-import/actions/runs/49837992832/job/153567679142)
passed after the three schemas and their encoded inputs gained six reciprocal links.

In `11585f346c` the CLI separated scope validation, metadata rules and reporting. The local inventory
matched the prospective merge byte for byte, and 30 focused tests passed. The
[similarity review](https://github.com/beep-effect/inventory-import/actions/runs/49837992832/job/153567678922)
and Fallow audit passed. The remaining unused-member warning concerns `ManifestFinding.Encoded`,
required by the [schema standard](../../../docs/standards/schema-first.md) and checked by the CLI's
generated type test. The merge of main in `0a2ed53ae8` kept the exported path predicate used by
`docs lookup` and the shared workspace validation. Both focused shards passed, with 11 and 42 tests.

## Rollback and limits

The nine later drivers are in `56739dc18a`. The creator, CI gate and first four batches are in
`da9cb78ae1`. Reverse the latter together to keep creator parity, and review intervening edits to
the same manifests before reverting either change. The inventory records identify the affected paths.

The check reports vendor drift for upstream review. It does not visit homepage destinations, decide
whether descriptions are useful, generate an API or transfer ownership of a package version.
