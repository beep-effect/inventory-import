# Mutants of the catalog's contract

What the contract's tests are worth, measured by breaking its rules on purpose. The runner, the classes (`rule`,
`proof`, `story`, `neither`, `timeout`, `error`), how a run compares with what each mutant keeps, and how to add one
are the review's: `packages/catalog/domain/mutants/README.md`. This page says only what is here.

A contract has no proof: no prover reads a schema. So no mutant here names a `proof`, each runs the stories alone,
and each is kept as `expect: "Story"`. `mutants.json` holds 39 mutants, each run against the 20 test files it names in
`stories`: every test file of the package. The whole suite runs in about 2 s, so nothing is left out to save time.

Each mutant is a change a person importing a file would feel: a bound moved, a check removed, a normalisation dropped,
a value worked out wrongly.

| Target | File | What is changed |
| --- | --- | --- |
| `ItemFields` (10) | `src/Item/values/ItemFields.value.ts` | the SKU's form taking lower case, the name's 120 characters and its "not only spaces", tags each once, trimmed, in lower case, the empty ones dropped and the twice ones collapsed, a fourth vendor, two preferred vendors on a write |
| `UnitCost` (4) | `src/Item/values/UnitCost.value.ts` | a cost with five decimals or below zero, a cost added up in hundredths (`decimalUnits`), a total shown without its cents (`unitsToDecimal`) |
| `Count` (3) | `src/Item/values/Count.value.ts` | a stock number that is a fraction, below zero, or past what stays exact |
| `Dimensions` (1) | `src/Item/values/Dimensions.value.ts` | a measurement of zero |
| `IsoDate` (2) | `src/Item/values/IsoDate.value.ts` | a year before 1000 taken as a day, a test day drawn before year 1000 left there (which days exist is `CalendarDay`'s, tested in beep-effect) |
| `skuKey` (4) | `src/Item/SkuKey.rules.ts` | the key keeping case, keeping spaces, trimming only the ends, dropping the hyphen (punctuation is kept: SHH-9574 and SHH9574 are two items) |
| `StagedTable` (3) | `src/Staging/values/StagedRow.value.ts`, `src/Staging/Staged.read.ts`, `src/values/RowNumber.value.ts` | 201 columns, 50,001 rows, row 0 |
| `UploadHead` (3) | `src/Staging/values/UploadHead.value.ts` | 1,001 notes, a column's letter not its place's, a note naming a row twice |
| `UploadStart` (2) | `src/Staging/Upload.payload.ts` | `piecesCarry` taking an empty piece, or too few pieces for the rows |
| `UploadChunk` (1) | `src/Staging/Upload.payload.ts` | a piece with no rows |
| `ItemEdit` (2) | `src/Item/Item.read.ts` | an edit's name not trimmed, revision 0 |
| `ImportResult` (2) | `src/Import/values/ImportResult.value.ts` | `addsUp` without the Left out count, or without "only a written row was fixed" |
| `DecisionDelta` (1) | `src/Import/values/DecisionDelta.value.ts` | a row both set and cleared in one change |
| `TakeBackState` (1) | `src/Import/values/TakeBackState.value.ts` | more changed items named than their total |

Not mutated: the table assistant's schemas (`src/Assistant`), the Items page's query (`src/Item/ItemQuery.payload.ts`,
`src/Catalog.contract.ts`), suggestions and the HTTP refusals. None of them is a rule of an import.

How the expectations were recorded, on 2026-12-03, two at a time (`--all --jobs 2 --keep`, load average 44 to 73).
The first run exited 1 in 35 s of wall time: 31 held by a story, 9 by neither. The nine were all checks of
`ItemFields` and the values it is made of, which only the server's second decode of each row before writing reaches,
and no test sent a value past them:

- `sku-lowercase`: a SKU in lower case (`shh-9574`) taken;
- `name-only-spaces`: a name of only spaces taken (an edit trims first, so its own test refuses an empty name and does
  not see this);
- `vendors-four`: a fourth vendor taken;
- `cost-five-decimals`, `cost-negative`: a cost of `0.12345` or `-1` taken;
- `count-fraction`, `count-negative`, `count-unbounded`: a quantity of 21.5, of -1, or a reorder point of
  1,000,000,000,000 taken;
- `dimension-zero`: a length of 0 taken.

Each is killed by `test/ItemFieldsBounds.test.ts`, added with these mutants: the values at each bound are accepted
(four decimals, a quantity of 0 and of 999,999,999,999, three vendors, a height of 0.1), and each value one past is
refused at the field it names. None was dropped. The trial stories of the 31 came from the first run's kept copies,
those of the nine from a run of the nine on their own with the new test (each `story`).

The run of all 40 as recorded then exited 0 in 49 s of wall time (load average 60 to 78): every one `story` and
`same`, none by neither, none out of time, no error.

Once, the baseline of a run of the nine failed on `Decision.property: is sent and read back as itself` (a round trip
of `SaveRequest` on a seed drawn each run), and the runner ran nothing more. It was not seen again in 145 runs of that
test on its own, nor in any other baseline. If it comes back, the run says so before any mutant runs, and the
counterexample belongs to that test, not to these mutants.

```sh
bun run beep mutants packages/catalog/contract --sample     # the six of the sample, about 10 s
bun run beep mutants packages/catalog/contract --all --jobs 2
```

From this folder the same is `beep-cli mutants . --sample` (the `mutants:sample` script) and `beep-cli mutants . --all`
(`mutants`).
