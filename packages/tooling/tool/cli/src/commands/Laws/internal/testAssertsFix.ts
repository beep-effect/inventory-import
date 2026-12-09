/**
 * The safe fix of `test-asserts:check`: an `Option` asserted `None` by hand is written `assertNone(x)`, and a guard
 * given to `expect(…).toBe(true)` or `.toBe(false)` is written `assertTrue(G)` or `assertFalse(G)`, from the syntax
 * of one file, the value or the guard copied as it is written. The one thing not to break: a place is rewritten only
 * where every name it reads and every name it writes can only be the one it must be, and the import of the assert it
 * adds, or of a name it leaves unread, changes in the same rewrite as the places, so no pass leaves a name read but not
 * imported, or imported but unread.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { RewriteDraft, SpanEdit } from "../../Fix/Fix.schema.ts"
import type { ImportChange } from "./fixImports.ts"
import { importChangeEdits } from "./fixImports.ts"
import type { ImportUse, Span, WantedImport } from "./fixReads.ts"
import { commentSpans, declaredIn, importOf, quiet, readsOf, valueImportsFrom, within } from "./fixReads.ts"
import type { ListedSource } from "./listed.ts"
import type { HandNarrowing } from "./loopLawsCode.ts"
import { handNarrowingOf } from "./loopLawsCode.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes, nodesIn, specifierName, syntaxNodeTypes } from "./tryCode.ts"

/** What the fix reads of one file: its text, its comments' spans, its tree and every name it declares. */
interface Facts {
  readonly source: string
  readonly comments: ReadonlyArray<Span>
  readonly program: Node
  readonly declared: ReadonlyArray<Node>
}

/** What a place is written as: the assert it calls, the node whose text it is given, and the `O` its guard reads. */
interface Writing {
  readonly helper: string
  readonly kept: Node
  readonly owner: O.Option<Node>
}

/** The name a place writes its assert as, and whether the rewrite must import it. */
interface Helper {
  readonly helper: string
  readonly local: string
  readonly added: boolean
}

/** A place the fix rewrites: the law's parts of it, what it is written as, its assert and the imports it drops. */
interface Place {
  readonly narrowing: HandNarrowing
  readonly writing: Writing
  readonly helper: Helper
  readonly reads: ReadonlyArray<ImportUse>
}

/** The module the asserts the fix writes come from. */
const utils = "@effect/vitest/utils"

/** The module of Effect's Vitest, whose import a new import of the utils follows. */
const vitest = "@effect/vitest"

/** The modules an `expect` the fix reads may come from: Effect's Vitest, which gives the utils, or Vitest. */
const expectSources: ReadonlyArray<string> = [vitest, "vitest"]

/**
 * The assert and guard pairs that say `None`, each as `assertedAs` names the assert: `expect(O.isNone(x)).toBe(true)`,
 * `expect(O.isSome(x)).toBe(false)`, `assertTrue(O.isNone(x))` and `assertFalse(O.isSome(x))`.
 */
const noneShapes: ReadonlyArray<string> = [
  "expect.toBe(true) isNone",
  "expect.toBe(false) isSome",
  "assertTrue isNone",
  "assertFalse isSome"
]

/** The assert of the utils that says what `expect(G).toBe(b)` says of a guard, by `assertedAs`. */
const guardHelpers: Readonly<Record<string, string>> = {
  "expect.toBe(true)": "assertTrue",
  "expect.toBe(false)": "assertFalse"
}

/** The names of the members of `expect` that count the asserts a test makes, which the utils' asserts do not add to. */
const assertionCounts: ReadonlyArray<string> = ["assertions", "hasAssertions"]

/** Whether a call is called plainly: no `?.` and no type arguments. */
const plainCall = (call: Node): boolean => call["optional"] !== true && !isNode(call["typeArguments"])

/** The one argument of a plain call, as written, when it has exactly one and it is no spread. */
const onlyArgument = (call: Node): O.Option<Node> => {
  const args = nodes(call["arguments"])
  return plainCall(call) && A.length(args) === 1
    ? O.filter(A.head(args), (arg) => arg.type !== "SpreadElement")
    : O.none()
}

/** Whether a place asserts its guard with nothing else: `.toBe(b)` given only `b`, the assert given only the guard. */
const assertsPlainly = (narrowing: HandNarrowing): boolean =>
  O.isSome(onlyArgument(narrowing.call)) && O.isSome(onlyArgument(narrowing.assertCall))

