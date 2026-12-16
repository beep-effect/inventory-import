# @beep/oxigraph

Run SPARQL queries over RDF datasets with the Oxigraph WebAssembly store

## Use

```ts
import { OxigraphSparqlQueryServiceLive } from "@beep/oxigraph/OxigraphSparql"
```

## Boundaries

Answers the `SparqlQueryService` contract of `@beep/semantic-web` for SELECT, ASK and CONSTRUCT queries; the engine is
imported on the first query. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the source and tests. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/OxigraphSparql.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
