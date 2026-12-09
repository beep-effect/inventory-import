/**
 * The safe fix of `test-bodies`: each shape it rewrites, to its exact text, at its fixed point and with the law silent
 * after; each shape it leaves, unchanged and still refused; a comment inside the body kept; and the fix run through
 * `SafeFixes` with the laws the registry lists.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { RepoError } from "../src/Cli.errors.ts"
import type { FixOutcome, RewriteDraft } from "../src/commands/Fix/Fix.schema.ts"
import { FixEnd, FixSubject } from "../src/commands/Fix/Fix.schema.ts"
import { safeFixSpecs } from "../src/commands/Fix/SafeFixes.data.ts"
import { fixedOnce, fixedPoint } from "../src/commands/Fix/SafeFixes.rules.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { optionIdentitySpec, testBodiesSpec } from "../src/commands/Laws/LoopLaws.check.ts"
import { testBodyRewrites } from "../src/commands/Laws/internal/loopLawsCode.ts"
import { parsedAs } from "../src/commands/Laws/internal/tryCode.ts"
import { expectFixedPointAt, fixedFile, fixedTestFile, withFixes } from "./support/fixes.ts"
import { inTree } from "./support/tree.ts"

/** The import every rewritten file has: `Effect` is the module and nothing else. */
const header = 'import * as Effect from "effect/Effect"\n'

/** `source` read as the test file `fixedTestFile` and fixed to its fixed point by the test-bodies fix alone. */
const fixedText = (source: string): string =>
  fixedPoint(FixSubject.make({ file: fixedTestFile, source, hashedKit: [] }), [testBodiesSpec]).text

/** The offsets of `source`, read as `file`, that the test-bodies law refuses; none for a text that does not parse. */
const refusedIn = (at: { readonly file: string; readonly source: string }): ReadonlyArray<number> => {
  const parsed = parsedAs(at)
  return O.match(parsed.program, {
    onNone: () => A.empty(),
    onSome: (program) =>
      testBodiesSpec.offsets(program, { file: at.file, source: at.source, comments: parsed.comments })
  })
}

/** The offsets of `source`, read as `fixedTestFile`, that the test-bodies law refuses. */
const refused = (source: string): ReadonlyArray<number> => refusedIn({ file: fixedTestFile, source })

