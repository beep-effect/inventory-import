# @beep/types

Share array and string types across packages without adding runtime dependencies.

## Use

```ts
import type { TArray } from "@beep/types"

type Column = TArray.Elem<readonly ["id", "name"]>
```

## Boundaries

This is a vendored subset. Change copied code upstream. Run the vendor commands below from the repository root.

## Verify

Run `bun run check` and `bun run test` in this directory. From the root, run `bun run --cwd . beep vendor check` to compare recorded hashes.

## Related docs

- [Provenance and local files](vendor.json)
- [License](LICENSE)

## Vendored subset

The part of beep-effect's `@beep/types` that inventory-import's format packages use, copied from beep-effect commit
`aeeca4c81468` (`packages/foundation/primitive/types`). beep-effect publishes none of its kit packages, so the subset lives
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
- Licensed under MIT, as the package's own LICENSE file in beep-effect says (`LICENSE`, copied unchanged).
