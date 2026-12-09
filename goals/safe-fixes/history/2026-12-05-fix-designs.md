---
type: History
title: "The seven fixes, designed"
description: "Each of the seven syntax fixes of the goal read against its law's check, standard, tests, ledger and real places on 2026-12-05: the span edits it writes, what it must leave, why it keeps behaviour, and a verdict on whether the census was right."
date: 2026-12-05
---

# The seven fixes, designed

Read on 2026-12-05 in the worktree of `explorations/codemods` at `b9bee3112` (main `8760d26aa` is in it). Nothing
was run: no law, check, test or type-check. Each law's check and its helpers were read whole; the places were found with
`rg` and the ledgers counted with `jq`. Where a claim rests on a pattern search and not on the law's own walk, it says so.

## What a fix is here

A safe fix keeps behaviour, is decided from the syntax of one file, and changes nothing when run on its own output
([any change is reviewed](../../../explorations/codemods/decisions/2026-12-05-a-rewrite-that-changes-behaviour-is-reviewed.md)).
Every design below gives a law a `fix(program, read) => ReadonlyArray<Rewrite>`, where a `Rewrite` is
`{ law, at, what, edits: [{ start, end, text }] }`, with offsets into the text that was parsed. A rewrite is applied
whole or not at all: its import edit and its body edit go together.

Three rules hold for every fix and are not repeated below:

- **It reads only what its law reads.** The fix runs on the places the law's `offsets` finds, under the same
  `leftOut`, `leavesHashedKit` and `readsFile` (`packages/tooling/tool/cli/src/commands/Laws/internal/listed.ts`). A
  place the law does not refuse is never rewritten.
- **It leaves a place with a comment inside the span it replaces**, unless the comment sits inside a node whose text
  it copies whole. A dropped comment is a change a reader did not ask for.
- **It writes source oxfmt will reflow.** The copied text keeps its old indentation and the hook's one oxfmt pass sets
  the layout. A fix never formats, so it cannot fight the formatter on whitespace; the fixed-point test (parse the
  output, run the fix again, expect no edit) catches any fix that does.

Two harness facts shape every import edit. Imports are sorted by oxfmt, line by line (`.oxlintrc.sort-imports.jsonc`
says "The lines are IM-1's, sorted by oxfmt"), so a new import declaration can be inserted after the last one and
oxfmt moves it. The names inside braces are not sorted by oxfmt: `sort-imports` checks them, case first
(`ignoreCase: false`), so a fix inserts a name in its ASCII place. And `tsconfig.base.json` sets `noUnusedLocals`, so
a fix that removes the last use of an imported name must remove the name too. The `imports` repair does not tidy an
unused name: `repairCode` in `internal/effectImportsCode.ts` rewrites barrel imports and namespace names, and nothing
in it drops a specifier no one uses.

The ledgers below were counted with the census's expression, over every tracked ledger of the law's name:

```sh
for f in $(git ls-files | rg '(^|/)ledgers/<law>\.json$'); do
  jq '[to_entries[] | .value | if type == "number" then . elif type == "object" and has("places") then .places else 1 end] | add // 0' "$f"
done
```

## 1. `option-identity`

### Where it is

`optionIdentitySpec` in `packages/tooling/tool/cli/src/commands/Laws/LoopLaws.check.ts`, a `ListedSpec`.
Its `offsets` is `defaultsReads(read.file) ? [] : identityMatches(program)`. The finder is `isIdentityMatch` in
`internal/loopLawsCode.ts`. It flags a call whose callee is the member `O.match` (the owner must be spelled `O`),
whose last argument is an object literal with a plain, non-computed `onSome` property. That property must be
`identity`, any member named `identity` (`F.identity`), or an expression arrow `(a) => a` with one plain parameter
whose body, through parentheses, is that parameter. The law reads only where the defaults law does not:
`packages/tooling/`, the kit's vendored folders, `.agents/`, the scratchpad and `apps/inventory/cli`
(`defaultsReads` in `Defaults.check.ts`). Its tests are in `packages/tooling/tool/cli/test/LoopLaws.test.ts`
(`matches`, seven lines, three refused shapes and four passed).

The standard is the law's own `instead` text and SF-5 of [schema-first](../../../docs/standards/schema-first.md): "O.match
whose onSome gives its value back is O.getOrElse".

### The rewrite

Two edits on the call, and at most one import edit:

| Shape | Edit 1 | Edit 2 |
| --- | --- | --- |
| `O.match(x, { onNone: N, onSome: I })` | the callee's `property` span (`match`) → `getOrElse` | the handlers object's span → the source text of `N` |
| `O.match({ onNone: N, onSome: I })` (data-last) | the same | the same |

`N` is the value node of the `onNone` property, copied byte for byte from `source.slice(N.start, N.end)`. For a
shorthand `{ onNone, onSome: identity }` the value node is the identifier `onNone`, and its text is that name.

The import edit: when `I` is the identifier `identity` and the file has no other reference to the name `identity` once
the rewrites of this pass are counted, the fix removes the `identity` specifier from
`import { …, identity, … } from "effect/Function"`. It removes the whole declaration when that was its only name. The
references are counted from the tree: every `Identifier` named `identity` that is not the import's own `local`, less the ones inside
the spans this pass replaces. When `I` is `F.identity` and `F` has no other use, the namespace import of `F` is removed
the same way. The `imports` repair would not remove it, and the type-check would refuse the unused name.

### Cases

The places are the 37 of the three ledgers. Each "before" below is real code; the "after" is what the fix writes,
before oxfmt.

