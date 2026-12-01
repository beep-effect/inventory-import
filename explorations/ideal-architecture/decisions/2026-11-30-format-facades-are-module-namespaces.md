---
type: Decision
title: "A format's facade is a module namespace, not a class of statics"
date: 2026-11-30
state: answered
reversal: "Restore the Csv and Xlsx classes of statics with a private constructor, and their import { Csv } / import { Xlsx } call sites."
---

Question: `Csv` (`packages/foundation/modeling/csv/src/Csv.ts`) and `Xlsx` (`…/xlsx/src/Xlsx.ts`) are classes of
statics with a private constructor, following beep-effect's facade rule 5 (`research/04-beep-direction.md`, "one
facade class of statics, named after the format"; `BRIEF.md`, `BRIEF-xlsx.md`). Should they be classes, or modules of
exported functions imported as a namespace, as Effect writes its own modules (`export * as CloudflareCluster from
"./CloudflareCluster.ts"`)?

Evidence: a two-file test (2026-11-30) bundled with the repository's esbuild and rolldown, importing only `parse`:
a class of statics kept an unused static's code in both bundles, since a class is one value and its static
initializers run when it is defined (`static readonly CsvFromString = Csv.fromString(…)` builds a codec on load); a
module namespace kept only `parse`. `packages/catalog/web/src/internal/reader.worker.ts` bundles `Csv` into the
browser and only reads. `Data.Class` was weighed first and rejected: everything it adds belongs to an instance, and
a facade has none.

Answer (Benjamin, 2026-11-30; "I chose; the agent recommended the same", reversing my earlier "keep the facade" of the
same day once the bundling test was shown): a format's facade is its module. `Csv.ts` and `Xlsx.ts` export their
operations as dual functions at module scope, and callers write `import * as Csv from "@beep/csv/Csv"` and
`import * as Xlsx from "@beep/xlsx/Xlsx"`; `Csv.parse(…)` still reads `Csv.parse(…)`. This overrides facade rule 5 for
this repository. beep-effect's `Toml` is not changed here.
