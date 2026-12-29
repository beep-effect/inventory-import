---
type: History
title: Follow a schema to its encoded input and back
description: Merge-base gate evidence and the public and internal destinations for the navigation checks.
---

# Follow a schema to its encoded input and back

[Step 3](../PLAN.md) merged in [#1933](https://github.com/beep-effect/inventory-import/pull/1933)
as `2becdf5`. [Hosted CI](https://github.com/beep-effect/inventory-import/actions/runs/49635993999)
passed on `bbeb2d2`, including the CLI regression fixtures for offsetting repairs, renames,
unavailable comparisons and unchanged debt. The
[documentation job](https://github.com/beep-effect/inventory-import/actions/runs/49635993999/job/152875547893)
reported zero strict link findings, 9,584 missing directions, zero repeats and four deferrals.
No new missing direction blocked the merge.

## Navigation checks

The [public example](../../../packages/access/domain/src/AccessState.memory.ts) links the schema
that derives a lookup key to the input fields a caller supplies. The
[hosted reference test](../../../apps/docs/test/Reference.hosted.test.ts) checks both directions
under `/reference/@inventory/access-domain/modules/AccessState.memory/`. The destination IDs are

- `RootDeclaration:Value:@inventory/access-domain/AccessState.memory.SeedAccount`
- `NamespaceDeclaration:Type:@inventory/access-domain/AccessState.memory.SeedAccount.Encoded`

Each HTML fragment is `#api-` followed by the base64url encoding of the destination ID.
Chromium follows each link with JavaScript disabled and reads the target heading. In
`index.md` each declaration's See also section must point to the opposite HTML fragment.
In JSON-LD each declaration's canonical URL must have a `https://schema.org/relatedLink`
edge to the other URL.

The [internal example](https://github.com/beep-effect/inventory-import/blob/5bd6cc8e15/packages/access/domain/src/internal/peopleAudit.ts) stays out of
the public reference. The [hover test](../../../packages/tooling/tool/cli/test/DocCompanions.slow.test.ts)
requests TypeScript Quick Info on the class `Said` and its namespace interface `Said.Encoded`.
Each see tag must navigate to the other declaration's file and exact source span.

## Hosted results on `b812fb4`

Both [reference tests](https://github.com/beep-effect/inventory-import/actions/runs/49677137318/job/153023084468)
passed, including both directions in HTML, Markdown and JSON-LD. Both tests in
`DocCompanions.slow.test.ts` passed, including both internal hover destinations. The
[slow test job](https://github.com/beep-effect/inventory-import/actions/runs/49677137318/job/153023084324)
failed when a separate generated-pages test timed out.

The [documentation laws](https://github.com/beep-effect/inventory-import/actions/runs/49677137318/job/153023084274)
were cancelled during `doc-ledgers:check`.

## Hosted results on `08c0b18faa`

[Step 4](https://github.com/beep-effect/inventory-import/pull/1952) merged as `77f2174`.
After the DOC-9 and skill edits, the [root laws](https://github.com/beep-effect/inventory-import/actions/runs/49694553300/job/153078323525)
ran the CLI's `docs check` and passed, checking 3,452 documents and 13,151 repository links.
The [documentation laws](https://github.com/beep-effect/inventory-import/actions/runs/49694553300/job/153078323441)
passed with 9,622 missing directions, zero repeats and four deferrals. The missing directions
are the workspace count at this revision. The gate compares individual directions across revisions.

Both [reference tests](https://github.com/beep-effect/inventory-import/actions/runs/49694553300/job/153078323689)
passed again. The [slow suite](https://github.com/beep-effect/inventory-import/actions/runs/49694553300/job/153078323656)
also reported both companion tests passing. The suite itself failed on generated-page merge hooks.
The [CLI job](https://github.com/beep-effect/inventory-import/actions/runs/49694553300/job/153078323723)
reported the shared Fleet fixture and publication failures. The navigation checks above ran
independently of those failures.
