---
type: Research
title: How to audit one Record export
description: Reproduce the search corpus and capture a migration site, a negative control or an unresolved candidate.
---

# How to audit one Record export

Freeze source at `b2e5a1892d4399060cef1ff428bbfec09ade83c5`. Use the assigned
effect-record worktree. Read the [export inventory](01-exports.md), installed
`node_modules/effect/src/Record.ts` and [import standard](../../../docs/standards/effect-imports.md).
The local reference informs discovery. Installed Effect 4.2.1 decides what compiles.

## Specialist instructions

Own one qualified symbol. Search all paths in `.scratch/record/files` with
`xargs -d '\n' rg -n --no-heading -e 'pattern' < .scratch/record/files`
or equivalent. Search for intent even where no Record import occurs.
Include native forms, other Effect modules, dual calls, pipes, local aliases,
computed keys, intermediate bindings and helpers. Follow definitions to callers.
Inspect actual matches. Distinguish examples, checker fixtures, generator inputs,
protected sources and working code. Treat [earlier accumulation seeds](../../../goals/pure-accumulation/inventory/Record.md)
as leads only. No edits outside your two scratch outputs. No commits or further delegation.

1. Write `.scratch/record/<symbol>.tsv` (unqualified leaf name, no header).
   One occurrence per line, eight tab-separated fields. No embedded tabs, newlines or Markdown links.
   Use repo-relative paths and exact current source line numbers.

       path    line    enclosing binding    disposition    current expression or shape    replacement    parity evidence or rejection reason    test to run or add

   Dispositions are `accept` (specific safe migration), `review` (name the unresolved fact),
   `reject` (specific lookalike) and `example` (separate executable documentation).
   Include every plausible migration, even if another symbol competes. Record representative negatives per family.
   An empty file is valid after a negative search. Never invent a hit to meet a quota.
2. Write `.scratch/record/<symbol>.txt` with concise reproducible queries, coverage,
   counts by disposition, gaps and false-positive classes. Return a short summary.

Check callback argument order, short-circuiting, access timing, getters and mutation,
key widening, optional fields, inherited and symbol keys, collisions, prototype behavior,
identity and allocation, and meaningful failures. Keep schema-owned operations.
A homogeneous dynamic dictionary may use R.getSomes. A heterogeneous struct needs
its precise key/value relationships. Check which helpers this repo actually ships.
A generic Record type, a spread, a literal or an indexed access alone proves nothing.

## Corpus

Run from the repository root on the pinned tree with an empty scratch directory.
The list includes tests, tooling, configs, hidden paths and scratchpad. Of 6,342
tracked TypeScript paths, 115 match the three foundation vendor manifests
and two belong to the external ontology skill. This leaves 6,225 search paths.
Only 877 of those contain the exact double-quoted module string.
The [kit reader](../../../packages/tooling/tool/cli/src/commands/Laws/internal/kit.ts)
distinguishes hash-protected files from local additions. Check provenance within
the search set too. Trace generated output to its generator and review executable
examples separately. Standalone JavaScript is outside migration. In particular
the theme bootstrap assigns to the global window before application imports.

```sh
mkdir -p .scratch/record
git ls-files '*.ts' '*.tsx' '*.mts' '*.cts' | LC_ALL=C sort > .scratch/record/all
git ls-files 'packages/foundation/**/vendor.json' | while read -r manifest; do
  jq -r --arg dir "${manifest%/*}/" '.files[] | $dir + .path' "$manifest"
done | LC_ALL=C sort -u > .scratch/record/kit
LC_ALL=C comm -23 .scratch/record/all .scratch/record/kit | grep -v '^\.agents/' > .scratch/record/files
```

Recheck ownership before reusing the exclusions on a different revision.