/**
 * The assert a place calls, named with what it asserts: `assertTrue` or `assertFalse` as written, and `expect` with
 * the literal `.toBe(…)` is given, `expect.toBe(true)` or `expect.toBe(false)`.
 */
const assertedAs = (narrowing: HandNarrowing): string =>
  O.match(narrowing.expected, {
    onNone: () => nameOf(narrowing.assert),
    onSome: (literal) => `expect.toBe(${String(literal["value"])})`
  })

/** The member a guard calls, when it is `Owner.name` read plainly: not computed, not `?.`. */
const guardMember = (guard: Node): O.Option<Node> =>
  O.filter(
    child(guard, "callee"),
    (callee) => callee.type === "MemberExpression" && callee["computed"] !== true && callee["optional"] !== true
  )

/** The parts of `O.isNone(x)` or `O.isSome(x)`: its owner, `O` or `Option`, the guard's name, and `x` as written. */
const optionGuardOf = (guard: Node): O.Option<{ readonly owner: Node; readonly name: string; readonly value: Node }> =>
  O.flatMap(guardMember(guard), (member) =>
    pipe(
      child(member, "object"),
      O.filter((owner) => owner.type === syntaxNodeTypes.Identifier && A.contains(["O", "Option"], nameOf(owner))),
      O.flatMap((owner) =>
        O.flatMap(child(member, "property"), (property) =>
          O.map(onlyArgument(guard), (value) => ({ owner, name: nameOf(property), value }))
        )
      )
    )
  )

/** `assertNone(x)` for a place that asserts an `Option` is `None`. */
const noneWritingOf = (narrowing: HandNarrowing): O.Option<Writing> =>
  pipe(
    optionGuardOf(narrowing.guard),
    O.filter((guard) => A.contains(noneShapes, `${assertedAs(narrowing)} ${guard.name}`)),
    O.map((guard): Writing => ({ helper: "assertNone", kept: guard.value, owner: O.some(guard.owner) }))
  )

/**
 * `assertTrue(G)` for `expect(G).toBe(true)` and `assertFalse(G)` for `expect(G).toBe(false)`, when the assert of `G`
 * is no place the law refuses.
 */
const guardWritingOf = (narrowing: HandNarrowing): O.Option<Writing> =>
  pipe(
    R.get(guardHelpers, assertedAs(narrowing)),
    O.filter(() => !narrowing.byHand),
    O.map((helper): Writing => ({ helper, kept: narrowing.guard, owner: O.none() }))
  )

/** What a place is written as, when it is one of the shapes the fix writes. */
const writingOf = (narrowing: HandNarrowing): O.Option<Writing> =>
  O.orElse(noneWritingOf(narrowing), () => guardWritingOf(narrowing))

/** The imports a name the fix drops may be: `O` and `Option` Effect's module, `expect` Vitest's, an assert the utils'. */
const wantedFor = (name: string): ReadonlyArray<WantedImport> => {
  if (name === "O" || name === "Option") return [{ name, source: "effect/Option", kind: "ImportNamespaceSpecifier" }]
  const sources = name === "expect" ? expectSources : [utils]
  return A.map(sources, (source): WantedImport => ({ name, source, kind: "ImportSpecifier" }))
}

/** The import a name the place drops must be, declared once; none when it may be anything else. */
const importFor =
  (facts: Facts) =>
  (node: Node): O.Option<ImportUse> =>
    O.firstSomeOf(A.map(wantedFor(nameOf(node)), importOf(facts)))

/** The imports a place's dropped text reads, when each is the one it must be: its assert, and its `O`. */
const readsDropped =
  (facts: Facts) =>
  (at: { readonly narrowing: HandNarrowing; readonly writing: Writing }): O.Option<ReadonlyArray<ImportUse>> =>
    O.all(A.map(A.appendAll([at.narrowing.assert], O.toArray(at.writing.owner)), importFor(facts)))

/** How many times the file declares a name, in any scope. */
const declarations =
  (facts: Facts) =>
  (name: string): number =>
    A.length(A.filter(facts.declared, (declared) => nameOf(declared) === name))