describe("the test-bodies fix", () => {
  it.each([
    [
      "an arrow giving back Effect.gen",
      'it.effect("a", () => Effect.gen(function* () {}))',
      'it.effect("a", Effect.fnUntraced(function* () {}))'
    ],
    [
      "an arrow giving back Effect.scoped(Effect.gen(…))",
      'it.effect("b", () => Effect.scoped(Effect.gen(function* () {})))',
      'it.effect("b", Effect.fnUntraced(function* () {}, Effect.scoped))'
    ],
    [
      "the scoped shape over several lines, as the ledger's places are written",
      'it.effect("c", () =>\n  Effect.scoped(\n    Effect.gen(function* () {\n      yield* Effect.void\n    })\n  ))',
      'it.effect("c", Effect.fnUntraced(function* () {\n      yield* Effect.void\n    }, Effect.scoped))'
    ],
    [
      "an arrow with one plain parameter, which the generator takes",
      'it.effect.each([1])("d", (n) => Effect.gen(function* () { yield* Effect.log(n) }))',
      'it.effect.each([1])("d", Effect.fnUntraced(function* (n) { yield* Effect.log(n) }))'
    ],
    [
      "one plain parameter without parentheses, given to a named generator",
      'it.effect.each([1])("e", n => Effect.gen(function* body() { yield* Effect.log(n) }))',
      'it.effect.each([1])("e", Effect.fnUntraced(function* body(n) { yield* Effect.log(n) }))'
    ],
    [
      "a test from `test` and one from `it.live`",
      'test("f", () => Effect.gen(function* () {}))\nit.live("g", () => Effect.gen(function* () {}))',
      'test("f", Effect.fnUntraced(function* () {}))\nit.live("g", Effect.fnUntraced(function* () {}))'
    ],
    [
      "a test inside a describe",
      'describe("h", () => {\n  it.effect("i", () => Effect.gen(function* () {}))\n})',
      'describe("h", () => {\n  it.effect("i", Effect.fnUntraced(function* () {}))\n})'
    ],
    [
      "a generator whose nested function, not an arrow, reads its own this",
      'it.effect("j", () => Effect.gen(function* () {\n  const own = function () { return this }\n  yield* Effect.succeed(own)\n}))',
      'it.effect("j", Effect.fnUntraced(function* () {\n  const own = function () { return this }\n  yield* Effect.succeed(own)\n}))'
    ],
    [
      "a body with a comment inside the generator, which is kept",
      'it.effect("k", () =>\n  Effect.gen(function* () {\n    // the comment stays\n    yield* Effect.void /* and this one */\n  }))',
      'it.effect("k", Effect.fnUntraced(function* () {\n    // the comment stays\n    yield* Effect.void /* and this one */\n  }))'
    ]
  ])("rewrites %s, to its fixed point, and the law refuses nothing after", (_, before, after) => {
    const source = `${header}${before}\n`
    expect(A.length(refused(source))).toBeGreaterThan(0)
    const fixed = fixedText(source)
    expect(fixed).toBe(`${header}${after}\n`)
    expect(refused(fixed)).toEqual([])
    expectFixedPointAt(testBodiesSpec, { file: fixedTestFile, source })
  })

  it.each([
    ["a first argument besides the generator", 'it.effect("a", () => Effect.gen({ self: 1 }, function* () {}))'],
    ["a generator that reads this", 'it.effect("b", () => Effect.gen(function* () { yield* Effect.succeed(this) }))'],
    [
      "a generator that reads this inside an arrow of its own",
      'it.effect("c", () => Effect.gen(function* () { const read = () => this; yield* Effect.succeed(read) }))'
    ],
    [
      "a generator that reads arguments",
      'it.effect("d", () => Effect.gen(function* () { yield* Effect.succeed(arguments.length) }))'
    ],
    ["a destructured parameter", 'it.effect("e", ({ a }) => Effect.gen(function* () { yield* Effect.log(a) }))'],
    ["a defaulted parameter", 'it.effect("f", (a = 1) => Effect.gen(function* () { yield* Effect.log(a) }))'],
    ["a rest parameter", 'it.effect("g", (...a) => Effect.gen(function* () { yield* Effect.log(a) }))'],
    ["two parameters", 'it.effect("h", (a, b) => Effect.gen(function* () { yield* Effect.log(a, b) }))'],
    ["a typed parameter", 'it.effect("i", (a: number) => Effect.gen(function* () { yield* Effect.log(a) }))'],
    [
      "a generator with a parameter of its own, under an arrow with one",
      'it.effect("j", (a) => Effect.gen(function* (b) { yield* Effect.log(a, b) }))'
    ],
    [
      "a generator with a parameter of its own, under an arrow with none",
      'it.effect("k", () => Effect.gen(function* (b = 1) { yield* Effect.log(b) }))'
    ],
    ["an async arrow", 'it.effect("l", async () => Effect.gen(function* () {}))'],
    ["an async generator", 'it.effect("m", () => Effect.gen(async function* () {}))'],
    ["an arrow with a return type", 'it.effect("n", (): Effect.Effect<void> => Effect.gen(function* () {}))'],
    ["an arrow with a type parameter", 'it.effect("o", <A,>() => Effect.gen(function* () {}))'],
    ["a type argument on Effect.gen", 'it.effect("p", () => Effect.gen<never, void>(function* () {}))'],
    ["a generator given by name", 'const body = function* () {}\nit.effect("q", () => Effect.gen(body))'],
    ["a scoped body scoped twice", 'it.effect("r", () => Effect.scoped(Effect.scoped(Effect.gen(function* () {}))))'],
    ["a comment between the arrow and Effect.gen", 'it.effect("s", () => /* why */ Effect.gen(function* () {}))'],
    [
      "a comment between Effect.scoped and Effect.gen",
      'it.effect("t", () => Effect.scoped(/* why */ Effect.gen(function* () {})))'
    ],
    ["a comment after the generator", 'it.effect("u", () => Effect.gen(function* () {} /* why */))'],
    [
      "a comment beside the parameter",
      'it.effect("v", (/* why */ a) => Effect.gen(function* () { yield* Effect.log(a) }))'
    ]
  ])("leaves %s, still refused", (_, line) => {
    const source = `${header}${line}\n`
    expect(fixedText(source)).toBe(source)
    expect(A.length(refused(source))).toBe(1)
  })

  it.each([
    ["no import of Effect", 'it.effect("a", () => Effect.gen(function* () {}))\n'],
    ["Effect from the barrel", 'import { Effect } from "effect"\nit.effect("b", () => Effect.gen(function* () {}))\n'],
    [
      "a type import of Effect",
      'import type * as Effect from "effect/Effect"\nit.effect("c", () => Effect.gen(function* () {}))\n'
    ],
    [
      "a second binding named Effect",
      `${header}const pass = (Effect: unknown) => Effect\nit.effect("d", () => Effect.gen(function* () {}))\n`
    ]
  ])("leaves a file with %s, still refused", (_, source) => {
    expect(fixedText(source)).toBe(source)
    expect(A.length(refused(source))).toBe(1)
  })

  it("rewrites every place of a file in one pass, and nothing in a file that is not a test", () => {
    const source = `${header}it.effect("a", () => Effect.gen(function* () {}))\nit.effect("b", () => Effect.scoped(Effect.gen(function* () {})))\n`
    const outcome = fixedPoint(FixSubject.make({ file: fixedTestFile, source, hashedKit: [] }), [testBodiesSpec])
    expect(A.map(outcome.applied, (written) => [written.rewrite.law, written.pass, written.line])).toEqual([
      ["test-bodies:check", 1, 2],
      ["test-bodies:check", 1, 3]
    ])
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    const elsewhere = fixedPoint(FixSubject.make({ file: fixedFile, source, hashedKit: [] }), [testBodiesSpec])
    expect(elsewhere.text).toBe(source)
    expect(refusedIn({ file: fixedFile, source })).toEqual([])
  })

  it("gives each rewrite at the offset the law refuses, so the two agree place by place", () => {
    const source = `${header}it.effect("a", () => Effect.gen(function* () {}))\nit.effect("b", () => Effect.gen({ self: 1 }, function* () {}))\n`
    const parsed = parsedAs({ file: fixedTestFile, source })
    const drafts = O.match(parsed.program, {
      onNone: () => A.empty<RewriteDraft>(),
      onSome: (program) => testBodyRewrites({ program, source })
    })
    const places = refused(source)
    expect(A.map(drafts, (draft) => draft.at)).toEqual(A.take(places, 1))
    expect(A.length(places)).toBe(2)
  })
})

