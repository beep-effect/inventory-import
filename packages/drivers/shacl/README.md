# @beep/shacl

Validate RDF datasets against SHACL shapes with shacl-engine

## Use

```ts
import { ShaclValidationServiceLive } from "@beep/shacl/ShaclValidation"
```

## Boundaries

Answers the `ShaclValidationService` contract of `@beep/semantic-web`; the engine and its RDF/JS packages are imported
on the first validation. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the source and tests. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/ShaclValidation.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
