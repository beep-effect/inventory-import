---
type: History
title: Mutants where no proof reads the code
description: Step 8's second lane. The runner takes a mutant with no proof, held by the stories alone, and a package two folders deep, so the contracts, access-domain and @inventory/review can have mutants.
from: goals/reference-grade
---

# Mutants where no proof reads the code

Step 8 asks for `mutants:sample` in every `*-domain` and `*-contract` package and in `@inventory/review`. Five of
them have no proof file: access-domain, access-contract, catalog-contract, usage-contract and review. The runner
required one for every mutant (`Mutant.proof`), and it refused a package less than three folders below the root
(`packages/review` is two).

## What changed

- `Mutant.proof` is optional (`S.OptionFromOptionalKey`). A mutant with no proof runs the package's stories alone:
  vitest is given only the story files, the report has no proof to read, and only a story can hold it (`story`,
  `neither`, `timeout`, `error`). A mutant kept as `rule` with no proof is not run and fails the run ("kept as held by
  a rule with no proof: only a proof can show a rule broken").
- The baseline runs once per proof, and once for the stories alone when some mutant has no proof (`baseline the
  stories alone pass`). A run's `FAIL` line says what it ran: "Ran test/X.prove.test.ts and the stories" or "Ran the
  stories alone".
- `--proof-limit` changes only a proof that is there.
- A package two folders deep has its copies made in `.scratch` itself, one folder below the root as the package is.
  Less than two is refused.
- The model-inputs law (`ModelInputs.check.ts`) walks from each mutant's proof only where there is one.
- The catalog's `mutants/README.md` says when `proof` may be left out.

## Checked

- `test/Mutants.test.ts`: 36 pass. That includes a new case of three mutants with no proof: one held by its story
  is the same, one no story sees is `neither`, one kept as `rule` is not run. The files given to vitest are the story
  file alone. The depth test now covers a two-deep package and refuses a one-deep one.
- `test/ModelInputs*` and `test/PatchMutants.test.ts` pass, and `bun run check` in the CLI passes.

Each package's mutants follow, one pull request each, with their first run recorded.
