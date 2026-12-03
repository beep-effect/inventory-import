---
type: Plan
title: Schema and unions, a package lane
description: What one lane of the schema-and-unions work does to one package, in what order, what it may not change, how it checks its work and what it hands back.
from: explorations/ideal-architecture
---

# A package lane

You are given one package and its census file in [census/](census/). [SPEC.md](SPEC.md) has the rules and the
families. [IDIOMS.md](IDIOMS.md) has the names Effect 4.1.7 gives. Copy a house file it lists in section 6, not the
sheet's own examples.

Your lane is done when your package's `ledgers/unions.json` lists none of its files (delete the file once it is
empty), `bun run beep laws unions` passes, and your census file has no `open` line.

## The order, for each census line

1. **Read the place again.** The census is one reading. If the place is not a rule on data, or not a set of cases
   that carry data, set the line to `kept` and write the reason.
2. **Find the schema that owns the value.** Search the package and the packages below it. Use a shared schema of
   [PLAN.md](PLAN.md) where the line names a cluster. Write a new schema only where none exists.
3. **Write the schema first, in the file of the data it describes** (SF-8). Then write its test with
   `effect/testing/TestSchema`. Then change the callers.
4. **Lens T.** The check, clean-up or conversion goes into the schema.
   - A clean-up is `S.decodeTo` with a `SchemaTransformation` or a pair of `SchemaGetter` getters.
   - A rule on a value is `.check(...)` with `S.isPattern`, `S.isBetween`, `S.makeFilter` and the like. Its
     `expected` words are ours.
   - A parse that can fail is `SchemaTransformation.transformEffect`, or `SchemaGetter.transformEffect`. It fails
     with a `SchemaIssue.InvalidValue`.
   - A lossy decode says so on its encode side: `SchemaGetter.passthrough()` or `SchemaGetter.forbidden(...)`.
   - A mapping between two record shapes is one `S.decodeTo(Domain, ...)` on the stored or wire schema.
   - The boundary decodes once. Delete the hand helper and every second check after that line.
5. **Lens U.** The cases become a union.
   - Cases that are decoded, stored, sent or named in a contract: a `LiteralKit` for the tag, a member schema for
     each case, `Kind.mapMembers(() => Tuple.make(A, B)).pipe(S.toTaggedUnion("kind"))`.
   - Plain `_tag` cases with no member classes: `S.TaggedUnion({...})`.
   - Cases made and read only in memory: `Data.taggedEnum`, read with `$match` and `$is`.
   - A flag with no data: a `LiteralKit`, read with its `.match` or `.matchOrElse`.
   - Branch with `.match`. Use `.matchOrElse` only where most cases share one answer. Use `.guards` to narrow one
     case and `.isAnyOf` for several. Build a case with its `.make`.
   - Delete the hand makers, the hand guards and the lookup records that the union now supplies.
6. **Set the line to `moved`.**

## What the worked example found (step 4, `packages/review`)

The brief above did not say these, and each cost the worked example a round:

- `S.decodeSync` and `S.encodeSync` are refused by the type-check (`schemaSync`). A codec proposed for a pure
  function that needs its value at once cannot be called there: such a line is `kept` with that reason.
- `defaults:check` counts a `getOrElse`, an `onNone` that returns `""` or `[]`, an `O.getOrNull` and an `O.match`
  whose `onSome` is `identity`, in a file with no ledger line. A union read in a component keeps its `Option` and is
  matched where it is used.
- A `LiteralKit` has `.is`, `.match`, `.matchOrElse` and `.Enum`, but no `.isAnyOf` and no `.guards`. A union made with
  `toTaggedUnion` has both.
- `block-files:check` refuses a new file under a UI package's `internal/`: an in-memory union goes in its module's
  file.
- `fast-refresh:check` refuses a `LiteralKit` exported from a screen file: put it in the package's schema files.
- Props that hold functions are a `Data.TaggedEnum`, not a schema (decision 2).
- A width or a layout that reads a case's old fields (a weak guess sized by its proposal) keeps its numbers: a lane
  changes no value a person sees.

## What a lane may not do

- Change what the code does for valid data: no value, no branch, no message a person reads.
- Change the encoded side of a schema that is stored or sent. Prove it with a test that encodes to today's bytes.
- Change a lock file (`**/*.lock.json`). A rule body that a lock holds stays as it is. List it in the hand-back.
- Touch a file the defaults law exempts for `normalise`, a vendored component or hook, or a hashed kit file.
- Clear the law by another route: `Match.value` over the tag, a lookup record, a renamed helper, a cast.
- Add an exception to a law, or raise a ledger. A file's number in `ledgers/unions.json` falls, or its line comes
  off, in the commit that removes its places: `bun run beep laws unions` says the number to write.
- Use a name Effect 4.1.7 does not have. Read the source in `node_modules/effect/src` when unsure.
- Pass a plain array to `mapMembers`. Use `Tuple.make`, or `.match` stops being exhaustive.

## Its check

- `bun run check:changed` passes before each commit.
- The package's tests pass, and each new schema has its `TestSchema` test.
- A lane that touched code a person sees says what it saw on screen, or says "not seen on screen".

## The hand-back

- The census lines set to `moved` and to `kept`, as counts, and each `kept` reason that is new.
- Each decode that now refuses a value the code let through before, with the value.
- Each place that could not keep its encoded side.
- Each rule body a lock holds.
- What was checked and what was not.
- **Needs Benjamin**, with the question and two to four options, or "Nothing needs Benjamin."