/** Whether the file imports a value from `@effect/vitest` or its utils, so the utils resolve where it stands. */
const resolvesUtils = (facts: Facts): boolean =>
  A.some([vitest, utils], (source) => A.isReadonlyArrayNonEmpty(valueImportsFrom(facts.program)(source)))

/** The specifiers that import `helper` as a value from the utils, under any name. */
const helperSpecifiers =
  (facts: Facts) =>
  (helper: string): ReadonlyArray<Node> =>
    A.flatMap(valueImportsFrom(facts.program)(utils), (declaration) =>
      A.filter(
        nodes(declaration["specifiers"]),
        (specifier) =>
          specifier.type === "ImportSpecifier" &&
          specifier["importKind"] !== "type" &&
          specifierName(child(specifier, "imported")) === helper
      )
    )

/** A helper the file imports already, when the name it is imported as is declared nowhere else. */
const importedHelper =
  (facts: Facts) =>
  (at: { readonly helper: string; readonly specifier: Node }): O.Option<Helper> =>
    pipe(
      child(at.specifier, "local"),
      O.filter((local) => declarations(facts)(nameOf(local)) === 1),
      O.map((local) => ({ helper: at.helper, local: nameOf(local), added: false }))
    )

/** The name a place writes `helper` as: the import's, or `helper` itself, added, when no name of it is declared. */
const helperOf =
  (facts: Facts) =>
  (helper: string): O.Option<Helper> =>
    O.match(A.head(helperSpecifiers(facts)(helper)), {
      onNone: () =>
        declarations(facts)(helper) === 0 && resolvesUtils(facts)
          ? O.some({ helper, local: helper, added: true })
          : O.none(),
      onSome: (specifier) => importedHelper(facts)({ helper, specifier })
    })

/** The place a narrowing is, when the fix may rewrite it: a plain assert, a shape it writes, no comment lost. */
const placeOf =
  (facts: Facts) =>
  (narrowing: HandNarrowing): O.Option<Place> =>
    pipe(
      O.liftPredicate(narrowing, assertsPlainly),
      O.flatMap(writingOf),
      O.filter((writing) => quiet(facts.comments)({ span: narrowing.call, kept: writing.kept })),
      O.flatMap((writing) =>
        O.flatMap(readsDropped(facts)({ narrowing, writing }), (reads) =>
          O.map(helperOf(facts)(writing.helper), (helper): Place => ({ narrowing, writing, helper, reads }))
        )
      )
    )

/** The places the law refuses that stand alone as a statement, so nothing reads the value of the call. */
const statementNarrowings = (program: Node): ReadonlyArray<HandNarrowing> =>
  A.map(
    nodesIn({
      program,
      pick: (node) =>
        node.type === "ExpressionStatement" ? O.flatMap(child(node, "expression"), handNarrowingOf) : O.none()
    }),
    ({ form }) => form
  )

/** Whether a place drops the text at an offset: inside the call it replaces, outside the text it copies. */
const drops =
  (offset: number) =>
  (place: Place): boolean =>
    within(place.narrowing.call)(offset) && !within(place.writing.kept)(offset)

/** The imports the text the places drop reads, each once. */
const usedBy = (places: ReadonlyArray<Place>): ReadonlyArray<ImportUse> =>
  A.dedupeWith(
    A.flatMap(places, (place) => place.reads),
    (left, right) => left.name === right.name
  )

/** Whether a name an import declares is read outside the import and outside every text the places drop. */
const keptRead =
  (facts: Facts) =>
  (places: ReadonlyArray<Place>) =>
  (used: ImportUse): boolean =>
    A.some(
      readsOf(facts.program)(used.name),
      (read) => !within(used.declaration)(read.start) && !A.some(places, drops(read.start))
    )

/** Whether a name an import declares stays read once the places are written: a place writes it, or a read is kept. */
const stillRead =
  (facts: Facts) =>
  (places: ReadonlyArray<Place>) =>
  (used: ImportUse): boolean =>
    A.some(places, (place) => place.helper.local === used.name) || keptRead(facts)(places)(used)

