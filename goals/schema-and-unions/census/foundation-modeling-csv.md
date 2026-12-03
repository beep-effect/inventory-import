---
type: Reference
title: "Schema and unions, census of packages/foundation/modeling/csv"
description: The 6 places the census of 2026-11-30 found in packages/foundation/modeling/csv, each with its family, its cluster, what it does and the form proposed, and the state a lane gives it.
about: explorations/ideal-architecture
---

# Census of `packages/foundation/modeling/csv`

Read at `739d05b0`. Paths are from `packages/foundation/modeling/csv/`. The families, the clusters and the states are in
[SPEC.md](../SPEC.md). A lane changes only the last two columns of a line.

| # | Family | Cluster | Place | In | What it does today | Form proposed | Effort | Person sees it | State | Why kept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | U1 | C26 | `src/Csv.ts:205` | decodeInput | Branches CsvEncodingName by hand: encoding === "utf-8" (205) decides whether the bytes are UTF-8 validated, and mark.value !== "utf-8" (212) decides between CsvEncodingFromBom and validation. | CsvEncodingName.is["utf-8"] (LiteralKit guard) or a CsvEncodingName.match static that says which encodings are validated | S |  | moved |  |
| 2 | U7 | C26 | `src/CsvDiagnostic.schema.ts:428` | describeFinding | describeFinding branches CsvWarningFinding \| CsvFatalFinding with Match.type + Match.discriminatorsExhaustive("kind") because no single closed union of all ten finding kinds exists; CsvFatalFinding has nine members and lacks MixedTerminators, so CsvFatalFind… | A CsvFinding = LiteralKit([...all ten kinds]).mapMembers(() => Tuple.make(UnterminatedQuote, StrayQuote, TextAfterClosingQuote, RaggedRecord, MixedTerminators, InvalidUtf8, EmptyHeader, DuplicateHead… | S |  | moved |  |
| 3 | U5 | C26 | `src/internal/machine.ts:359` | Run.constructor / Run.snapshot | Unpacks the MachineMode tagged union by hand with state.mode.mode === "afterQuoteSpaces" ? state.mode.spaces : 0 (359), and rebuilds it with this.mode.current === "afterQuoteSpaces" ? AfterQuoteSpaces.make(...) : MachineMode.cases[...].make({}) (385). | MachineMode.guards.afterQuoteSpaces(state.mode) / MachineMode.match at the unpack; Mode.is.afterQuoteSpaces at the repack | S |  | moved |  |
| 4 | U1 | C26 | `src/internal/machine.ts:469` | Run.endRecord / plainStep / end | Branches the Mode LiteralKit by hand: this.mode.current !== "fieldStart" (469), === "fieldStart" (593, 612), === "quoted" (750), === "afterQuoteSpaces" (759), beside the Mode.match step table at 579. | Mode.is.fieldStart / Mode.is.quoted / Mode.is.afterQuoteSpaces from the LiteralKit, or fold the end() branches into a Mode.match | S |  | moved |  |
| 5 | U1 | C26 | `src/internal/machine.ts:499` | Run.endRecord / afterSpacesStep / end | Branches option literals by hand: config.blankLines === "skip" (499), config.ragged === "pad" (513, right after judgeRagged which already uses CsvRaggedRule.match), config.quotes === "strict" (719, 759), end !== "EndOfInput" on CsvRecordEnd (481). | CsvBlankLineRule.match / a padRagged static beside judgeRagged via CsvRaggedRule.match / CsvQuoteRule.match beside judgeQuote / CsvRecordEnd.is, per SF-8 | S |  | moved |  |
| 6 | U1 | C26 | `src/internal/writer.ts:31` | writeRecord | options.quoteStyle === "always" branches the CsvQuoteStyle literal ("minimal" \| "always") by hand, while its sibling CsvFormulaGuard has applyFormulaGuard via CsvFormulaGuard.match beside its schema. | applyQuoteStyle = CsvQuoteStyle.match({ minimal: () => needsQuotes(cell, delimiter), always: () => true }) exported beside CsvQuoteStyle in CsvOptions.schema.ts | S |  | moved |  |
