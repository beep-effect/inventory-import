---
type: History
title: Reconcile the JSDoc inventory with Git
description: The step 3 command, review identities, failure cases and workspace repeatability check.
---

# Reconcile the JSDoc inventory with Git

[Step 3](../PLAN.md) adds [link-inventory](../../../packages/tooling/tool/cli/src/commands/Docs/DocInventory.task.ts).
Run `bun run beep docs link-inventory` at the repository root. The command writes
`.data/docs/link-inventory.json` after reconciliation. Use `--package packages/access/domain`
or a package name for a separate report under `.data/docs/link-inventory/`. A package run can
only resolve links against records from that package.

## Reading the report

Each path belongs to the deepest enclosing workspace or the repository root (`.`). The
`inModel` flag identifies the existing reference extractor's files. The remaining modules
enter the review queue without changing the published reference. A missing block marked
`Exempt` needs no new prose. A folded twin shares the schema's documentation.

Use the file and half-open UTF-16 offsets to identify a block. The compiler supplies its host
and the parser supplies the independent comment list. Two adjacent blocks retain both ranges.
A header belongs to the file. Signatures and declarations can refer to the same export.
Private blocks retain their host range even without an API ID. Forwarded names point to the
defining declarations, including names from wildcard exports.

For each API, compare `expected` with resolved `see` destinations. An inline mention alone leaves
the direction in `missing`. This inventory measures destinations. Reviewing the purpose of a
link and enforcing the law are later work. A barrel's missing-record diagnostic clears only
when the defining program proves the pair at the same file and offsets.

## Verification

The workspace run on the step 3 sources based on `cbf1a794de` accounted for 5,892 Git paths.
Of 5,768 reviewed modules, 3,351 were in the reference model and 2,417 were review-only.
The 124 exclusions comprise 110 hashed kit files, 13 vendored design skill files and one
generated module. The 45,853 distinct blocks include 4,694 headers, 28,194 declarations,
2,794 signatures and 10,171 private blocks. Four unresolved exports in the Bombadil scratch
experiment remain visible. Step 4 owns the per-owner census.

Two consecutive runs produced identical bytes. The SHA-256 digest was
`24edec03b36fba675f9f350ce2d97b5f0918ec4ea42946f5afd1d9757727e863`.
Both sorted path lists matched, with no duplicate path or block identity.

Reproduce the comparison with an unchanged checkout and dependencies.

```sh
export LC_ALL=C
report=.data/docs/link-inventory.json
bun run beep docs link-inventory
cp "$report" .data/docs/first-inventory.json
bun run beep docs link-inventory
cmp .data/docs/first-inventory.json "$report"
git ls-files --cached --others --exclude-standard --deduplicate | grep -E '\.[cm]?[jt]sx?$' | sort > .data/docs/git-paths
jq -r '.files[].file,.excluded[].file' "$report" | sort > .data/docs/report-paths
cmp .data/docs/git-paths .data/docs/report-paths
```

The [fixtures](../../../packages/tooling/tool/cli/test/DocInventory.test.ts) exercise adjacent
blocks, strings, overloads, nested workspaces, declarations, tests, configs and exclusions.
They reject duplicate or unassigned entries. Both a syntax error and a deleted tracked file
fail the command while preserving the previous successful report.