/** The import edits the places need: the asserts they add, the names they leave unread; none when one cannot be made. */
const importEdits =
  (facts: Facts) =>
  (places: ReadonlyArray<Place>): O.Option<ReadonlyArray<SpanEdit>> => {
    const used = usedBy(places)
    const change: ImportChange = {
      removed: A.filter(used, (one) => !stillRead(facts)(places)(one)),
      added: A.sort(
        A.dedupe(
          A.map(
            A.filter(places, (place) => place.helper.added),
            (place) => place.helper.helper
          )
        ),
        Order.String
      ),
      module: utils,
      after: vitest
    }
    return importChangeEdits(facts)(change)
  }

/** The edit of one place: its call written as its assert of the text it keeps. */
const placeEdit =
  (source: string) =>
  (place: Place): SpanEdit =>
    SpanEdit.make({
      start: place.narrowing.call.start,
      end: place.narrowing.call.end,
      text: `${place.helper.local}(${Str.slice(place.writing.kept.start, place.writing.kept.end)(source)})`
    })

/** What a place's rewrite says it writes. */
const whatOf = (place: Place): string =>
  place.writing.helper === "assertNone"
    ? "assertNone for an Option asserted None by hand"
    : `${place.writing.helper} for a guard given to expect(…).toBe(${String(place.writing.helper === "assertTrue")})`

/** One place's rewrite on its own: it changes no import. */
const alone =
  (source: string) =>
  (place: Place): RewriteDraft =>
    RewriteDraft.make({ at: place.narrowing.call.start, what: whatOf(place), edits: [placeEdit(source)(place)] })

/** Every place of the file and the import edits they need, written together or not at all. */
const together =
  (source: string) =>
  (at: { readonly places: A.NonEmptyReadonlyArray<Place>; readonly edits: ReadonlyArray<SpanEdit> }): RewriteDraft =>
    RewriteDraft.make({
      at: A.headNonEmpty(at.places).narrowing.call.start,
      what: `the asserts that name them for the hand narrowings of the file (${A.length(at.places)}), and the imports they change`,
      edits: A.appendAll(A.map(at.places, placeEdit(source)), at.edits)
    })

/**
 * The rewrites of the places: each on its own when no import changes and every import a place drops a read of is read
 * where no place writes, else all in one with the import edits. An import kept only because a place writes its name
 * holds at every pass end only when that place lands in the same pass as the one that drops its last other read.
 */
const draftsOf =
  (facts: Facts) =>
  (places: A.NonEmptyReadonlyArray<Place>): ReadonlyArray<RewriteDraft> =>
    O.match(importEdits(facts)(places), {
      onNone: () => A.empty(),
      onSome: (edits) =>
        A.isReadonlyArrayEmpty(edits) && A.every(usedBy(places), keptRead(facts)(places))
          ? A.map(places, alone(facts.source))
          : A.of(together(facts.source)({ places, edits }))
    })

/** Whether a member expression is `expect.assertions` or `expect.hasAssertions`. */
const countsAssertions = (node: Node): boolean =>
  node.type === "MemberExpression" &&
  O.exists(child(node, "object"), (owner) => owner.type === syntaxNodeTypes.Identifier && nameOf(owner) === "expect") &&
  O.exists(child(node, "property"), (property) => A.contains(assertionCounts, nameOf(property)))

/** Whether the file imports the utils whole or as a default, beside which a named import would be a second one. */
const utilsWhole = (program: Node): boolean =>
  A.some(valueImportsFrom(program)(utils), (declaration) =>
    A.some(nodes(declaration["specifiers"]), (specifier) => specifier.type !== "ImportSpecifier")
  )

/** Whether the fix leaves the file whole: it counts its asserts, or imports the utils whole. */
const leftWhole = (program: Node): boolean =>
  utilsWhole(program) ||
  A.isReadonlyArrayNonEmpty(nodesIn({ program, pick: (node) => O.liftPredicate(node, countsAssertions) }))

