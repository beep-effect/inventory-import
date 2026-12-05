---
type: Reference
title: Choosing a traversal for an empty-seeded result
description: Collection choices from the migration, their observable behavior, and pitfalls in the installed Effect version.
about: goals/pure-accumulation
---

# Choosing a traversal for an empty-seeded result

The [trait](../../.agents/traits/derive-traversal-results.md) asks what a traversal produces. The table gives examples verified against the installed Effect 4.2.0 source. The [module reports](INVENTORY.md) include coordinates in the reference checkout and in the installed package.

| When reading the original code | Operation and example |
| --- | --- |
| One value for each input | Use `A.map`. A row-total or scalar maximum often needs only `A.reduce` and a fixed-size state. Preserve the old initial value when an empty input has meaning. |
| Some inputs produce no value | Use `A.filterMap` with a Result or an adapted Option reader. Preserve any useful failure as a value. For T3 witness pages, `A.partition` returns accepted pages and unread diagnostics in their respective input order. |
| Later output depends on what came before | Use `A.mapAccum` for a new state and output at each step. The translation catalog resets its expression counts at each markup token and emits the final group even when it is empty. |
| The output is keyed | Build entries and use `R.fromEntries` when the last duplicate wins. When the first wins, group by key and select the first element. Numeric-looking keys enumerate in JavaScript property order. For a tie resolved by encounter order, retain the first position explicitly. |
| Only the first success or failure is observed | Use a lazy iterable or the owning short-circuiting traversal. Arrays created by an eager map can run readers for inputs the original code never reached. This matters in AST scans with a shared work budget. |
| Every element requires I/O | Collect with sequential `Effect.forEach`, reduce with a lazy seed, or unfold pages through a stream. Finish the prior read before the next starts. An empty page can still have a continuation token. |
| A stream, scanner or foreign visitor owns the iteration | Separate the outputs from the cursor, parser mode and subscription lifetime. A caller can collect a yielded sequence once while the iterator retains its position. A synchronous compiler callback may need an adapter to preserve its precise child order. |

## Cost and representation

- When branches of an `A.mapAccum` callback emit different members of a tagged union, annotate the returned tuple with the full output type. The XLSX minute resolver returns `readonly [string, DateToken]` because its first branch narrows the token to text or meridiem while later branches emit calendar fields.
- Appending to a new array or spreading a record on every iteration copies the growing prefix. Prefer a collecting transform, one final entry construction, or a persistent collection for incremental lookup.
- `A.makeBy` and `Iterable.makeBy` normalize a supplied count to at least one in this pin. Guard zero when replacing an empty loop. `A.dedupe` uses hash buckets and preserves encounter order here. `A.dedupeWith` searches earlier values using the supplied equivalence.
- A HashMap's iteration order and equality can differ from a native map. Check the winner and its position separately when overwrites and ties affect output. An array of keys or a stored first position can preserve the contract.
- A typed array, byte offset and public record prototype can be observable. Use `Bytes.concat` when the contract requires bulk byte copies. The [OpenAPI decision](../../explorations/traits/decisions/2026-12-05-openapi-component-keys.md) explicitly chooses own data properties for reserved names.
- Use domain-specific modules when the problem has their semantics. An RFC 6901 pointer, JSON Patch operation, stored stream pull, text edit, graph edge and trie prefix each imply a different operation. The reviewers documented where those representations fit and where a simpler collection operation met the contract.

## Reviewing a migration

- When two traversals share the same cursor and termination rule, keep that logic in one place. The erase and replay handlers both follow R2 listing cursors, including across empty pages. The JSONC comment and trailing-comma passes both copy quoted strings verbatim, but each owns how far to advance over other tokens.
- Compare a visitor's branches and nesting with the base when moving it to a generator. In the identity law, import declarations have their own ordered stream of findings. Destructured bindings yield their name, node and property together so the caller can index them in encounter order. Both changes arose from the [hosted Fallow review](https://github.com/beep-effect/inventory-import/pull/1204#issuecomment-7433190904).
- Mutation fixtures locate a fault by its source text. When a loop becomes a transform, update fixtures for the same fault in both the sample and the full catalog. For example, the leave-out mutant now discards a successful row write from the filter, and the decision-delta mutant still hides every set-and-clear conflict. Keep the stories that detect each fault.
- When a traversal both reads tokens and formats its result, give each operation an explicit contract. The D1 reader labels SQL characters with their quoting or comment context, then a separate fold applies spacing. This keeps doubled quotes, comment endings, and whitespace inside literals testable independently of identifier formatting.