| File | Before | After |
| --- | --- | --- |
| `packages/tooling/tool/cli/src/commands/Laws/Sweep.check.ts:225` | `O.match(R.get(ledger.success, file), { onNone: () => 0, onSome: (n) => n })` | `O.getOrElse(R.get(ledger.success, file), () => 0)` |
| `packages/tooling/tool/cli/src/commands/Laws/BlockFiles.check.ts:643` | `O.match({ onNone: () => "ts", onSome: identity })` | `O.getOrElse(() => "ts")` (the `identity` import stays: six other uses remain) |
| `packages/tooling/tool/cli/src/commands/Laws/ModelInputs.check.ts:793` | `O.match(globs, { onNone: () => A.of(turboDefault), onSome: identity })` | `O.getOrElse(globs, () => A.of(turboDefault))` |
| `packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIndexExtract.task.ts:302` | `O.match({ onNone: (): SchemaIndexEntry => combinator, onSome: (entry) => entry })` | `O.getOrElse((): SchemaIndexEntry => combinator)` |
| `packages/tooling/tool/cli/src/commands/Pr/SessionSources.service.ts:101` | `O.match(A.head(Str.split("\n")(Str.trim(text))), { onNone: () => "", onSome: (line) => line })` | `O.getOrElse(A.head(Str.split("\n")(Str.trim(text))), () => "")` |
| `packages/tooling/tool/cli/src/commands/Infra/PlanCheck.check.ts:423` | `O.match({ onNone: () => PlanFinding.cases.Keeps.make({ … }), onSome: (lost) => lost })` | `O.getOrElse(() => PlanFinding.cases.Keeps.make({ … }))` |
| `apps/inventory/cli/src/commands/Journey/GridKeys.rules.ts:196` | `O.match(after, { onNone: () => "null", onSome: (text) => text })` | `O.getOrElse(after, () => "null")` |
| `packages/foundation/ui-system/ui/src/components/data-grid/data-grid-features.ts:837` | `O.match({ onNone: () => { const made = make(); …; return made }, onSome: identity })` | `O.getOrElse(() => { const made = make(); …; return made })` |
| `packages/foundation/ui-system/ui/src/components/data-table/data-table-sort-menu.tsx:293` | `O.match({ onNone: () => sort.id, onSome: (found) => found })` | `O.getOrElse(() => sort.id)` |
| `packages/tooling/tool/cli/test/EffectIdiomsIndex.test.ts:170` | `${O.match(module.summary, { onNone: () => "-", onSome: (text) => text })}` | `${O.getOrElse(module.summary, () => "-")}` |

What the fix must leave, with the reason:

| Shape | Why it is left |
| --- | --- |
| `O` not bound by `import * as O from "effect/Option"` in this file, or a second binding named `O` anywhere in it (a parameter, a local) | `O.getOrElse` may not exist on that `O`, or a shadowing `O` may be another module. A file-wide scan for a second declaration of `O` is the syntax test. |
| `identity` not imported as `identity` from `"effect/Function"` (imported under that name from elsewhere, declared locally, or aliased `identity as id`) | A local `identity` could do anything; the equivalence holds only for Effect's |
| `F.identity` where `F` is not `import * as F from "effect/Function"` | the same |
| `onSome: (a: T) => a`, an identity arrow with a type on its parameter | The written type may differ from the option's element type, and `getOrElse` returns the element type. Behaviour is the same, but the type-check may not be, so the fix leaves it to a reader. |
| An `onNone` written as a method (`onNone() { … }`), a getter, or a computed key; a spread in the handlers (`{ ...base, onSome: identity }`); any third property | the text of `onNone` cannot be copied as an argument, or the object carries more than the two handlers |
| A call with a spread argument, or not one or two arguments | the arity tells the form, and here it does not |
| A comment in the handlers object outside `onNone`'s span | it would be lost |

### Why behaviour is kept

- **What runs.** In effect 4.2.0, `match` is `isNone(self) ? onNone() : onSome(self.value)` and `getOrElse` is
  `isNone(self) ? onNone() : self.value` (`node_modules/effect/src/Option.ts`, lines 499 and 736). With `onSome` the
  identity, the two return the same value for every input. `match` destructures the handlers, so `onNone` is called as
  a plain function in both, never as a method, and `this` cannot differ.
- **Evaluation order.** In the data-first form, `x` is evaluated, then the object literal, whose property values are
  evaluated in source order. In the rewrite, `x` is evaluated, then `N`. The only expression dropped is `I`, which is an
  identifier read, a member read on an import namespace, or an arrow being created; none can run code. When `onSome`
  comes before `onNone` in the object, `N` still evaluates after `x` and before the call in both forms.
- **Laziness.** `onNone` stays a function value given to the call, called only on `None`, in both.
- **Generators, `this`, thrown errors.** Nothing here is a generator, and no handler is moved between scopes. A throw
  inside `onNone` throws from the same call frame order in both.
- **Shadowing.** The two binding checks above (`O`, `identity` or `F`) are made on the whole file's declarations, not
  only at the top: the rule leaves a file with any second declaration of the name, which is stricter than scope
  analysis needs to be.
- **Formatting.** The output is one call shorter. oxfmt may join or split lines; the fix writes no whitespace of its
  own but the space after a comma it inserts nowhere (both edits replace whole nodes).

**Idempotence.** The output has no `O.match` with an identity `onSome` at the rewritten places, so `identityMatches`
finds nothing there and the fix makes no edit. The import edit runs only when a rewrite of the same pass removed the
last use, so a second run, which has no rewrite, removes nothing.

### Verdict

**Safe as specified**, under the binding checks above. The census was right about this law; its "header" reading held
up when the finder was read whole.

### The ledger

37 places in 21 files: `apps/inventory/ledgers/option-identity.json` holds 1, `packages/tooling/tool/cli/...` holds 22 in 14
files, and `packages/foundation/ui-system/ui/ledgers/option-identity.json` holds 14 in 6 files. By reading each place, all
37 are in the shapes the fix rewrites: no type on an identity parameter, no comment in a handlers object, and `O` and
`identity` bound as the checks ask in every file read.

The 14 in the ui package are all under `packages/foundation/ui-system/ui/src/components/`, which is a vendored folder
(`vendoredFolders` in `internal/uiPackages.ts`). The brief's No-gos say "No sweep of the vendored components". A sweep
that keeps to that clears 23 and leaves 14, and the SPEC's acceptance line ("The ledgers of `option-identity` and
`test-bodies` are empty on `main`") cannot be met without breaking the No-go. This is under Needs Benjamin.

## 2. `test-bodies`

### Where it is

`testBodiesSpec` in `LoopLaws.check.ts`, a `ListedSpec`, with `isTest(read.file) ? thunkedGenerators(program) : []`.
`thunkedGenerators` in `internal/loopLawsCode.ts` takes every argument of a call whose callee chain starts at `it` or
`test` (`calleeRoot`), and flags an `ArrowFunctionExpression` with an expression body that is `Effect.gen(…)` or
`Effect.scoped(Effect.gen(…))`. The owner must be spelled `Effect`. It does not look at the arrow's parameters, at
`async`, at a type on the arrow, or at `Effect.gen`'s arguments. Its tests are the `bodies` lines of `LoopLaws.test.ts`.

### The rewrite

One edit: the arrow's span is replaced.

| Body | Replacement text |
| --- | --- |
| `() => Effect.gen(G)` | `Effect.fnUntraced(` + text of `G` + `)` |
| `() => Effect.scoped(Effect.gen(G))` | `Effect.fnUntraced(` + text of `G` + `, Effect.scoped)` |
| `(p) => Effect.gen(function* () {…})`, one plain parameter | `Effect.fnUntraced(function* (p) {…})`: the parameter list of `G` gets `p`'s text |