/**
 * The rewrites that write each hand narrowing the law refuses with the assert that names it, where the fix can keep
 * what the test does: `expect(O.isNone(x)).toBe(true)`, `expect(O.isSome(x)).toBe(false)`, `assertTrue(O.isNone(x))`
 * and `assertFalse(O.isSome(x))` become `assertNone(x)`, and `expect(G).toBe(true)` becomes `assertTrue(G)` and
 * `expect(G).toBe(false)` `assertFalse(G)` for a guard `G` that the assert does not narrow by hand, `x` and `G` copied
 * as written.
 *
 * **When to use**
 *
 * As the `fix` of `testAssertsSpec`, given the tree, text and comments its `offsets` reads.
 *
 * **Details**
 *
 * A place is rewritten only where it is a statement of its own; the assert is called plainly, with no `?.`, no type
 * argument and one argument, and `.toBe(…)` given the one literal `true`, or `false` for a guard; `expect` is imported
 * once from `@effect/vitest` or `vitest`, `assertTrue` and `assertFalse` from `@effect/vitest/utils`, and `O` or
 * `Option` is `effect/Option` imported whole and declared nowhere else; and no comment stands in the call outside the
 * text it copies. The assert it writes is the utils' import of it, under the name it is imported as, or a new import
 * of it where the file declares that name nowhere and imports `@effect/vitest`. Every other place is left, and the law
 * still refuses it: every `Some`, `Result` and `Exit` shape (`expect(O.isNone(x)).toBe(false)` among them), an assert
 * given a message, a call under `await` or whose value is read. `.not`, `.resolves`, `.rejects` and `expect.soft` the
 * law does not refuse.
 *
 * A guard `G` is what the law reads as one: a call `M.is…(v)` of a member whose name starts with `is` on `M` written
 * `S`, `Schema`, `P`, `Predicate`, `O`, `Option`, `Result` or `Exit`, or a call of such a call (`S.is(X)(v)`). Of those
 * of `O`, `Option`, `Result` and `Exit`, `isSome`, `isNone`, `isSuccess` and `isFailure` are hand narrowings, which the
 * fix leaves; the others (`O.isOption(v)`, `Result.isResult(v)`, `Exit.isInterrupted(v)`) are written like any guard.
 *
 * An import the places add, and one they leave unread, changes in one rewrite with every place of the file: a name is
 * added to the utils' declaration in ASCII order, or a declaration of the utils is written after the one of
 * `@effect/vitest`, which the hook's one oxfmt pass sorts; a name no one reads after is removed, with its declaration
 * when it was its one name. When no import changes and every import a place drops a read of is read elsewhere, each
 * place is a rewrite of its own; an import kept only because another place writes its name puts every place in one
 * rewrite, so no pass that defers one of them for another law ends with that import unread.
 *
 * **Gotchas**
 *
 * `assertNone(x)` narrows `x` to `None` and `assertTrue(G)` narrows what `G` guards, where `expect` narrowed nothing
 * (`assertFalse(G)` narrows nothing): a later line that reads them as something else is the type-check's to judge.
 *
 * A declaration with a comment on its lines is never written anew: a file whose import must change there is left whole.
 *
 * The utils assert through `node:assert`, which Vitest does not count: a file that reads `expect.assertions` or
 * `expect.hasAssertions` is left whole, and so is one that imports the utils whole (`import * as U`), beside which a
 * named import would be a second declaration of the module.
 *
 * **Example** (Writing a schema's guard with assertTrue, and the expect it leaves unread removed)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { appliedTo } from "../../Fix/Fix.rules.ts"
 * import { testAssertsRewrites } from "./testAssertsFix.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const file = "packages/x/test/a.test.ts"
 * const source = A.join(
 *   [
 *     'import { expect } from "@effect/vitest"',
 *     'import { assertTrue } from "@effect/vitest/utils"',
 *     "expect(S.is(Row)(row)).toBe(true)",
 *     ""
 *   ],
 *   "\n"
 * )
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const drafts = testAssertsRewrites({ program, read: { file, source, comments: parsed.comments } })
 * appliedTo(source, A.flatMap(drafts, (draft) => draft.edits))
 * // => 'import { assertTrue } from "@effect/vitest/utils"\nassertTrue(S.is(Row)(row))\n'
 * ```
 *
 * @category getters
 */
export const testAssertsRewrites = (file: {
  readonly program: Node
  readonly read: ListedSource
}): ReadonlyArray<RewriteDraft> => {
  const narrowings = statementNarrowings(file.program)
  if (A.isReadonlyArrayEmpty(narrowings) || leftWhole(file.program)) return A.empty()
  const facts: Facts = {
    source: file.read.source,
    comments: commentSpans(file.read.comments),
    program: file.program,
    declared: declaredIn(file.program)
  }
  const places = A.getSomes(A.map(narrowings, placeOf(facts)))
  return A.isReadonlyArrayNonEmpty(places) ? draftsOf(facts)(places) : A.empty()
}
