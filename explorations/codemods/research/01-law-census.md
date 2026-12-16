---
type: Research
title: "The laws by how each can be repaired"
description: "A census of the 98 commands under bun run beep laws on 2026-12-05: which engine each runs on, which already repair, which refusals a command could repair safely from syntax or from types, which only as a reviewed sweep, which only by a reader, and which ten to fifteen to give a repair first."
---

# The laws by how each can be repaired

Counted on 2026-12-05 from the worktree of `explorations/codemods`, whose `origin/main` is `f2888a7f0`. Reading only:
no law, check, test or type-check was run. Every count below says how it was made.

## What was read, and what was not

- The command list: the 98 `bun run beep laws <name>` rows of [docs/commands.md](../../../docs/commands.md), and the
  wiring of each in [Laws.command.ts](../../../packages/tooling/tool/cli/src/commands/Laws/Laws.command.ts) and
  [ToolLaws.command.ts](../../../packages/tooling/tool/cli/src/commands/Laws/ToolLaws.command.ts), both whole: which
  function or tool each command runs and which flags write.
- The imports of every `*.check.ts` and `internal/*.ts` in
  [the Laws folder](../../../packages/tooling/tool/cli/src/commands/Laws/), for the engine; the ten root
  `.oxlintrc.*.jsonc` configs, for the rule each turns on.