`G` is the `function*` expression given to `Effect.gen`, copied whole, so every comment inside its body is kept. No import
edit is needed: `Effect.fnUntraced` and `Effect.scoped` are read from the same `Effect` binding the original already
reads `Effect.gen` from, in the same scope.

### Cases

All 64 ledger places are the second shape, `() => Effect.scoped(Effect.gen(function* () { … }))`: 64 matches of that
pattern in the 13 listed files, 0 with a parameter, 0 with a type on the arrow, 0 with a comment between `=>` and
`Effect.gen(`, and no `this` or `arguments` in those files' generator bodies (checked by `rg`, not by the law's walk).

| File | Before | After |
| --- | --- | --- |
| `packages/review/test/Kept/KeptStore.test.ts:27` | `it.effect("reads the default, …", () =>`<br>`Effect.scoped(Effect.gen(function* () { … })))` | `it.effect("reads the default, …", Effect.fnUntraced(function* () { … }, Effect.scoped))` |
| `packages/review/test/SavedProgress/SavedProgress.test.ts:232` | `it.effect("reads a version-one draft …", () => Effect.scoped(Effect.gen(function* () { … })))` | `it.effect("reads a version-one draft …", Effect.fnUntraced(function* () { … }, Effect.scoped))` |
| `packages/review/test/SavedProgress/StoredKeys.test.ts:374` | `` it.effect(`reads ${name} as none, …`, () => Effect.scoped(Effect.gen(function* () { … }))) `` | `` it.effect(`reads ${name} as none, …`, Effect.fnUntraced(function* () { … }, Effect.scoped)) `` |
| `packages/review/test/Region/ReviewRegion.atoms.test.ts:433` | `it.effect("leaves frames and the key listener …", () => Effect.scoped(Effect.gen(…)))` | `it.effect("leaves frames and the key listener …", Effect.fnUntraced(…, Effect.scoped))` |
| `packages/client/test/Model.atoms.test.ts:458` | `it.effect("is one command per press: …", () => Effect.scoped(Effect.gen(…)))` | `it.effect("is one command per press: …", Effect.fnUntraced(…, Effect.scoped))` |
| `packages/client/test/SayError.test.ts:618` | `it.live("over the kit's HTTP client, …", () => Effect.scoped(Effect.gen(…)))` | `it.live("over the kit's HTTP client, …", Effect.fnUntraced(…, Effect.scoped))` |
| `packages/catalog/domain/test/MySteps.api.test.ts:141` | `it.effect("pages decisions and reads the sealed level …", () => Effect.scoped(Effect.gen(…)))` | `it.effect("pages decisions and reads the sealed level …", Effect.fnUntraced(…, Effect.scoped))` |
| `apps/inventory/test/server/RequestTelemetry.test.ts:386` | `it.live("a request whose exporters cannot be built …", () => Effect.scoped(Effect.gen(…)))` | `it.live("a request whose exporters cannot be built …", Effect.fnUntraced(…, Effect.scoped))` |
| `LoopLaws.test.ts` fixture | `it.effect("a", () => Effect.gen(function* () {}))` | `it.effect("a", Effect.fnUntraced(function* () {}))` |
| `LoopLaws.test.ts` fixture | `it.effect.each([1])("d", () => Effect.gen(function* () {}))` | `it.effect.each([1])("d", Effect.fnUntraced(function* () {}))` |

What the fix must leave:

| Shape | Why it is left |
| --- | --- |
| `Effect.gen({ self }, G)` or any first argument besides the generator | `gen` calls `G` with `this` bound to `self`; `fnUntraced` binds `this` to the caller's. Different `this`. |
| A generator that reads `this` or `arguments` anywhere outside a nested non-arrow function | `gen` calls `body()` with no arguments and no receiver; `fnUntraced` calls `body.apply(this, arguments)`, so both would change |
| An arrow with a parameter that is not a plain identifier (destructured, defaulted, rest), or with two or more | A destructuring or a default would move from the call of the arrow, which throws at once, to the call of the generator, which `fnUntraced` makes inside `suspend`: a thrown error would become a defect |
| A generator that already has parameters, when the arrow has one | the two parameter lists cannot be merged without a choice |
| An `async` arrow | it gives back a promise of an effect today; the rewrite would change what the runner receives |
| An arrow with a return type or type parameters | the type would be lost; the type-check may then disagree |
| `Effect` not bound by `import * as Effect from "effect/Effect"`, or a second binding named `Effect` | `fnUntraced` may not exist on that binding |
| A comment between `=>` and `Effect.gen(`, between `Effect.scoped(` and `Effect.gen(`, or after `G` inside those calls | it would be lost |

### Why behaviour is kept

Read from `node_modules/effect/src/internal/effect.ts`, lines 1375 to 1420, in effect 4.2.0:

- `gen(body)` returns `suspend(() => fromIteratorUnsafe(body()))`. `fnUntraced(body)` returns a function whose call
  returns `suspend(() => fromIteratorUnsafe(body.apply(this, arguments)))`. With pipeables it builds the same
  suspended effect and then applies `pipeables[i](effect, ...args)` in order.
- **What the runner receives.** Today `it.effect` receives the arrow and calls it, getting
  `gen(G)` or `scoped(gen(G))`. After the rewrite it receives the `fnUntraced` function and calls it, getting
  `suspend(… G.apply(this, args) …)`, or `scoped(that)`, since `Effect.scoped` is given the effect and the test's
  context argument and takes only the first. The same generator runs, at the same moment: when the effect is run, not
  when the function is called.
- **Laziness and errors.** `G` is called inside `suspend` in both, so a throw at its start is a defect in both.
  A plain-identifier parameter binds at the call of `G` in the rewrite and at the call of the arrow today, and binding
  an identifier cannot throw.
- **`this` and `arguments`.** `gen` calls `body()`, so `this` is `undefined` (module code is strict) and `arguments` is
  empty. `fnUntraced` passes the runner's receiver and arguments. The leave rule above covers both, so in a rewritten
  body neither is read.
- **The function's `length`.** `fnUntraced` sets `length` to `body.length`: 0 for `function* ()`, the same as the arrow
  `() =>`. With one parameter, both are 1.
- **Generators versus arrows.** The arrow returned an effect value; the replacement is a function returning an effect
  value. The runner treats both as the test function. `@effect/vitest` hands it the test context; neither form reads it
  in the 64 places.
- **Shadowing.** `Effect` is read in the same scope as before, so it is the same binding; the leave rule makes sure it
  is the module.