describe("the test-bodies fix beside option-identity's", () => {
  /** A test file both laws read: a test, where the defaults law does not read. */
  const both = "packages/tooling/x/test/a.test.ts"

  /** An identity `O.match` inside an arrow test body: each law's edit lies inside the other's span or holds it. */
  const source = `${header}import * as O from "effect/Option"\nit.effect("a", () => Effect.gen(function* () {\n  yield* Effect.succeed(O.match(found, { onNone: () => 0, onSome: (n) => n }))\n}))\n`

  /** What both fixes make of it. */
  const after = `${header}import * as O from "effect/Option"\nit.effect("a", Effect.fnUntraced(function* () {\n  yield* Effect.succeed(O.getOrElse(found, () => 0))\n}))\n`

  it("settles in three passes with the registry's order: the inner O.match first, the arrow next", () => {
    const outcome = fixedPoint(FixSubject.make({ file: both, source, hashedKit: [] }), safeFixSpecs)
    expect(outcome.text).toBe(after)
    expect(A.map(outcome.applied, (written) => [written.rewrite.law, written.pass, written.line])).toEqual([
      ["option-identity:check", 1, 4],
      ["test-bodies:check", 2, 3]
    ])
    expect(outcome.passes).toBe(3)
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    const again = fixedOnce(FixSubject.make({ file: both, source: outcome.text, hashedKit: [] }), safeFixSpecs)
    expect(again.applied).toEqual([])
  })

  it("writes the same text in the other order, the arrow first", () => {
    const outcome = fixedPoint(FixSubject.make({ file: both, source, hashedKit: [] }), [
      testBodiesSpec,
      optionIdentitySpec
    ])
    expect(outcome.text).toBe(after)
    expect(A.map(outcome.applied, (written) => [written.rewrite.law, written.pass])).toEqual([
      ["test-bodies:check", 1],
      ["option-identity:check", 2]
    ])
    expect(outcome.passes).toBe(3)
  })
})

describe("SafeFixes with the registry's laws", () => {
  /** `input.source` fixed as `input.file` by the laws its layer is given. */
  const fixedAt = Effect.fnUntraced(function* (input: {
    readonly file: string
    readonly source: string
  }): Effect.fn.Return<FixOutcome, never, SafeFixes> {
    const fixes = yield* SafeFixes
    return yield* fixes.fixFile(input)
  })

  it("lists the test-bodies law", () => {
    expect(A.map(safeFixSpecs, (spec) => spec.check)).toContain("test-bodies:check")
  })

  it.effect(
    "fixes a test file's arrow bodies, and leaves a source file as it was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source = `${header}it.effect("a", () => Effect.scoped(Effect.gen(function* () {})))\n`
      const tested = yield* inTree({}, fixedAt({ file: fixedTestFile, source }).pipe(withFixes(SafeFixes.layer)))
      expect(tested.text).toBe(`${header}it.effect("a", Effect.fnUntraced(function* () {}, Effect.scoped))\n`)
      expect(tested.end).toEqual(FixEnd.cases.Settled.make({}))
      const code = yield* inTree({}, fixedAt({ file: fixedFile, source }).pipe(withFixes(SafeFixes.layer)))
      expect(code.text).toBe(source)
      expect(code.applied).toEqual([])
    })
  )
})