- Read whole: `Collections.check.ts` with `internal/collectionsCode.ts`, `IdiomRules.check.ts`, `internal/orDieCode.ts`.
  Read to the end of the module header (what the law reads and refuses, in its own words): `Failures.check.ts`,
  `internal/failuresCode.ts`, `ShapeRules.check.ts`, `internal/shapesCode.ts`, `Defaults.check.ts`,
  `Unions.check.ts`, `Unchecked.check.ts`, `Tags.check.ts`, `Waits.check.ts`, `Silenced.check.ts`,
  `Diagnostics.check.ts`, `Promises.check.ts`, `EffectImports.check.ts`, `Encoded.check.ts`, `Comments.check.ts`,
  `LiteralCase.check.ts`, `Words.check.ts`, `OrDie.check.ts`, `Assertions.check.ts`, `internal/loopLawsCode.ts` and
  the `instead` texts of `LoopLaws.check.ts`, and the headers of fifteen more. The column **Read** says which, row by
  row: *whole*, *header*, or *not read* (only the command's description in `docs/commands.md`).
- The standards with a rewrite table: [idioms.md](../../../docs/standards/idioms.md),
  [no-switch.md](../../../docs/standards/no-switch.md), [no-try.md](../../../docs/standards/no-try.md),
  [no-throw.md](../../../docs/standards/no-throw.md), [errors.md](../../../docs/standards/errors.md), and the head of
  [internals.md](../../../docs/standards/internals.md) and [identity.md](../../../docs/standards/identity.md).
  [effect-imports.md](../../../docs/standards/effect-imports.md), [imports.md](../../../docs/standards/imports.md)
  and [schema-first.md](../../../docs/standards/schema-first.md) were not read past what the checks quote of them.
- Not read: [docs/laws.md](../../../docs/laws.md) beyond its size (881 lines), the package oxlint configs beyond
  their `extends`, and the agent session logs (the edit hooks' refusals leave no record in the repository).

No row's class was tested by writing the rewrite. A class is a reading of the rule and its standard, and the rows
marked *header* or *not read* are the least sure.

## The classes

From [the two tiers](../decisions/2026-12-05-a-fix-is-safe-or-reviewed.md):

- `safe, syntax`: keeps behaviour, decidable from one file's tree, changes nothing on a second run. Fit for the edit
  hook.
- `safe, types`: keeps behaviour, but needs an expression's type or another file (the receiver is an array or a
  string; a rename reaches the importers; a written type must equal the inferred one). `lint:fix` only.
- `reviewed`: a mechanical rewrite exists, but it changes what the code does or needs a choice. A sweep only.
- `none`: only a reader can repair it.
- `not code`: the law is about files, configuration or documents.

A law that refuses several shapes often has a safe rewrite for some and not for others. Such a row carries two
classes, the better first (`safe, types / reviewed`): the tiers are per rewrite, so the safe part can run unasked
while the rest waits for a sweep. 21 of the 89 rows are split this way.

A rewrite whose whole point is to change behaviour the way the rule wants (`String(cause)` → `Formatter.format(cause)`
changes the text a log shows; `ml-2` → `ms-2` changes a right-to-left page) is classed `reviewed` here, by the
decision's words "keeps behaviour". Whether that is what Benjamin meant is the first question under
[Needs Benjamin](#needs-benjamin).

## How the outstanding places were counted

Every tracked `ledgers/*.json` (`git ls-files | grep -E '/ledgers/[^/]+\.json$'`, 195 files). A ledger is an object
keyed by file; its value is a count, or `{ "places": n, … }` (direction-classes), or an object of reasons
(unsafe-asserts). Per law:

```sh
jq '[to_entries[] | .value | if type == "number" then . elif type == "object" and has("places") then .places else 1 end] | add // 0' <ledger>
```

summed over every package's ledger of that name. The defaults law keeps a baseline instead,
[defaults-baseline.json](../../../defaults-baseline.json): 134 files, whose four counts (fallback, absence, unwrap,
normalise) sum to 225, 0, 0 and 0. The 17 ledgers at the root are all empty (`{}` or `[]`), and so are
`doc-overloads.json` and `fast-refresh.json` in `packages/catalog/web`. Most laws have no ledger at all: their
headers say the sweep that brought them in left no place, so every place is refused at once. The 108
`docs-reviewed.json`, `docs-categories-reviewed.json` and `docs-prose-reviewed.json` files record documents a person
reviewed; they are no law's places and are left out.

## The census

Every implementing file is in [the Laws folder](../../../packages/tooling/tool/cli/src/commands/Laws/); `internal/`
is its `internal/` folder. "oxc walk" is a walk of the tree `oxc-parser` gives (through `internal/tryCode.ts`), one
parse a file. The documentation laws read the package's documentation model, which `commands/Docs/DocExtract.service.ts`
builds with ts-morph.

| Law | Implemented in | Engine | Repair today | Class | Rewrite (before → after) | Not safe because | Outstanding | Read |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| assertions | Assertions.check.ts | oxlint config `.oxlintrc.assertions.jsonc`: `typescript/consistent-type-assertions`, `typescript/no-non-null-assertion` | no | none | — | — | 151 places in 43 files (3 ledgers); 4 approved `unsafeAssert` reasons beside | header |
| atom-builds | AtomBuilds.check.ts, internal/atomBuildsCode.ts | oxc walk | no | reviewed | `const rowsAtom = Atom.make(…)` in a `.screen.tsx` → the same in `<Stem>.atoms.ts`, imported | moves evaluation to another module and needs the file chosen | 0 | header |
| atom-names | AtomNames.check.ts | oxc walk | no | reviewed | `export const rowAtom = perKey(…)` → `export const rowOf = perKey(…)`, importers renamed | a plain atom's new name is a choice; the rename reaches other files | 0 | header |
| block-files | BlockFiles.check.ts, internal/blocksCode.ts | oxc walk | no | reviewed | a block in the wrong file → moved to the file its ending names, imports re-pointed | which file, and what moves with it, is a choice | 0 (root ledger empty) | not read |
| boundaries | Boundaries.check.ts | oxc walk + `package.json` | no | not code / none | an undeclared import → `"@x/y": "workspace:*"` in `dependencies` | an edge the family or layer forbids needs a redesign | no ledger | not read |
| cause-string | Failures.check.ts, internal/failuresCode.ts | oxc walk | no | reviewed | `String(cause)`, `` `${cause}` `` → `Formatter.format(cause)` | changes the text produced; an Effect `Cause` takes `Cause.pretty` instead, a choice by type | 0 | header |
| collections | Collections.check.ts, internal/collectionsCode.ts | oxc walk | no | reviewed | `new Map()` → `MutableHashMap.empty()`; `ReadonlyMap<K, V>` → `HashMap.HashMap<K, V>` | `.get` answers an `Option` and keys compare by `Equal`, so every use changes | 0 | whole |
| comment-paths | Comments.check.ts, internal/commentsCode.ts | oxc walk (comments) | no | none | — (a path becomes a `{@link Symbol}` or a code name a reader picks) | — | 427 places in 136 files, all in `packages/tooling/tool/cli` | header |
| component-names | ComponentNames.check.ts | oxc walk | no | reviewed | `export const Header` in `PageHeader.component.tsx` → `PageHeaderTitle`, importers renamed | the name is a choice; renames reach other files | 0 | header |
| configs | ToolLaws.command.ts | other: `tsrs -p tsconfig.config.json` | no | none | — | — | no ledger | whole |
| conflict-markers | ConflictMarkers.check.ts | text | no | none | — | — | no ledger | not read |
| cycles | ToolLaws.command.ts | oxlint config `.oxlintrc.cycles.jsonc`: `import/no-cycle` | no | none | — | — | no ledger | whole |
| decision-pointers | Comments.check.ts | oxc walk (comments) + decision files | no | not code / none | a decision's `governs:` missing a file → the `file#name` entry added | a pointer to a slug that names no decision needs a reader | 0 (root ledger empty) | header |
| defaults | Defaults.check.ts, internal/defaultsCode.ts | oxc walk | `--write` lowers the baseline only | none | — (the fallback moves into the schema where the value enters) | — | 225 fallbacks in 134 files (baseline) | header |
| deprecated-apis | DeprecatedApis.check.ts | oxlint config `.oxlintrc.deprecated-apis.jsonc`: `typescript/no-deprecated`, type-aware on `tsrs-lint` | no | reviewed | a deprecated call → the replacement its `@deprecated` tag names (a rename table, the later slice) | a replacement can differ in arguments or semantics | no ledger | header |
| diagnostics | Diagnostics.check.ts | text | no | none | — (deleting the directive brings back the diagnostic it hid) | — | 0 (no ledger file) | header |
| die | Failures.check.ts | oxc walk | no | reviewed | `Effect.die("text")` → `Effect.die(Invariant.make({ message: "text" }))` | the defect's value changes, and a named tagged error may fit better | 0 | header |
| direction-classes | Locale.check.ts, internal/localeCode.ts | oxc walk | `--write` writes the opening ledger only | reviewed | `ml-2` → `ms-2`, `pl-4` → `ps-4`, `left-0` → `start-0`, `text-left` → `text-start` | identical on a left-to-right page, but the kit supports `dir="rtl"` (four vendored components read it) and a class built from parts cannot be read | 44 places in 12 files (4 ledgers) | not read |
| doc-annotation-leads | DocAnnotationLeads.check.ts, DocLaw.task.ts | ts-morph (doc model) | `bun run beep docs fix leads --write` | safe, syntax | a doc block with no lead → the annotation's `description` copied in as its lead | — | no ledger | header |
| doc-blocks | DocBlocks.check.ts | ts-morph (doc model) | no | none | — (a reader writes the lead) | — | no ledger | whole |
| doc-categories | DocCategories.check.ts | ts-morph (doc model) | `bun run beep docs fix categories --write` | safe, types | a missing or wrong `@category` → the generated one; a twin block whose words the value keeps → removed | — (comments only; the category follows the declaration's kind) | 0 (root ledger empty) | not read |
| doc-layout | DocLayout.check.ts | ts-morph (doc model) | no | safe, syntax / none | sections out of order → reordered; an untitled example fence → none (a title is words) | — | no ledger | not read |
| doc-links | DocLinks.check.ts | ts-morph (doc model) | no | none | — | — | 0 (root ledger empty) | not read |
| doc-overloads | DocOverloads.check.ts | ts-morph | no | none | — (an example a calling form is written by a reader) | — | 0 | header |
| doc-tags | DocTags.check.ts | ts-morph (doc model) | `bun run beep docs fix tags --write` | safe, syntax / reviewed | `@since 0.1.0` → removed | a refused tag holding prose or an example loses it unless a person moves it first (the command says so) | no ledger | not read |
| dual | ShapeRules.check.ts, Shapes.check.ts, internal/shapesCode.ts | oxc walk | no | safe, types / reviewed | `const f = (self, n) => …` → `const f: { (n): (self) => R; (self, n): R } = dual(2, (self, n) => …)` | `dual(2, …)` dispatches on the count of arguments, so a default or optional parameter changes which form a call takes; putting `self` first reorders every call site | 0 (emptied) | header |
| empty-checks | IdiomRules.check.ts, internal/idiomsCode.ts | oxc walk | no | safe, types / reviewed | `xs.length === 0` → `A.isReadonlyArrayEmpty(xs)`; `s === ""` → `Str.isEmpty(s)` (idioms.md, ID-1) | the predicate depends on the receiver's type, and an emptiness rule on data belongs in the schema (SF-10), which a command cannot tell | 0 (2 named exceptions) | whole (spec) |
| encoded | Encoded.check.ts | oxc walk | `--write` (and each package's `encoded:write` task) | safe, syntax | a missing or stale `test/Encoded.types.test.ts` → generated | — | no ledger | header |
| event-props | EventProps.check.ts | oxc walk | no | reviewed | `onChange={valueAtom}` → a prop named for the value, `value={valueAtom}` | the new prop's name is a choice and reaches every caller | 0 (root ledger empty) | header |
| exports | Exports.check.ts | other: `package.json` + vendored files | no | not code | a vendored file with no entry → `"./components/x": "./src/components/x.tsx"` | — | no ledger | header |
| fallow-projects | FallowProjects.check.ts | other: `.fallowrc.jsonc` + tsconfigs | no | not code | a tsconfig left out → its path added to `typeAware.projects` | — | no ledger | header |
| fast-refresh | FastRefresh.check.ts | oxlint config `.oxlintrc.fast-refresh.jsonc`: `react/only-export-components` | no | reviewed | a non-component export of a screen file → moved to a sibling module | which module, and the move's imports | 0 | header |
| fn-return | ShapeRules.check.ts | oxc walk | no | safe, types | `Effect.fn("f")(function* (a) {…})` → `…(function* (a): Effect.fn.Return<A, E, R> {…})` | needs A, E and R from the checker; a type that cannot be named (an `import()` type, an inferred private one) leaves the place for a reader | 0 | header |
| format | ToolLaws.command.ts | other: `oxfmt --check` | `bun run format`, `lint:fix`, the edit hook | safe, syntax | as oxfmt writes it | — | no ledger | whole |
| hazards | Comments.check.ts | oxc walk (comments) | no | safe, syntax / reviewed | `// HAZARD - x` → `// hazard: x` | a mark outside a body moves to a doc block's **Gotchas**, which a person words | 0 (root ledger empty) | header |
| identity | Identity.check.ts, internal/identityFix.ts | oxc walk | `--write`, `--write --tests` | reviewed | a declaration not named through `$I` → named through it (identityFix: "names whose spelling and description follow from the source") | the identifier is a runtime string (a schema's id, a service's key), so renaming it changes what is stored or matched | no ledger | header |
| imports | EffectImports.check.ts, internal/effectImportsCode.ts | oxc walk | `--write`, `imports:fix` | safe, syntax / none | `import { Effect } from "effect"` → `import * as Effect from "effect/Effect"`; `import * as Opt from "effect/Option"` → `O` | an unknown path, and a test reaching a file its package exports, need a reader | no ledger | header |
| internals | Internals.check.ts, internal/internalsCode.ts | oxc walk + `package.json` | no | not code / reviewed | PS-1: no `exports` → `"exports": {}`; PS-3: an `internal/` folder → its `null` key | PS-2, a key opening `internal/`, moves a module out of `internal/` and re-points its readers | no ledger | header |
| keys | Keys.check.ts | text | no | none | — | — | no ledger | header |
| literal-aliases | LoopLaws.check.ts, internal/loopLawsCode.ts | oxc walk | no | reviewed | `type Outcome = "Ready" \| "LeftOut"` → `const Outcome = LiteralKit(["Ready", "LeftOut"]); type Outcome = typeof Outcome.Type` | adds a runtime value and an import of `@beep/schema` the package may not declare; a lower-case member then meets literal-case | 32 places in 16 files (7 ledgers) | header |
| literal-case | LiteralCase.check.ts, internal/literalCaseCode.ts | oxc walk | no | reviewed | `LiteralKit(["csv"])` → `LiteralKit(["Csv"])` | the member is the encoded value: stored rows and wire formats change | 0 | header |
| locale-format | Locale.check.ts, internal/localeCode.ts | oxc walk | `--write` writes the opening ledger only | reviewed | `n.toLocaleString()` → the `@beep/locale` formatter | the output text can change, and the catalog case is chosen | 41 places in 18 files (6 ledgers) | not read |
| loggers | Failures.check.ts | oxc walk | no | reviewed | `Logger.layer([pretty])` → `Logger.layer([pretty, Logger.tracerLogger])` | adds output (log lines become span events) | 0 | not read |
| logging-privacy | LoggingPrivacy.check.ts | oxc walk | no | none | — (what to redact is read case by case) | — | no ledger | header |
| metrics | Failures.check.ts | oxc walk | no | reviewed / none | a metric made outside a `.metrics.ts` → moved there; a label past the subset → none | the move reorders module evaluation | 0 | not read |
| model-inputs | ModelInputs.check.ts | oxc walk + `turbo.json` | no | not code | a file a model reaches → added to the task's `inputs` | — | no ledger | not read |
| module-folders | ModuleFolders.check.ts | other: `package.json` `beep.modules` + paths | no | not code / reviewed | a module missing from the list → added; a file outside any module → moved | a move is a choice of module | 0 (root ledger empty) | header |
| module-headers | IdiomRules.check.ts, internal/idiomsCode.ts | oxc walk | no | safe, syntax / none | `// What this is` as the first comment → `/** What this is\n *\n * @packageDocumentation\n */`; no blank line after → one added | a source module with no header needs its lead written; a JSDoc block without the tag may be the first declaration's doc, not a header | 0 | whole (spec) |
| native-arrays | IdiomRules.check.ts, internal/idiomsCode.ts | oxc walk | no | safe, types / reviewed | `xs.includes(x)` → `A.contains(xs, x)`; `xs.concat(ys)` → `A.appendAll(xs, ys)`; `Array.from(it)` → `A.fromIterable(it)` (idioms.md, ID-3) | `.at` and `.indexOf` become `Option`s; `.sort` and `.reverse` sort in place and `A.sort`/`A.reverse` copy; `.slice(n)` with a variable `n` of unknown sign; `concat` flattens a non-array argument; a typed array is an exception | 0 (2 named exceptions) | whole (spec) |
| ontology-terms | OntologyTerms.check.ts | oxc walk | no | none | — | — | no ledger | not read |
| opaque-structs | ShapeRules.check.ts | oxc walk | no | reviewed | `export const Row = S.Struct({…})` → `export class Row extends S.Opaque<Row>()(S.Struct({…})) {}` | the type becomes nominal, R4's `export type Row = typeof Row.Type` line must go and the encoded side be written out; not checked against the installed `S.Opaque` | 0 | header |
| option-identity | LoopLaws.check.ts, internal/loopLawsCode.ts | oxc walk | no | safe, syntax | `O.match(x, { onNone: () => d, onSome: identity })` → `O.getOrElse(x, () => d)` | — (`identity` must be effect/Function's, which the import tells) | 37 places in 21 files (3 ledgers) | header |
| or-die | OrDie.check.ts, internal/orDieCode.ts | oxc walk | no | none | — (which failures are defects, and their words, is a reader's call) | — | 0 (no ledger file) | whole (reader) |
| pattern-keys | PatternKeys.check.ts | other: `package.json` exports | no | not code | an export key that opens no kind → the kind's pattern key | — | 0 (root ledger empty) | header |
| plural-helpers | Locale.check.ts | oxc walk | `--write` writes the opening ledger only | reviewed | `n === 1 ? "item" : "items"` → the catalog's plural | the words must be added to the catalog first | 84 places in 32 files (6 ledgers) | not read |
| private-paths | PrivatePaths.check.ts | text | no | reviewed / none | `/home/<user>/…/inventory-import/docs/x.md` → `docs/x.md` | a home path outside the checkout needs a reader | no ledger | header |
| promises | Promises.check.ts, internal/promiseCode.ts, internal/promiseTypes.ts | oxc walk + oxlint config `.oxlintrc.promises.jsonc` (3 type-aware rules) + the TypeScript checker | no | reviewed / none | `await p` in an `async` function → `yield* Effect.promise(() => p)` in a generator | an Effect starts when run, a Promise when made; the error type is a choice | no ledger | header |
| props-types | PropsTypes.check.ts | oxc walk | no | safe, syntax | `export const Card = (props: { title: string }) => …` → `export type CardProps = { title: string }` and `(props: CardProps)` | — (types only, same file) | 0 (root ledger empty) | header |
| provenance | Comments.check.ts | oxc walk (comments) | no | reviewed / none | `(Benjamin, 2026-11-29)` in a comment → removed | the date or name is often inside the sentence that carries the why | 290 places in 105 files, all in `packages/tooling/tool/cli` | header |
| readonly | Shapes.check.ts, internal/shapesCode.ts | oxc walk | no | safe, types | `rows: Row[]` → `readonly rows: ReadonlyArray<Row>` | — only where the type-check still passes: a property the code assigns, or an array handed to a mutable parameter, stays for a reader | 1,129 places in 78 files, all in the vendored `packages/foundation/ui-system/ui/src/components/` | header |
| ref-callbacks | RefCallbacks.check.ts | oxc walk | no | none | — | — | no ledger | header |
| registry-order | RegistryOrder.check.ts | other: `package.json` and `turbo.json` | no | not code | the scripts and tasks → sorted by name | — | no ledger | header |
| reporting | Failures.check.ts | oxc walk | no | safe, syntax / reviewed | a 4xx class with no severity → `[ErrorReporter.severity]: "Info"` (`"Warn"` for 409 and 429) | Info is what an undeclared class already gets; Warn for 409 and 429 changes the level | 0 | header |
| runs | Failures.check.ts | oxc walk | no | reviewed | `Effect.runFork(e)` in browser code → `pageRuntime().runFork(e)` or the atom's runtime | which runtime is a choice | 0 | not read |
| schema-messages | Locale.check.ts | oxc walk | `--write` writes the opening ledger only | reviewed / none | a `message` annotation → a catalog entry | the issue's words are written by a person | 12 places in 4 files (3 ledgers) | not read |
| schema-types | ShapeRules.check.ts | oxc walk | no | safe, types | an exported schema → `export type X = typeof X.Type` and `export declare namespace X { export type Encoded = … }`; `typeof X.Type` elsewhere → `X` | needs the encoded type printed; one that cannot be named stays for a reader | 0 | header |
| scopes | Failures.check.ts | oxc walk | no | reviewed | `Scope.make()` by hand → `Effect.scoped` or `Effect.acquireRelease` | moves when the scope closes | 0 | not read |
| screens | Screens.check.ts | other: stylesheet + `package.json` | no | not code | a screen package missing → its `@source` line and `screenPackages` entry | — | no ledger | header |
| scripts | Scripts.check.ts, internal/scriptsCode.ts | other: file list, `package.json`, workflows | no | none | — (a script is ported to a command) | — | no ledger | not read |
| service-shape | ShapeRules.check.ts | oxc walk | no | safe, types | `Context.Service<X, { get: … }>()` → `interface XShape { get: … }`; `return X.of({ get: … })` → `const get: XShape["get"] = …; return X.of({ get })` | — where the type-check passes after: the annotation can change inference, and a hoisted name can collide | 0 | header |
| silenced | Silenced.check.ts | text | no | none | — (removing the directive brings back what it hid) | — | no ledger | header |
| sort-imports | ToolLaws.command.ts | oxlint config `.oxlintrc.sort-imports.jsonc`: `sort-imports` | `--fix`, `lint:fix` | safe, syntax | `import { b, a }` → `import { a, b }` | — | no ledger | whole |
| span-keys | Failures.check.ts | oxc walk | no | reviewed | a hand-written span attribute → the registry's key | the key may not be in the registry yet | 0 | not read |
| squash | Failures.check.ts | oxc walk | no | reviewed | `Cause.squash(cause)` → `failureOf(cause)`, `sayCause` or `toastCause` | an interrupt then says nothing (the aim), and which of three is a choice | 0 | header |
| swallow | Failures.check.ts | oxc walk | no | reviewed | `Effect.ignore` → `Effect.ignore({ log: "Debug" })` | adds a log line, and Warn or Debug is a choice (errors.md) | 0 | header |
| switch | Switch.check.ts, internal/statementLaw.ts | oxc walk | no | reviewed | `switch (x._tag)` → `X.match(x, { … })`; otherwise `Match.value(x).pipe(Match.when(…), Match.exhaustive)` (no-switch.md) | fall-through, `break` in a loop and a `return` of the enclosing function change meaning; the owning matcher needs the type | no ledger | header |
| tags | Tags.check.ts, internal/tagsCode.ts | oxc walk | no | safe, types / reviewed | `o._tag === "Some"` → `O.isSome(o)` | a schema union's guard or `make` checks more than the tag, so a value that passed can now fail; which guard needs the type | no ledger | header |
| test-asserts | LoopLaws.check.ts, internal/loopLawsCode.ts | oxc walk | no | safe, syntax / reviewed | `assertTrue(O.isNone(x))`, `assertFalse(O.isSome(x))` → `assertNone(x)` | `assertSome`, `assertSuccess` and the rest take the expected value, which the test does not say; `yield* Effect.fromOption(x)` needs an Effect body | 611 places in 180 files (25 ledgers) | header |
| test-bodies | LoopLaws.check.ts | oxc walk | no | safe, syntax | `it.effect("x", () => Effect.gen(function* () {…}))` → `it.effect("x", Effect.fnUntraced(function* () {…}))`; `Effect.scoped(Effect.gen(…))` → `Effect.fnUntraced(function* () {…}, Effect.scoped)` | — | 64 places in 13 files (4 ledgers) | header |
| throw | Throw.check.ts, internal/throwCode.ts | oxc walk | no | reviewed / none | `throw e` in an Effect generator → `return yield* Effect.fail(e)` (no-throw.md) | a defect becomes a typed failure; outside an Effect the caller's handling must change | no ledger | not read |
| tracked-ignored | TrackedIgnored.check.ts | other: git | no | not code | a tracked ignored file → `git rm --cached` | — | no ledger | header |
| try | Try.check.ts, internal/tryCode.ts | oxc walk | no | reviewed | `try { a() } catch { … }` → `Effect.try({ try: a, catch: () => X.make({}) })` or `Result.try` (no-try.md) | the typed error is a choice, and the code around becomes an Effect | no ledger | header |
| type-imports | ToolLaws.command.ts | oxlint config `.oxlintrc.type-imports.jsonc`: `import/consistent-type-specifier-style` | `--fix`, `lint:fix` | safe, syntax | `import { type A, b }` → `import type { A }` and `import { b }` | — | no ledger | whole |
| unchecked | Unchecked.check.ts, internal/uncheckedCode.ts | oxc walk | no | reviewed | `X.make(v, { disableChecks: true })` → `X.make(v)` | the checks then run and may refuse | 0 (no ledger file) | header |
| unions | Unions.check.ts, internal/unionsCode.ts | oxc walk | no | reviewed | `x.kind === "a"` → `X.match`; `S.Union([A, B])` → `S.Union([A, B]).pipe(S.toTaggedUnion("kind"))` | needs the type and the discriminator's name | 0 (no ledger file) | header |
| unrun-examples | UnrunExamples.check.ts | oxc walk (doc-comment fences, via `internal/tryCode.ts`) | no | none | — (a `ts check` or `ts broken` fence made to run) | — | 0 (root ledger empty) | not read |
| waits | Waits.check.ts, internal/waitsCode.ts | oxc walk | no | reviewed | `Effect.sleep("1 second")` in a test → `TestClock.adjust("1 second")`; `DateTime.nowUnsafe()` → `yield* DateTime.now` | changes a test's timing; the source must be in an Effect | 0 (no ledger file) | header |
| words | Words.check.ts, internal/wordsCode.ts | oxc walk | no | reviewed | `const rowWords = {…}` in a `.screen.tsx` → moved to `<Stem>.data.ts`, imported | a move across files; which file is a choice | 0 (root ledger empty) | header |
| workflow-fingerprints | WorkflowFingerprints.check.ts | other: file hashes | no | reviewed | a changed workflow → its fingerprint recomputed in `PrePushWorkflows.data.ts` | the fingerprint records that a person reviewed the plan; recomputing it unread voids that | no ledger | header |

Skipped, as no rule of code: `comment-ledgers`, `example-ledger` and `lower` (they write ledgers), `doc-findings` (it
writes findings the doc laws compare), `doc-ledgers` (it compares those findings with the ledgers; the rules are the
doc rows above), `format-hook` and `scripts-hook` (edit hooks), `places` (a report), and `shapes`, which refuses a
file that breaks `dual` or `readonly` past its exceptions and so has those two rows' repair.

## 1. Totals

By the best class a row reaches (89 rows):

| Class | Rows | Rows where it appears at all |
| --- | ---: | ---: |
| safe, syntax | 15 | 15 |
| safe, types | 9 | 9 |
| reviewed | 36 | 46 |
| none | 18 | 29 |
| not code | 11 | 11 |

So 24 laws have a rewrite that could run unasked for at least part of what they refuse, and 8 of those already have
one (`format`, `sort-imports`, `type-imports`, `imports`, `encoded`, and `docs fix` for `doc-annotation-leads`,
`doc-categories` and `doc-tags`; `identity --write` exists but is classed `reviewed`). 21 rows are split.

By engine:

| Engine | Rows |
| --- | ---: |
| oxc walk (oxc-parser, one parse a file, its own pass each law) | 60 |
| oxlint config with a built-in rule (`assertions`, `cycles`, `deprecated-apis`, `fast-refresh`, `sort-imports`, `type-imports`) | 6 |
| ts-morph (`doc-overloads`, and six doc laws through the doc model) | 7 |
| text (`conflict-markers`, `keys`, `private-paths`, `diagnostics`, `silenced`) | 5 |
| other (tsrs, oxfmt, git, JSON, file hashes, stylesheet) | 11 |

`promises` is counted under oxc walk, though it also runs three type-aware oxlint rules and the TypeScript checker.
The README's first count, "about 15 that use ts-morph", does not hold for the Laws folder: one check imports ts-morph,
and the six other doc laws reach it through the doc model.

## 2. The shortlist

How often each law refuses is the thin part of the evidence. Three sources, each weak:

- **Ledgers**, which show places still standing, not refusals: readonly 1,129, test-asserts 611, comment-paths 427,
  provenance 290, defaults 225, assertions 151, plural-helpers 84, test-bodies 64, direction-classes 44,
  locale-format 41, option-identity 37, literal-aliases 32, schema-messages 12.
- **Commit subjects**: of 2,177 `fix`, `refactor`, `style` and `chore` subjects on `origin/main`
  (`git log --format=%s origin/main`, then `rg '^(fix|refactor|style|chore)'`), those naming a law as a word
  (`rg -c "(^|[^a-z-])<law>([^a-z-]|$)"`): dual 72, defaults 36, imports 33, format 31, lower 29, identity 29, runs 28,
  words 27, keys 22, unions 16, diagnostics 14, encoded 13, boundaries 12. Several of those names are plain English
  words (runs, keys, words, format), so the count overstates them; only `dual` is clearly hand repair (the dual sweeps
  of PR #465 and after).
- **Hosted CI**: `gh run list --workflow ci.yml --status failure --limit 50` gave 50 failed runs, all of
  2026-12-05. I read the failed logs of 20 (`gh run view <id> --log-failed`) and took the laws turbo marked
  `Failed:`. 16 of the 20 share one signature (`assertions:check`, `boundaries:check`, `doc-ledgers:check`, a
  type error in `TrialSignIn.route.ts`): that is one red `main` that every branch met, not sixteen refusals. The other
  four: `defaults:check` in 3, `configs:check` in 2, `imports:check` in 1, and one with no law. So the sample says a
  red `main` dominates failed runs and says almost nothing about which laws agents trip on. The edit hooks
  (`hook idioms`, `hook shapes`, `hook defaults`), where most refusals are met, leave no record.

Ranked by what a repair would save, with that caveat:

1. **readonly** (`safe, types`). The largest ledger by far, 1,129 places, and `hook shapes` refuses every new
   mutable property. All the ledger's places are in the vendored ui components, which other laws leave "as their
   registry wrote them"; whether to sweep them is a question below.
2. **test-asserts** (`safe, syntax / reviewed`). 611 places in 180 files across 25 packages. Only the `None` shapes
   are safe; the rest need a default rewrite for a sweep, asked below.
3. **dual** (`safe, types / reviewed`). Ledger empty, but the most hand repair of any law by commit subjects (72),
   and `hook shapes` refuses at every edit of a module-scope function. Wrapping a fixed-arity function with no
   optional parameter is safe given its types; the overload type the wrap needs is what an agent writes by hand today.
4. **fn-return** (`safe, types`). Every `Effect.fn` generator an agent writes needs `Effect.fn.Return<A, E, R>`, which
   the checker already knows. Refused at each edit by `hook shapes`; no count of how often.
5. **schema-types** (`safe, types`). Every exported schema needs its two type lines with the encoded side written
   out, again a type the checker prints. `encoded --write` already guards the written-out side.
6. **empty-checks** (`safe, types / reviewed`). Met on edits through `hook idioms`; the type picks the predicate.
7. **native-arrays** (`safe, types / reviewed`). Same hook; `includes`, `concat` and `Array.from(it)` are safe given
   the receiver's type, the `Option` and in-place shapes are not.
8. **test-bodies** (`safe, syntax`). 64 places, a pure syntax rewrite: a whole ledger emptied by one command.
9. **option-identity** (`safe, syntax`). 37 places, the clearest equivalence in the census.
10. **module-headers** (`safe, syntax / none`). Turning a `//` header into JSDoc and adding the blank line are syntax;
    a missing header is not.
11. **props-types** (`safe, syntax`). Every new exported component; types only, one file.
12. **service-shape** (`safe, types`). Every new service; mechanical once the checker confirms the hoisted names.
13. **reporting** (`safe, syntax / reviewed`). Info for a 4xx other than 409 and 429 keeps behaviour exactly.
14. **provenance** (`reviewed / none`). 290 places in one package; a sweep that removes trailing `(Name, date)`
    parentheses would clear most, read by a person.
15. **plural-helpers** (`reviewed`). 84 places; a sweep once the catalog has the words.

Before any of these, the cheapest gain needs no new code: `imports --write`, `sort-imports --fix` and
`type-imports --fix` are safe, syntax-only repairs that exist today, `lint:fix` runs two of them, and the edit hook
runs none (it only formats). `imports:check` refused one of the four distinct failures in the CI sample.

Laws that refuse often by the evidence but have no repair stay hand work: `defaults` (3 of 20 sampled runs, 225
places; the repair is a schema move), `assertions` (151 places).

## 3. Edit hook or lint:fix

The hook runs on one file after every edit. The laws already run that way read one file in about half a second,
"most of it starting bun" (the defaults law's header); `hook idioms`, `hook shapes` and `hook defaults` each do it today,
so a syntax fix that runs inside the same parse costs about nothing more. The time budget itself is not measured
here; [the decision](../decisions/2026-12-05-safe-fixes-run-in-the-edit-hook-and-lint-fix.md) leaves that to the packet.

Cheap enough for the hook (syntax, one file, one parse):

- existing: `format` (already there), `imports --write <file>` (takes files today), `sort-imports` and `type-imports`
  (oxlint `--fix` on one file);
- new: `option-identity`, `test-bodies`, `props-types`, the safe parts of `module-headers`, `test-asserts`
  (`assertNone`), `reporting` (Info), `hazards` (the spelling).

Need the program, so `lint:fix` only: `readonly`, `fn-return`, `schema-types`, `service-shape`, and the safe parts of
`dual`, `empty-checks`, `native-arrays` and `tags`. Each needs an expression's type, or a check that the type-check
still passes after the rewrite, which means loading the package's project.

The doc fixes (`docs fix leads`, `categories`, `tags`) are syntax in what they decide, but they read the doc model,
which ts-morph builds per package: `lint:fix` only, unless the model is cached per file. `encoded --write` already runs
in each package's turbo task and needs neither.

The rows classed `not code` (`registry-order`, `fallow-projects`, `exports`, `screens`, `pattern-keys`,
`model-inputs`, `tracked-ignored`) mostly have a mechanical fix too: sorting keys, adding a path. They are cheap, but
they edit a file other than the one just edited, so they fit `lint:fix` better than the hook.

## Needs Benjamin

1. **Does a fix that changes behaviour only the way the rule asks, with no choice left, count as safe?**
   `String(cause)` → `Formatter.format(cause)` (cause-string), `ml-2` → `ms-2` (direction-classes, identical unless the
   page is right-to-left) and `"Warn"` for a 409 (reporting) are decided from syntax, but they change output. This
   report classed them `reviewed`.
   - **Reviewed: any change of behaviour** (recommended). It is the decision's own words, and a rewrite nobody reads
     stays one that cannot surprise anyone.
   - **Safe when the standard names the one rewrite and the change is the rule's aim.** Three more laws join the
     hook and `lint:fix`; a wrong reading of "aim" lands unread.
   - **Safe in lint:fix only, never in the hook.** Applied before a commit, where the diff is at least in front of
     its author.
2. **The readonly ledger's 1,129 places are all in the vendored components of `packages/foundation/ui-system/ui`.**
   The silenced and throw laws leave those files as the registry wrote them, so the next copy lands as a plain diff;
   the readonly law keeps them on a ledger to fix.
   - **Leave the vendored components; take them out of readonly's reach and drop the ledger** (recommended). The
     registry diff stays plain, as the other laws already choose; the readonly fix then serves owned code and the hook.
   - **Sweep them with the readonly codemod**, marking each "Local change". The ledger empties; every registry update
     conflicts with it.
   - **Keep the ledger as it is** and fix only owned code.
3. **What should the test-asserts sweep write where the expected value is not in the test?** 611 places; the law
   offers both forms.
   - **`yield* Effect.fromOption(x)` / `yield* Effect.fromResult(r)` / `yield* exit`** (recommended). Needs no value
     the codemod cannot know, still fails the test when the value is absent, and pairs with the test-bodies rewrite
     that makes every body an Effect generator.
   - **`assertSome(x, …)` with the value a reader fills in.** Stronger tests, but the sweep stops at each place.
   - **Rewrite only the `None` shapes; leave the rest to a reader.**