**Idempotence.** The output has no arrow at the place, so `thunkedGenerators` finds nothing there. A second run makes
no edit.

### Verdict

**Safe for a narrower set**: an arrow with no parameter or one plain identifier parameter, no `async`, no type on it,
no comment outside `G`, an `Effect.gen` with the generator as its only argument, and a generator that reads neither
`this` nor `arguments`. Every one of the 64 ledger places is in that set. The census said `safe, syntax` without the
conditions; they are needed for new code, not for the ledger.

### The ledger

64 places in 13 files across four ledgers: `apps/inventory` 4, `packages/catalog/domain` 14, `packages/client` 30,
`packages/review` 16. The sweep clears all 64 and empties all four ledgers.

## 3. `props-types`

### Where it is

Not a `ListedSpec`. `PropsTypes.check.ts` reads each `.tsx` of a UI package's `src/` (`isPropsTypesFile`: not a test,
not vendored), calls `readPropsTypes({ file, source })` in `internal/propsTypesCode.ts`, and holds the findings to
`ledgers/props-types.json` with `heldFindings`. `readPropsTypes` calls `readProgram`, then
`uiComponentsOf({ program, source })` in `internal/uiComponentsCode.ts` and `faultOf` for each exported component.
`faultOf` gives one of five faults: `Inline` (a type literal), `Written` (another type written in place, an intersection
or a union), `Misnamed` (a type of another name), `Elsewhere` (`<Component>Props` imported) and `Anonymous` (a default
export with no name). The props type is the first parameter's annotation, or `forwardRef`'s second type argument when
the function's parameter has none. The standard is [building screens](../../../docs/standards/building-screens.md):
"a type alias or an interface, exported or not, generics allowed". The tests are in
`packages/tooling/tool/cli/test/PropsTypes.test.ts`.

To give it a `fix`, the reading must be split from the reading of the file, as the listed laws already are:

- `propsTypesIn({ file, source, program })`: the body of `readPropsTypes` after `readProgram`, returning the found
  components with the `UiComponent` each came from. The `UiComponent` must also carry the span of the type node it read
  (`PropsType`'s `written` is text only today) and the span of the top-level statement that declares the component.
- `propsTypesFix: (program, read) => ReadonlyArray<Rewrite>` in `PropsTypes.check.ts`, built on `propsTypesIn`.
- The runner gives it the same `{ file, source, comments }` and `program` it gives a `ListedSpec`, under
  `isPropsTypesFile(sources)` with `sources` read once per hook call (`uiPackages()` lists the UI packages from their
  manifests).

### The rewrite

For a component `Card` with fault `Inline`, `Written` or `Misnamed`, two edits, with no import edit:

1. **Insert** at the start of the leading comment block of the component's top-level statement (the first comment
   with no blank line between it and the statement or the next such comment), or at the statement's start when it has
   none: `type CardProps = ` + the written type's source text + `\n\n`.
2. **Replace** the written type node's span (the first parameter's annotation, or `forwardRef`'s second type argument)
   with `CardProps`.

The alias is not exported: the standard allows it, 146 of the tree's 281 `…Props` declarations in `.tsx` files are
not exported, and an export would add a declaration that the documentation laws read. The repository does not set
`isolatedDeclarations`, and `verbatimModuleSyntax` does not touch a type alias, so a private alias used by an exported
function is accepted.

### Cases

The ledger is empty and the law passes on the tree with no ledger places, so there is no refused component in it to
take a "before" from. The "after" forms below are real code, 281 of them in the tree. The "before" forms are the law's
own fixtures in `PropsTypes.test.ts` and what an agent writes.

| Before | After |
| --- | --- |
| `export function Inline({ at }: { readonly at: number }) { return <b>{at}</b> }` (the fixture at line 99) | `type InlineProps = { readonly at: number }`<br><br>`export function Inline({ at }: InlineProps) { … }` |
| `export const Wrong = forwardRef<HTMLDivElement, { readonly open: boolean }>((props, ref) => <div ref={ref} />)` (line 139) | `type WrongProps = { readonly open: boolean }`<br><br>`export const Wrong = forwardRef<HTMLDivElement, WrongProps>(…)` |
| `export const Card = (props: { readonly title: string }) => …` | `type CardProps = { readonly title: string }`<br><br>`export const Card = (props: CardProps) => …` |
| `export const Columns = (props: MatchingProps & { readonly table: ReviewTable }) => …` | `type ColumnsProps = MatchingProps & { readonly table: ReviewTable }` (the form of `packages/review/src/Region/ReviewTableOptions.component.tsx:66`) |
| `export function VendorsForm(props: CellFormProps) { … }` | `type VendorsFormProps = CellFormProps`, the standard's own example |
| `export const Facets = memo(function Facets(props: { readonly region: Region }) { … })` | `type FacetsProps = { readonly region: Region }`, with `props: FacetsProps` |
| a component with a JSDoc block above it | the alias goes above the JSDoc block, so the block stays on the component |

What the fix must leave:

