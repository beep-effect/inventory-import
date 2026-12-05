---
type: Decision
title: "`@beep/csv` against `effect/encoding/Csv`: the engine stays, the channels go"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/EffectIdioms/EffectModuleNeeds.data.ts#BEEP_MODULE_OVERLAY
---

I asked how much of `packages/foundation/modeling/csv` Effect's own `effect/encoding/Csv` could replace. The agent read
both (effect 4.1.7, every export of the module `@stability unstable`), the package's tests, its one caller and the
logs. Its finding: about a sixth of the package's 3,795 source lines, and none of what the app runs. The app's one
caller (`packages/catalog/web/src/internal/spreadsheet/csv.ts`) calls `Csv.parseBytesInPiecesResult` with the default
options, and needs what Effect's module does not have: reading past a stray quote with a warning, ragged rows kept, the
delimiter found from the file, the Windows-1252 fallback, a row number on a finding, progress after each piece, and
limits on rows, cells and bytes. Effect's parser fails the whole stream on the first oddity, reads UTF-8 only, takes one
fixed delimiter and gives a row that parsed no position.

Three questions, asked by dialog. I chose; the agent recommended the same each time.

- Does the lenient engine stay ours? Options: "Keep ours, Effect stays the oracle (Recommended)"; "Effect for strict,
  ours for lenient"; "Replace the engine with Effect's". Answer: it stays. This reaffirms "CSV default" (2026-11-18, in
  this packet's `DECISIONS.md`): lenient by default, each oddity a diagnostic, strict an option tested against Effect's
  `Csv` in `test/oracle.property.test.ts`. Rejected: delegating strict mode, since it makes two parsers, leaves the
  oracle comparing Effect with itself and has "reads the same whole or in pieces" proven twice; replacing the engine,
  since it refuses the files a person brings and fails the papaparse parity test.
- What happens to the part nobody calls? Options: "Delete channels and decodeSchema (Recommended)"; "Delete all of it,
  codecs too"; "Rebuild the channels over Effect's"; "Keep it all and fix the 13 bugs". Answer: `Csv.decodeString`,
  `Csv.decode`, `Csv.decodeSchema`, `Csv.encodeString` and `Csv.encode` are deleted with their tests, and the package's
  documents point strict streaming at `effect/encoding/Csv`. The one-shot codecs stay (`fromString`, `CsvFromString`,
  `fromBytes`, `recordsFromString`, `schema`, `bind`), so the promotion over beep-effect's `@beep/schema/Csv` keeps its
  codec. Of the 22 findings held for me in `goals/package-quality-loop/held.md`, 13 are in code nothing calls; by the
  agent's count ten of them are in the deleted members and close with them, and the three in the header codec stay
  held.
- Do the two "not imported" downloads write through the package? Options: "Both through Csv.stringify, CRLF
  (Recommended)"; "Leave both as they are"; "Through Effect's encodeString". Answer: `notImportedCsv`
  (`packages/catalog/domain/src/Review/NotImported.rules.ts`) and `heldCsv`
  (`packages/review/src/internal/draft/words.ts`) both write through `Csv.stringify`: minimal quoting, CRLF. The review
  region's file changes from LF to CRLF and a cell holding a bare carriage return is now quoted; no cell's text
  changes. This answers the item the brief left open ("No writer switch in the app ... until Benjamin decides"); what
  the files add for a spreadsheet program is the product decision
  `decisions/2026-11-29-not-imported-downloads-a-bom-and-no-formula-guard.md`.

Not built yet. Not checked by running code: the comparison is from reading both sources.

Reverse: the deleted members are in git history at the commit before the deletion; the two writers' own quoting is
`csvCell` and `csvField` in the same history. Revisit the first answer if Effect's `Csv` gains a lenient mode with
diagnostics and positions on parsed rows.
