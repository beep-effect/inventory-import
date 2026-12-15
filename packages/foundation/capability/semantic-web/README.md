# @beep/semantic-web

Validate RDF data against SHACL shapes.

## Use

```ts
import * as ShaclValidation from "@beep/semantic-web/services/shacl-validation"
```

## Boundaries

The caller supplies the graph and shapes. Validation covers the supplied constraints.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/services/shacl-validation.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