| Shape | Why it is left |
| --- | --- |
| `Elsewhere`: `CardProps` imported from another file | Declaring it here means copying a type from another file, which this fix may not read |
| `Anonymous`: `export default function (props: …)` | It needs a name, which is a choice |
| `Written` or `Misnamed` where the written type mentions `CardProps` itself (the law's "folded" case) | An alias would refer to itself; the standard asks a person to fold what it adds into the declaration |
| A generic component (`function ListTable<Row>(props: { rows: … })`), or a written type that names a type parameter of the component | The alias needs the same parameters with their constraints and defaults; possible, but not from one reading. Left for a person |
| Any declaration, import or type parameter in the file already named `CardProps` | the new alias would clash |
| A comment between the parameter's `:` and its type, which is outside the copied span | it would be lost |

### Why behaviour is kept

Every edit is inside a type position or adds a type alias, and TypeScript erases both. The emitted JavaScript of the
file is byte for byte the same before and after, so no evaluation order, `this`, laziness or error can change. What
can change is the type-check. A type alias is transparent: `CardProps` is the same type as the text it names, in the
same module scope, since a type alias at the top of a module sees every module-level name the parameter's type saw.
The leave rules cover the only ways it could differ: a name already taken, and type parameters that are in scope at the
parameter and not at the top.

**Idempotence.** After the rewrite the component's first parameter is `CardProps`, a name `typesDeclaredIn` now lists,
so `faultOf` gives none and the fix makes no edit.

### Verdict

**Safe for a narrower set**: the faults `Inline`, `Written` and `Misnamed`, on a non-generic component, when the
written type does not mention the wanted name and nothing in the file is already called it. The census's "types only,
one file" was right; it did not say the law is not on the `ListedSpec` harness, which costs the split above.

### The ledger

`ledgers/props-types.json` is `{}`: 0 places. The fix serves new code only, and there is nothing to sweep. Every
`.tsx` in reach passes today.

## 4. `test-asserts`, the `None` shapes

### Where it is

`testAssertsSpec` in `LoopLaws.check.ts`, a `ListedSpec`, test files only. `handNarrowings` in
`internal/loopLawsCode.ts` flags two shapes. The first is `assertTrue(G)` or `assertFalse(G)`, where `G` is a call of
`Result`, `Exit`, `O` or `Option` `.isSuccess`, `.isFailure`, `.isSome` or `.isNone`, or such a call curried once. The
second is `expect(G).toBe(true | false)`, where `G` is a guard starting `is` of `Result`, `Exit`, `O`, `Option`, `S`,
`Schema`, `P` or `Predicate`, the curried `S.is(X)(v)` among them. The callee must be the identifier `assertTrue`,
`assertFalse` or `expect`; how it was imported is not read.

### The rewrite

The `None` shapes, each one edit replacing the whole call expression's span, and one import edit:

| Shape | Replacement |
| --- | --- |
| `expect(O.isNone(x)).toBe(true)` | `assertNone(x)` |
| `expect(O.isSome(x)).toBe(false)` | `assertNone(x)` |
| `assertTrue(O.isNone(x))` with no second argument | `assertNone(x)` |
| `assertFalse(O.isSome(x))` with no second argument | `assertNone(x)` |

`x` is the guard's argument, copied whole. `O` may also be spelled `Option`, when the file binds it.

The import edit: when the file has no binding named `assertNone`, add `assertNone` to its
`import { … } from "@effect/vitest/utils"` in ASCII order among the names. When it has no such import, insert
`import { assertNone } from "@effect/vitest/utils"` after its last import declaration. When the rewrite removed the last
use of `assertTrue`, `assertFalse` or `expect`, remove that name from its import, and the declaration when it was the
only name. The `imports` repair does neither.

### Cases

By pattern search (not by the law's walk), the tree outside the scratchpad holds 22 places of the first shape and none
of the other three: `rg -U 'expect\(\s*(O|Option)\.isNone\(…\)\s*\)\s*\.toBe\(true\)'` over test files. Of the 22,
18 are in files the ledgers list. Three are in `packages/foundation/modeling/utils/test/Option.test.ts`, which no ledger
lists and which the law probably does not read, as a file of the kit held by its hash (not checked). One is in
`packages/tooling/tool/cli/test/Census.test.ts:119`, a file `e7d2015a4` added that the cli's ledger does not list: read
this way, `test-asserts:check` refuses it on this tree. That was not run.

| File | Before | After |
| --- | --- | --- |
| `packages/tooling/tool/cli/test/AtomNames.test.ts:212` | `expect(O.isNone(faultOf({ name: "Atom", maker: "Other" }))).toBe(true)` | `assertNone(faultOf({ name: "Atom", maker: "Other" }))` |
| `packages/tooling/tool/cli/test/AtomBuilds.test.ts:320` | `expect(O.isNone(stoppedIn(said))).toBe(true)` | `assertNone(stoppedIn(said))` |
| `packages/tooling/tool/cli/test/PatchMutants.test.ts:177` | `expect(O.isNone(resultOf(VitestReport.make({ testResults: [empty] })))).toBe(true)` | `assertNone(resultOf(VitestReport.make({ testResults: [empty] })))` |
| `packages/tooling/tool/cli/test/Sync.test.ts:100` | `expect(O.isNone(arrayOf("absent")(config))).toBe(true)` | `assertNone(arrayOf("absent")(config))` |
| `packages/tooling/tool/cli/test/Vitest.test.ts:207` | `expect(O.isNone(answer.report)).toBe(true)` | `assertNone(answer.report)` |
| `packages/client/test/Seed.atoms.test.ts:264` | `expect(O.isNone(t.rows.peek(t.registry))).toBe(true)` | `assertNone(t.rows.peek(t.registry))`, with `assertNone` added to `import { assertDefined, assertSome } from "@effect/vitest/utils"` |
| `packages/client/test/Member.atoms.test.ts:88` | `expect(O.isNone(AsyncResult.value(switching))).toBe(true)` | `assertNone(AsyncResult.value(switching))` |
| `packages/catalog/web/test/Draft/ReviewActStorage.test.ts:201` | `expect(O.isNone(screenParts("progress:v2:o:m:import"))).toBe(true)` | `assertNone(screenParts("progress:v2:o:m:import"))` |
| `packages/ontology/test/Generated.test.ts:678` | `expect(O.isNone(iri("https://example.org/a\u0001b"))).toBe(true)` | `assertNone(iri("https://example.org/a\u0001b"))`, with `assertNone` added beside `assertTrue` |
| `packages/kernel/test/Kernel.test.ts:328` | `expect(O.isNone(made.reference)).toBe(true)` | `assertNone(made.reference)`; the file already imports `assertNone` |
| `packages/review/test/Draft/TotalCells.property.test.ts:59` | `expect(O.isNone(S.decodeUnknownOption(TotalCells)(source))).toBe(true)` | `assertNone(S.decodeUnknownOption(TotalCells)(source))` |
| `packages/foundation/modeling/xlsx/test/XlsxSchemas.property.test.ts:358` | `expect(O.isNone(XlsxCalendar.toDateTime(60, "Date1900"))).toBe(true)` | `assertNone(XlsxCalendar.toDateTime(60, "Date1900"))` |

What the fix must leave:

| Shape | Why it is left |
| --- | --- |
| `assertTrue(O.isSome(x))`, `expect(O.isSome(x)).toBe(true)`, `expect(O.isNone(x)).toBe(false)` (233 + about 87 places) | `assertSome` needs the expected value, which the test does not state; [the reviewed sweep](../../../explorations/codemods/decisions/2026-12-05-the-test-asserts-sweep-yields-the-value.md) writes `yield* Effect.fromOption` |
| Every `Result` and `Exit` shape (60 + part of the 109 `expect` forms) | the expected value or cause is not in the test |
| `assertTrue(O.isNone(x), "message")` or `assertFalse(…, "message")` | `assertNone` takes no message; it would be dropped (`LoopLaws.test.ts:38` is this shape) |
| `expect(O.isNone(x)).toBe(decodes)`: a value not a literal | the law does not flag it; nothing to fix |
| `assertTrue`, `assertFalse` or `expect` not imported from `@effect/vitest/utils`, `@effect/vitest` or `vitest` | a local helper of the same name could do anything |
| `O` or `Option` not bound to `effect/Option` | `isNone` may be another module's |
| A file with a binding named `assertNone` that is not the `@effect/vitest/utils` import | it would clash or call the wrong thing |
| A call that is not an expression statement (its value is used) | it keeps the rule simple; none was found |
| A comment inside the replaced call outside `x` | it would be lost |

### Why behaviour is kept

- **What passes and what fails.** `expect(b).toBe(true)` fails unless `Object.is(b, true)`. `assertTrue(b)` is
  `strictEqual(b, true)` through `node:assert`, the same test. `assertNone(o)` is
  `deepStrictEqual(o, Option.none())` (`node_modules/@effect/vitest/src/utils.ts:240`). For an `Option` made by Effect,
  `isNone(o)` is true exactly when `o` is the library's `None`, which is deep-strict-equal to `Option.none()`, and a
  `Some` never is. Pass and fail are the same for every `Option` value. A value that is not an `Option` at run time but
  has `_tag: "None"` would pass `isNone` and fail `assertNone`; the type-check rules it out, since `O.isNone` takes an
  `Option`, and no such value was found.
- **Order.** `x` is evaluated once in both, and nothing else in the call has an effect.
- **The assertion count.** `expect` counts toward Vitest's `expect.assertions(n)` and `expect.hasAssertions()`;
  `assertNone`, built on `node:assert`, does not. No file in the tree uses either or `requireAssertions` (`rg`), and the
  fix leaves a file that does.
- **The message on failure** differs (Vitest's diff against Node's). It is test output, not what the code does.
- **Types.** `assertNone` narrows `o` to `None<never>`, while `expect` narrowed nothing. A later read of `o` as a `Some`
  in the same block would then fail the type-check where it passed before; CI's type-check judges the sweep.

**Idempotence.** `assertNone(x)` is not one of the flagged callees, so the fix makes no second edit. The import edit
adds `assertNone` only when a rewrite of the same pass added a use.

### Verdict

**Safe as specified** for the four `None` shapes, under the binding checks. The census's example
(`assertTrue(O.isNone(x))`) is a shape with no place in the tree. The real `None` places are the `expect` form, and the
census did not say so.

The census also missed a larger safe shape of this law. `expect(G).toBe(true)` with `G` a guard of `S`, `Schema`, `P`
or `Predicate` (`expect(S.is(Row)(v)).toBe(true)`) can become `assertTrue(G)`, and `.toBe(false)` can become
`assertFalse(G)`. The law's own `instead` text names `assertTrue(S.is(X)(value))` as the form to write, and `handNarrowings`
does not flag it, since those modules are not in `narrowedModules`. The reasoning above (`Object.is` against
`strictEqual`, the same evaluation, no assertion count in use) holds unchanged. By the same search there are 209
such places. Taking them would clear about a third of the ledger. Whether this goal takes them is a scope question,
under Needs Benjamin.

### The ledger

611 places in 180 files across 25 ledgers. By pattern search, 233 are `assertTrue(O.isSome(…))`, 60 are
`assertTrue`/`assertFalse` of `Result` or `Exit`, 209 are `expect` of an `S`/`P` guard, and 109 are `expect` of a
`Result`, `Exit` or `Option` guard, of which 22 are the `None` shape. The fix clears 18 of the 611 places, those in
ledgered files; 593 stay, and the sweep does not empty any ledger it touches unless a file held only `None` shapes. With
the guard shape as well, it would clear about 227, and 384 would stay for the reviewed sweep.

## 5. `reporting`, the Info

### Where it is

`reportingSpec` in `Failures.check.ts`, a `ListedSpec` with no ledger, reading every code file but tests and the
shapes laws' `leftOut`. `undeclaredRefusals` in `internal/failuresCode.ts` flags a `ClassDeclaration` or
`ClassExpression` whose `superClass` has, anywhere inside it, a property `httpApiStatus` whose value is a number
literal from 400 to 499. It flags it when `declaredLevel(body)`, the first string literal inside the first computed
member keyed `[ErrorReporter.severity]`, is not `levelFor(status)`: `"Warn"` for 409 and 429, `"Info"` for the rest.
The tests are in `packages/tooling/tool/cli/test/Failures.test.ts`.

### The rewrite

Only for a class with no member keyed `[ErrorReporter.severity]` at all, whose status is neither 409 nor 429, and whose
`superClass` is a call chain rooted at `S.TaggedError` or `Schema.TaggedError` bound to `effect/Schema`:

1. **Insert** right after the `{` of the class body:

   ```ts
   /** A refusal: one Info line naming who was refused what, with no stack. */
   override get [ErrorReporter.severity](): LogLevel.Severity {
     return "Info"
   }
   ```

   The doc line is the one the tree already writes on this getter (`packages/catalog/contract/src/Catalog.contract.ts:387`).
2. **Imports**, when absent: `import * as ErrorReporter from "effect/ErrorReporter"` and
   `import type * as LogLevel from "effect/LogLevel"`, inserted after the last import declaration. That is how the 23
   getters in the tree import them.

### Cases

The law has no ledger and the tree has no place it refuses. The "after" form is real: 23 classes write the getter, 12
of them on `S.TaggedError` and the rest in other forms, and 9 write a field. The "before" forms are the law's fixtures
and the shapes an agent writes.

| Before | After |
| --- | --- |
| `export class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}` (`Failures.test.ts:165`) | `… { httpApiStatus: 404 }) {`<br>`/** … */ override get [ErrorReporter.severity](): LogLevel.Severity { return "Info" }`<br>`}` |
| `class NotFound extends S.TaggedError<NotFound>()("NotFound", { id: S.String }, { description: "…", httpApiStatus: 404 }) { get reason() { … } }` | the getter inserted before `get reason()` |
| `class Forbidden extends S.TaggedError<Forbidden>()("Forbidden", {}, { httpApiStatus: 403 }) {}` | the getter, Info |
| `class Invalid extends S.TaggedError<Invalid>()("Invalid", {}, { httpApiStatus: 422 }) {}` | the getter, Info |
| `class Gone extends Schema.TaggedError<Gone>()(…, { httpApiStatus: 410 }) {}`, the file has no `ErrorReporter` import | the getter, and both imports added |
| a file that already imports `ErrorReporter` and `LogLevel` (`packages/catalog/contract/src/Catalog.contract.ts:10-11`) | the getter only |

What the fix must leave:

| Shape | Why it is left |
| --- | --- |
| A 409 or a 429 with no severity | `"Warn"` changes the level a reporter writes (undeclared is `"Info"`); [decided reviewed](../../../explorations/codemods/decisions/2026-12-05-a-rewrite-that-changes-behaviour-is-reviewed.md) |
| A member keyed `[ErrorReporter.severity]` with the wrong level, or with a value the law cannot read as a literal | changing it changes the level; adding a second member would duplicate the key |
| `Domain.Rejection(…)` and any superclass other than a `TaggedError` | the standard's form there is a field (`override readonly [ErrorReporter.severity]?: … = "Info"`), an own enumerable string-keyed property that changes `Object.keys`, `JSON.stringify` and Vitest's `toEqual` on the instance. Reviewed. |
| `ErrorReporter` or `LogLevel` already bound to something else | the inserted names would mean another thing |
| A `ClassExpression` with no body braces of its own, or an anonymous class | it keeps the insertion point plain; none exists |

### Why behaviour is kept

- **What a reporter writes.** `ErrorReporter.getSeverity(error)` returns `error[severity]` when the key is `in` the
  error and its value is a known level, and `"Info"` otherwise (`node_modules/effect/src/ErrorReporter.ts:504-509`). The
  reporter loop reads severity only through `getSeverity` (line 161). Undeclared gives `"Info"`; the getter gives
  `"Info"`. Same.
- **Who else reads the key.** In effect 4.2.0's source, nothing outside `ErrorReporter.ts` reads it (`rg`). In the
  tree, nothing reads it either: no `getSeverity`, no `[ErrorReporter.severity]` read and no `in` test outside the
  declarations themselves (`rg`).
- **What else changes.** The getter is on the class's prototype: not an own property, not enumerable on the
  instance, so `Object.keys`, `JSON.stringify`, Effect's structural `Equal`, Vitest's `toEqual` and the schema's
  encoding are unchanged. `"~effect/ErrorReporter/severity" in error` becomes true, and the field read gives `"Info"`
  in place of `undefined`; the two checks above say nothing reads them.
- **Imports.** `ErrorReporter` is a value import that loads `effect/ErrorReporter`, a module the program already loads
  through `effect`'s runtime. `LogLevel` is type-only and erased.
- **`override`.** The 12 `S.TaggedError` getters in the tree already compile with `override`, so the base declares the
  member.

**Idempotence.** `declaredLevel` now finds `"Info"`, which is `levelFor(status)`, so the class is not flagged and the
fix makes no edit. The import edit runs only with a rewrite in the same pass.

### Verdict

**Safe for a narrower set**: Info on an `S.TaggedError` or `Schema.TaggedError` class that declares no severity. The
census was right that Info keeps behaviour, and right to send Warn to review. It did not see that the
`Domain.Rejection` form is a field, which is not safe.

### The ledger

No ledger: 0 places. The fix serves new code only.

## 6. `hazards`, the spelling

### Where it is

`hazardsSpec` in `Comments.check.ts`, a `ListedSpec` with no ledger, reading tests too (`commentsLeftOut`).
`hazardOffsets` in `internal/commentsCode.ts` takes every prose line of every comment (`proseLines`, which leaves code
fences and `@example`) that matches
`hazardMark = /^\s*(?:hazard|gotchas?|warning|caution|danger|beware|careful)\b\s*[:!—-]/i`. It passes the line only
when it is a line comment, matches `hazardForm = /^ hazard: \S/`, and starts inside a function's body (`bodiesOf`). The
standard is the decision `a-hazard-is-marked-in-a-body-and-is-gotchas-on-a-declaration` the check's header points to.
The tests are in `packages/tooling/tool/cli/test/Comments.test.ts` (`hazardsSource`, `hazardsClean`).

### The rewrite

For a line comment inside a function's body whose mark is the word `hazard` in any case, with any of the separators
`:`, `!`, `—` or `-` and any spacing, one edit replaces the comment's text span after `//` with
` hazard: ` + the rest of the line with leading white space trimmed. No import.

### Cases

The law has no ledger and refuses every place, so the tree has none: the only lines `rg` finds that the mark matches
and the form does not are inside template strings of `Comments.test.ts`, which are not comments. There are 15
`// hazard: ` lines in the tree in the right form. The "before" forms are the law's fixtures.

| Before | After |
| --- | --- |
| `  // Hazard: spelt with a capital.` (`Comments.test.ts:104`) | `  // hazard: spelt with a capital.` |
| `  // hazard:no blank after the colon.` (line 107) | `  // hazard: no blank after the colon.` |
| `  // HAZARD - the cache is shared` | `  // hazard: the cache is shared` |
| `  //hazard: x` | `  // hazard: x` |
| `  //  hazard:  x` | `  // hazard: x` |
| `  // Hazard! the write is not atomic` | `  // hazard: the write is not atomic` |

What the fix must leave:

| Shape | Why it is left |
| --- | --- |
| `// Warning: another word for it.` (line 105), and `Gotcha`, `Caution`, `Danger`, `Beware`, `Careful` | The pattern also catches prose ("Warning: level for a 409"). Calling it a hazard is a reading, so a person chooses. |
| `/* hazard: a block, not a line. */` (line 106) | turning a block into a line comment can comment out code that follows it on the line |
| `/** hazard: … */` and any mark in a doc block (line 102) | it belongs in the declaration's **Gotchas**, which a person words |
| A mark outside a function's body (line 101) | the same: it is **Gotchas** on a declaration |
| `// hazard:` with nothing after the mark | there is no hazard to say; `hazardForm` needs a character after |

### Why behaviour is kept

Only the text of a line comment changes. The emitted code is the same, and no law reads comment words as code. The
`provenance` and `comment-paths` laws read the same words before and after. The rewrite keeps every word after the mark.

**Idempotence.** The output matches `hazardForm` inside a body, so `hazardOffsets` passes it and the fix makes no edit.

### Verdict

**Safe for a narrower set**: the mark spelled `hazard` in another case, separator or spacing. The census's example
(`// HAZARD - x`) is in that set; the other five words are not safe from syntax.

### The ledger

No ledger: 0 places. The fix serves new code only.

## 7. `module-headers`, the comment form

### Where it is

`moduleHeadersSpec` in `IdiomRules.check.ts`, a `ListedSpec` with no ledger, its `offsets` `headersBroken` in
`internal/idiomsCode.ts`. Past a hashbang and a tool's directive comments, the first comment before the first statement
is read as the header. A `//` or a `/* */` there is a break in any file. A JSDoc block with no
`@packageDocumentation` is a break in a source module (`isSourceModule`: not a test, a config or a vendored component),
and so is no comment at all. A comment after an opening `"use client"` is a header in the wrong place. A header with no
blank line after it is a break (IM-2 of [imports](../../../docs/standards/imports.md)), at the header's end. The tests
are in `packages/tooling/tool/cli/test/IdiomRules.test.ts`, `describe("laws module-headers (I3)")`.

### The rewrite

Two shapes:

1. **A `//` run or a `/* */` block as the opening comment, with a blank line after it.** One edit replaces the span
   from the first comment's start to the last's end with:

   ```
   /**
    * <line 1>
    * <line 2>
    *
    * @packageDocumentation
    */
   ```

   Each line's text is the comment's text with `//` (or the block's `/*`, `*/` and a leading ` * `) and one following
   space removed. An empty `//` line becomes ` *`. A run is consecutive `//` lines with nothing but a line break between
   them.
2. **A JSDoc header with `@packageDocumentation` and no blank line after it.** One edit inserts `\n` at the header's end
   (the offset `blankAfter` reports).

No import.

### Cases

The law has no ledger and refuses every place, so the tree has none. The "before" forms are the law's fixtures and
the shapes the decision names.

| Before | After |
| --- | --- |
| `// What the module is for.\n\nexport const a = 1` | `/**\n * What the module is for.\n *\n * @packageDocumentation\n */\n\nexport const a = 1` |
| `// The tests.\n\nexport {}` in `packages/x/test/a.test.ts` | the same JSDoc form |
| `/* A button. */\n\nexport {}` | `/**\n * A button.\n *\n * @packageDocumentation\n */\n\nexport {}` |
| `// The sync.\n// It never writes main.\n\nimport …` | both lines in one JSDoc block |
| `/**\n * What the module is for.\n *\n * @packageDocumentation\n */\nimport * as A from "effect/Array"` (the fixture at line 150) | a blank line inserted after `*/` |
| the same header followed at once by `"use client"` (line 153) | a blank line inserted |

What the fix must leave:

| Shape | Why it is left |
| --- | --- |
| A `//` or `/* */` opening comment with no blank line before the first statement (the fixture `// What the module is for.\nexport const a = 1`) | It may be the comment of that first declaration, not of the module. Which it is, is a reading. |
| A JSDoc block with no `@packageDocumentation` (`/** The first export's doc. */\nexport const b = 1`) | the census's own caveat: it may be the first declaration's doc |
| A source module with no comment | the lead must be written |
| A header after `"use client"` | moving a comment above a directive keeps behaviour, but the comment may not be a header; a person reads it |
| A `//` line whose text holds `*/` | it would close the JSDoc block early |
| A run that mixes `//` and `/* */`, or a tool directive inside it | the first comment is not one plain header |

### Why behaviour is kept

Only comments and one line break change. The emitted code is the same. The one thing a header changes besides itself is
which comment oxfmt keeps with the first import, and a header with a blank line after it is already what IM-2 asks.
After the change, the documentation laws read the header as one: a lead that breaks their rules (a path, a date)
becomes their refusal and is no longer this law's. That moves a refusal between laws; it does not change behaviour.

**Idempotence.** The output is a JSDoc block with `@packageDocumentation` and, by the leave rule in shape 1 and the
edit in shape 2, a blank line after it, so `headersBroken` gives nothing and the fix makes no edit.

### Verdict

**Safe for a narrower set**: a `//` run or a `/* */` block followed by a blank line, and the missing blank line after a
JSDoc header. The census named both. It did not name the narrowing for a comment that touches the first statement.

### The ledger

No ledger: 0 places. The fix serves new code only.

## Summary

| Law | Verdict | Places cleared | Places left | Needs an import edit | Fits a one-file hook |
| --- | --- | --- | --- | --- | --- |
| `option-identity` | safe as specified | 37 by the fix (23 by a sweep that keeps out of the vendored folders) | 0 (14 in vendored folders if the sweep keeps out) | yes: removes `identity` (or `F`) when unused | yes |
| `test-bodies` | safe for a narrower set (no or one plain parameter, no `async` or type, no `{ self }`, no `this` or `arguments`) | 64 | 0 | no | yes |
| `props-types` | safe for a narrower set (`Inline`, `Written`, `Misnamed`; not generic; name free) | 0 (empty ledger) | 0 | no | yes, once its reading is split from its file read |
| `test-asserts`, `None` shapes | safe as specified | 18 of 611 (about 227 with the `S`/`P` guard shape) | 593 (about 384) | yes: adds `assertNone`, removes an unused `expect`, `assertTrue` or `assertFalse` | yes |
| `reporting`, Info | safe for a narrower set (`S.TaggedError` and `Schema.TaggedError`, no severity member, not 409 or 429) | 0 (no ledger) | 0 | yes: `ErrorReporter`, type `LogLevel` | yes |
| `hazards`, spelling | safe for a narrower set (the word `hazard` only, line comments in a body) | 0 (no ledger) | 0 | no | yes |
| `module-headers`, comment form | safe for a narrower set (a comment run with a blank line after it; the missing blank line) | 0 (no ledger) | 0 | no | yes |

No law moves to reviewed. Three census claims were wrong. The `None` places of `test-asserts` are all the `expect`
form, and there are 18 of them in the ledgers, not a share worth a sweep on its own. `props-types` is not on the
`ListedSpec` harness. The `reporting` fix cannot cover `Domain.Rejection`. One safe shape the census missed is the
`S`/`P` guard shape of `test-asserts`.

The order to build them in, each on the applier of step 1:

1. **`test-bodies`.** The simplest edit (one span, no import), 64 places, a ledger it empties, and it runs before the
   reviewed `test-asserts` sweep, which wants generator bodies.
2. **`option-identity`.** Two node edits and the first import removal, which the applier's tests then cover for every
   later fix.
3. **`test-asserts`, the `None` shapes**, after `test-bodies` (the plan's order). It brings the first import
   addition, and the `S`/`P` guard shape if Benjamin takes it.
4. **`hazards`** and **`module-headers`**, comment-only edits with no import and no ledger, together or one after the
   other. They exercise the comment spans the other fixes only avoid.
5. **`reporting`**, an insertion with two imports, which needs the most binding checks.
6. **`props-types`** last, since it first needs its reading split from its file read and the component's spans carried
   in `UiComponent`.

## Not done

- No fix was written or run, and no test. Every place count marked "by pattern search" may differ from what the law's
  walk finds by a few. A multi-line call the pattern did not match would be missed, and a match inside a string would
  be counted wrongly.
- `test-asserts:check` was not run on `Census.test.ts`. Whether the kit's hashed files include
  `packages/foundation/modeling/utils` was not checked.
- Claude Code's behaviour was not read for this file. File 2 covers the hook.
