# @beep/rdf-canonize

Canonicalize RDF datasets with the rdf-canonize implementation of RDF Dataset Canonicalization

## Use

```ts
import { CanonicalizationServiceLive } from "@beep/rdf-canonize/adapters/canonicalization"
```

## Boundaries

Answers the `CanonicalizationService` contract of `@beep/semantic-web`: `rdfc-1.0` runs the RDFC-1.0 port of
`@beep/rdf`, `lexical-sort-v1` sorts the quads and writes them with rdf-canonize's N-Quads writer, and a fingerprint
is the SHA-256 of the canonical text. The rdf-canonize typing lives in `types/`. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the source and tests. Run `bun run test` for the local test suite, which
compares the port with rdf-canonize's own `canonize` on generated datasets.

## Related docs

- [Entry point](./src/adapters/canonicalization.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
