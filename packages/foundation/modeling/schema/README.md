# @beep/schema

Define reusable Effect schemas with the vendored helpers used by the format packages.

## Use

```ts
import { LiteralKit } from "@beep/schema/LiteralKit"

const Status = LiteralKit(["open", "closed"])
```

## Boundaries

This is a vendored subset. Change copied code upstream. Run the vendor commands below from the repository root.

## Verify

Run `bun run check` and `bun run test` in this directory. From the root, run `bun run --cwd . beep vendor check` to compare recorded hashes.

## Related docs

- [Provenance and local files](vendor.json)
- [License](LICENSE)

## Vendored subset

The part of beep-effect's `@beep/schema` that inventory-import's format packages use, copied from beep-effect commit
`aeeca4c81468` (`packages/foundation/modeling/schema`). beep-effect publishes none of its kit packages, so the subset lives
here under the same name and the same export subpaths, and is replaced by the published package when one exists.

- **Do not edit** `src/` or the copied tests. Change the code in beep-effect and run
  `bun run --cwd . beep vendor sync --from <beep-effect checkout>` again.
- `vendor.json` records the commit and, for every copied file, the SHA-256 of the upstream file and of the copy (each
  copy starts with one provenance line, which the hash leaves out). `bun run --cwd . beep vendor check` fails when they differ.
- Copied tests have their imports of beep-effect's test runner and run-count helper rewritten (each rewrite is listed
  in `vendor.json`); `test/support/fcRuns.ts`, when present, stands in for the run-count helper.
- A source file, or a copied test beyond its rewrites, differs from upstream only by a patch
  `bun run --cwd . beep vendor sync` applies (`sourcePatches`), recorded with its reason under `patches` in
  `vendor.json` and named in the file's first line.
- `src/Cap.schema.ts`, exported as `@beep/schema/Cap`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `src/FileType.schema.ts`, exported as `@beep/schema/FileType`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `src/PosInt.schema.ts`, exported as `@beep/schema/PosInt`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `src/Wire.schema.ts`, exported as `@beep/schema/Wire`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `src/internal/identity.ts`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `src/internal/mimeTypes.supplement.json`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `src/internal/mimeTypes.supplement.ts`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `src/internal/mimeTypes.ts`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `test/Cap.test.ts`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `test/FileType.types.ts`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `test/LiteralKitGuard.test.ts`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `test/LocalDate.calendarDay.types.ts`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `test/Wire.openapi.test.ts`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `test/Wire.test.ts`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- `test/support/openApiDocument.ts`, exported as `@beep/schema/OpenApiDocument`, is not copied: it is inventory-import's own file,
  listed under `local` in `vendor.json`. `bun run --cwd . beep vendor sync` keeps it, its export and its `local` entry.
- Licensed under MIT, as the package's own LICENSE file in beep-effect says (`LICENSE`, copied unchanged).
