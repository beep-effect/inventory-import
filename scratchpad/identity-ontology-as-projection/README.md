# Shelf counts as an OWL 2 projection

Count six units on shelf A1, then count zero. The same declaration answers two questions.

- **What can a count mean?** [Stock.ttl](Stock.ttl) and [Stock.ofn](Stock.ofn) describe one OWL 2 ontology in Turtle and Functional Syntax. A shelf has at most one current count, a nonnegative integer.
- **What is on A1 now?** The in-memory projection reads the events in order. A query for A1 returns `[]`, then `[6]`, then `[0]`. Recounting changes the facts and leaves both ontology files unchanged.

[Client mappings](clients/README.md) show how two clients can both call a place “Location 17” and get different counts from the same [observations](Counts.ttl). Only the selected Turtle mapping changes.

## Follow the value

1. [Shelf.ts](Shelf.ts) names `S.Natural` with `$I.annotate("Units", …)`. The command and event share the same fields. The aggregate starts with no observation and records each accepted count.
2. [Stock.ts](Stock.ts) passes `Shelf` and `ShelfCounted.fields.units` to the [ontology library](../experiments/ontology/index.ts). The aggregate supplies the domain, the schema supplies the range, and the key description becomes an OWL comment. The mapping explicitly chooses the property name and its functional characteristic.
3. `Ontology.on` selects the units from the event. `Facts.Projection` subscribes to the aggregate, and `Facts.toLayer` writes to the graph's memory store. The [test](../experiments/identity-ontology-as-projection/test/IdentityOntologyAsProjection.test.ts) waits for each command receipt with `ShelfFacts.caughtUp` before querying the store.

[The identity composer](internal/identity.ts) names TypeScript declarations and services. For example, `$I.named` gives the event the identifier `@inventory/scratchpad/ShelfCounted` while its event tag stays `ShelfCounted`. The public vocabulary has its own namespace, `https://example.org/stock#`. Shelf key `A1` identifies one individual.

## Read the axiom

```text
SubClassOf(:EmptyShelf DataHasValue(:unitsOnHand "0"^^xsd:integer))
```

Every `EmptyShelf` has a count of zero. The axiom goes one way. To find shelves observed at zero, the test queries the same `zeroCount` restriction directly. An uncounted shelf has no known value. The memory store replaces an old value on write. In OWL, asserting both 6 and 0 for the same functional property would make the ontology inconsistent.

## Run from the repository root

```sh
bun run beep scratch test identity-ontology-as-projection
bun run beep scratch check
```

To try a change, edit the description on the `units` field and run the test again. Both snapshot diffs should show the new comment. Regenerate the files after reviewing the change.

```sh
bun run --cwd scratchpad tests experiments/identity-ontology-as-projection/ --update
```
