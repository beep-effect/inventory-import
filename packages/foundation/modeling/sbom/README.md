# @beep/sbom

Represent a CycloneDX bill of materials and inspect required metadata.

## Use

```ts
import * as Sbom from "@beep/sbom/Sbom"
```

## Boundaries

A document describes components. Its contents alone do not verify the origin of an artifact.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Sbom.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
