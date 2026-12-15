# Shelf counts as an OWL 2 projection

Count six units on shelf A1, then count zero. The same declaration answers two questions.

- **What can a count mean?** [Stock.ttl](Stock.ttl) and [Stock.ofn](Stock.ofn) describe one OWL 2 ontology in Turtle and Functional Syntax. A shelf has at most one current count, a nonnegative integer.
- **What is on A1 now?** The in-memory projection reads the events in order. A query for A1 returns `[]`, then `[6]`, then `[0]`. Recounting changes the facts and leaves both ontology files unchanged.

[Client mappings](clients/README.md) show how two clients can both call a place “Location 17” and get different counts from the same [observations](Counts.ttl). Only the selected Turtle mapping changes.

## Rename the implementation, keep the vocabulary

The aggregate used to be called `Shelf`. It is now `StorageBin`. North and South still query the same shelves. The [vocabulary](StockVocabulary.ts) owns the public namespace, classes, property and individual IRI builder. The [identity composer](internal/identity.ts) names the code that implements them.

| What changes independently | Example | Where it comes from |
| --- | --- | --- |
| Implementation identifier | `@inventory/scratchpad/StorageBin` | `$I.named("StorageBin", …)` |
| ID schema identifier | `@inventory/scratchpad/StorageBinId` | `$I.annotate("StorageBinId", …)` |
| Public class | `https://example.org/stock#Shelf` | `aboutClass("stock:Shelf")` |
| Public property | `https://example.org/stock#unitsOnHand` | `aboutProperty("stock:unitsOnHand")` |
| Physical shelf | `https://example.org/shelf/A1` | `shelfIri("A1")` |

[StorageBin.ts](StorageBin.ts) puts both identities on the ID schema. The identifier names the schema. Its vocabulary pointer says what the key identifies.

```ts
const StorageBinId = S.NonEmptyString.pipe(
  $I.annotate("StorageBinId", { description: "The key of a storage bin", ...aboutClass("stock:Shelf") })
)
```

[Stock.ts](Stock.ts) reads that pointer with `readSchemaMark` and the units field's property pointer with `readKeyMark`. Each reader checks its own registry. A missing or misplaced pointer stops the projection. The ontology uses the resolved class for the declaration, property domain, subclass axiom and exported facts. The field's schema supplies the XSD range and its description supplies the comment.

`Facts.Projection` still subscribes to the actual `StorageBin` aggregate. The [test](../experiments/identity-ontology-as-projection/test/IdentityOntologyAsProjection.test.ts) waits for each receipt before reading the store. The original Turtle, Functional Syntax and counts snapshots guard the published identifiers. A code rename should pass all three without regenerating them.

This example starts with fresh in-memory streams. Alchemy uses the aggregate name in stream keys. For an existing event store, preserve the persisted aggregate name or migrate its streams separately. A change in the meaning of a public term also needs a vocabulary decision.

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
