---
type: History
title: Which model changes invalidate a cached proof or search
description: Access missed eight task inputs for file kinds it did not yet use. Turbo now sees the required endings in all four domains.
---

# Which model changes invalidate a cached proof or search

On December 21 at `a04ec2c364` the import law passed. It checks the files a model
actually reaches. I also checked which files Turbo would read if a new block appeared.

## The missing inputs

I placed one temporary TypeScript file per ending under `src` in Access, Catalog,
Knowledge and Usage. I used `turbo run prove verify mutants mutants:sample --dry=json`
with a filter for each domain package. I compared the file names in each task's
`inputs` with the following requirements from tests-07.

| Task | Required endings | Missing before the change | Missing after |
| --- | --- | --- | --- |
| prove | context, middleware, schema | Access omitted schema | None |
| verify | the three above plus view, query, projection, stream, policy, saga, external, api, rewrite and compaction | Access omitted stream, policy, saga, external, rewrite, compaction and schema | None |
| mutants and mutants:sample | the same thirteen as verify | None | None |

Only [the Access inputs](../../../packages/access/domain/turbo.json) changed.
There were no existing Access source files with the omitted endings. The two mutation
tasks already read the entire source tree. All twelve task hashes in the other three
domains matched their original values.

## Change one file at a time

With the corrected configuration fixed, I added a comment to one temporary Access
file, read the four task hashes and restored the file before changing the next one.
All thirteen edits changed the hashes for Verify and both mutation tasks. Only edits
to context, middleware and schema changed the proof hash. Restoring every file
restored all four baseline hashes. I removed the temporary files.

All 13 [model input tests](../../../packages/tooling/tool/cli/test/ModelInputs.test.ts)
passed. The negative fixture imports `Totals.view.ts` and requires the refusal to name
the missing `src/**/*.view.ts` glob. On the clean source tree with the corrected
inputs, `bun run beep laws model-inputs` followed 1,069 starting points to 1,080
files and found no gaps. The dry runs checked cache keys without executing proofs,
searches or mutants.
