---
type: Research
title: What a reader can follow today
description: How Effect connects related APIs, which links the repository checks and where companion coverage is missing.
---

# What a reader can follow today

## Three different reader questions

In Effect's [Schema.ts](https://github.com/Effect-TS/effect/blob/1d63cd583bc7b328269d07abee9e9f94465b7068/packages/effect/src/Schema.ts)
at the supplied checkout, 574 lines contain `{@link ` and 175 start with a JSDoc star and `@see`.
These are line counts. They overlap. The [earlier survey](../../documentation/research/02-effect-jsdoc-conventions.md)
covers the wider library at a different revision.

- **Which failure behavior do I need?** Lines 236–289 connect `make`, `makeOption` and `makeEffect`.
  Each destination explains what happens to validation errors. The return type alone would make a poor caption.
- **Which side am I changing?** Lines 698 and 731 point from `annotate` to `annotateEncoded` and back.
  The reason changes with the direction.
- **What can I extract?** Around lines 1080–1096, `Codec` contrasts `Schema` inline, then offers qualified
  targets such as `Codec.Encoded` and the service types. The member at lines 1005–1024 has no reciprocal
  tag. Our two-way rule goes further. Keep this repository's `for` syntax and existing tag set.

## A first pair in this repository

At inventory-import commit `372e3164b0`, [AccessState.memory.ts](../../../packages/access/domain/src/AccessState.memory.ts)
contains both `MemoryAccount.Encoded` (interface) and `SeedAccount.Encoded` (alias).
The latter picks three fields from the former. The owner derives a lookup key. Neither block of
the seed pair offers the reader that trip. Keep the existing leads and categories. Add these lines
to the respective blocks.

| Source | Proposed line |
| --- | --- |
| `SeedAccount` | `@see {@link SeedAccount.Encoded} for the three fields a seed supplies before the lookup key is derived.` |
| `SeedAccount.Encoded` | `@see {@link SeedAccount} for the schema that derives the lookup key from the supplied email.` |

Linking back to `MemoryAccount` instead would resolve and still send the reader to the wrong owner.
The [one-record decision](../../documentation/decisions/2026-12-03-a-shape-is-one-record-and-every-export-has-a-category.md)
still applies. The value owns the shared block. Neither the same-name type nor the namespace wrapper
gets another heading. [DocSource.rules.ts](../../../packages/tooling/tool/cli/src/commands/Docs/DocSource.rules.ts)
merges those twins and retains declarations inside the namespace.

## How much work is there?

At that commit, these searches over tracked TypeScript and TSX yielded 5,503 files, 5,393 possible
`Encoded` declarations and 30 lines beginning with a JSDoc `@see` tag, respectively.

```sh
git ls-files '*.ts' '*.tsx' | wc -l
git grep -Eh '^\s*(export )?(type|interface) Encoded\b' -- '*.ts' '*.tsx' | wc -l
git grep -Eh '^\s*\* @see ' -- '*.ts' '*.tsx' | wc -l
```

The searches include fixtures and private declarations, miss other extensions and cannot pair records.
Do not subtract the last two numbers. Only a model census can give a missing-direction count.

## Where the existing checks stop

[DOC-1, DOC-4 and DOC-9](../../../docs/standards/documentation.md) govern ownership, tags and purposes.
[DocBlock.rules.ts](../../../packages/tooling/tool/cli/src/commands/Docs/DocBlock.rules.ts) checks a nonempty
purpose after `for`. [DocLinks.check.ts](../../../packages/tooling/tool/cli/src/commands/Laws/DocLinks.check.ts)
checks links written in headers and declarations, including inline references. It cannot report a link
that was never written. The prose of DOC-9 describes only the tag form. Clarify inline usage there and
in the documentation skill when implementing the decision.

[DocLinks.rules.ts](../../../packages/tooling/tool/cli/src/commands/Docs/DocLinks.rules.ts) can use a
declaration or fall back to a name. [DocLaw.task.ts](../../../packages/tooling/tool/cli/src/commands/Laws/DocLaw.task.ts)
can consult other packages' targets. A unique name match alone cannot establish a companion relationship.
[DocBlock.test.ts](../../../packages/tooling/tool/cli/test/DocBlock.test.ts) already exercises link parsing and
fences. Extend those tests and the [law tests](../../../packages/tooling/tool/cli/test/DocLaws.test.ts) before
turning coverage on.

## Trial on the access domain

On 2026-12-15 I ran `bun run beep docs model --package packages/access/domain` in the worktree.
The unchanged package yielded 53 modules, 226 records and zero links. The model listed two twins
on `SeedAccount` and gave its member a separate record with `parentApiName` equal to `SeedAccount`.

I temporarily inserted the two proposed lines above and reran extraction. The model kept 226
records. Both links resolved. I checked their destination IDs under `@inventory/access-domain`.

| Source | Resolved destination within the package |
| --- | --- |
| `SeedAccount` | `NamespaceDeclaration:Type` for `AccessState.memory.SeedAccount.Encoded` |
| `SeedAccount.Encoded` | `RootDeclaration:Value` for `AccessState.memory.SeedAccount` |

With only a deliberately wrong forward link to `MemoryAccount.Encoded`, the extractor also reported
one resolved link and no unresolved links. Its destination was the other interface. A coverage test
must still report both missing directions for the seed pair. I restored the source, verified the
empty source diff and regenerated the zero-link model. This tested model resolution only. The proposed
missing-link check, rendered destinations and editor behavior remain to be tested.
