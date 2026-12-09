/**
 * The safe fix of `test-asserts`: that each assert it writes passes and fails on the values the one it replaces does;
 * each shape it rewrites, to its exact text, at its fixed point and with the law silent after; each shape it leaves,
 * unchanged and still refused; the import of the assert it adds and of a name it leaves unread; a file with a place of
 * each fix the registry lists; and the fix run through `SafeFixes` with the registry's laws.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import type { FixOutcome, RewriteDraft } from "../src/commands/Fix/Fix.schema.ts"
import { FixEnd, FixSubject } from "../src/commands/Fix/Fix.schema.ts"
import { safeFixSpecs } from "../src/commands/Fix/SafeFixes.data.ts"
import { fixedOnce, fixedPoint } from "../src/commands/Fix/SafeFixes.rules.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { testAssertsSpec } from "../src/commands/Laws/LoopLaws.check.ts"
import { readsOf, within } from "../src/commands/Laws/internal/fixReads.ts"
import { testAssertsRewrites } from "../src/commands/Laws/internal/testAssertsFix.ts"
import { child, nameOf, nodes, parsedAs } from "../src/commands/Laws/internal/tryCode.ts"
import { expectFixedPointAt, fixedFile, fixedTestFile, withFixes } from "./support/fixes.ts"
import { inTree } from "./support/tree.ts"

/** Imports that every row reads elsewhere too, so a row's rewrite changes no import. */
const header = A.join(
  [
    'import { expect, it } from "@effect/vitest"',
    'import { assertFalse, assertNone, assertTrue } from "@effect/vitest/utils"',
    'import * as O from "effect/Option"',
    "it.skip",
    "expect(O.none()).toBe(O.none())",
    "assertTrue(true)",
    "assertFalse(false)",
    ""
  ],
  "\n"
)

/** `source` read as the test file `fixedTestFile` and fixed to its fixed point by the test-asserts fix alone. */
const fixedText = (source: string): string =>
  fixedPoint(FixSubject.make({ file: fixedTestFile, source, hashedKit: [] }), [testAssertsSpec]).text

/** The offsets of `source`, read as `file`, that the test-asserts law refuses; none for a text that does not parse. */
const refusedIn = (at: { readonly file: string; readonly source: string }): ReadonlyArray<number> => {
  const parsed = parsedAs(at)
  return O.match(parsed.program, {
    onNone: () => A.empty(),
    onSome: (program) =>
      testAssertsSpec.offsets(program, { file: at.file, source: at.source, comments: parsed.comments })
  })
}

/** The offsets of `source`, read as `fixedTestFile`, that the test-asserts law refuses. */
const refused = (source: string): ReadonlyArray<number> => refusedIn({ file: fixedTestFile, source })

/** Asserts the fix writes `before` as `after`, that the law refuses it before and not after, and its fixed point. */
const expectRewritten = (at: { readonly before: string; readonly after: string }): void => {
  expect(A.length(refused(at.before))).toBeGreaterThan(0)
  const fixed = fixedText(at.before)
  expect(fixed).toBe(at.after)
  expect(refused(fixed)).toEqual([])
  expectFixedPointAt(testAssertsSpec, { file: fixedTestFile, source: at.before })
}

/** Asserts the fix leaves `source` as it is, with the places the law refuses in it still refused. */
const expectLeft = (at: { readonly source: string; readonly refused: number }): void => {
  expect(fixedText(at.source)).toBe(at.source)
  expect(A.length(refused(at.source))).toBe(at.refused)
}

/** Whether running `check` throws: an assert that fails. */
const fails = (check: () => void): boolean => Result.isFailure(Result.try(check))

/** Whether an `Option` is `None`, read through a name the law does not read as a guard. */
const noneOf = (option: O.Option<unknown>): boolean => O.isNone(option)

/** The names `source` imports that nothing outside its imports reads. */
const unreadImports = (source: string): ReadonlyArray<string> =>
  O.match(parsedAs({ file: fixedTestFile, source }).program, {
    onNone: () => ["(the text does not parse)"],
    onSome: (program) => {
      const imports = A.filter(nodes(program["body"]), (statement) => statement.type === "ImportDeclaration")
      const names = A.flatMap(imports, (declaration) =>
        A.flatMap(nodes(declaration["specifiers"]), (specifier) =>
          child(specifier, "local").pipe(O.toArray, A.map(nameOf))
        )
      )
      return A.filter(
        names,
        (name) =>
          !A.some(readsOf(program)(name), (read) => !A.some(imports, (declaration) => within(declaration)(read.start)))
      )
    }
  })

/** Whether an `Option` is `Some`, read through a name the law does not read as a guard. */
const someOf = (option: O.Option<unknown>): boolean => O.isSome(option)

describe("the asserts the test-asserts fix writes", () => {
  it.each([[true], [false], [1], ["true"], [null], [undefined], [Number.NaN], [0]])(
    "assertTrue fails where expect(…).toBe(true) fails, for %s",
    (value: unknown) => {
      const replaced = fails(() => {
        expect(value).toBe(true)
      })
      expect(
        fails(() => {
          assertTrue(value)
        })
      ).toBe(replaced)
    }
  )

  it.each([[true], [false]])(
    "assertFalse fails where expect(…).toBe(false) fails, for the guard's %s",
    (value: boolean) => {
      const replaced = fails(() => {
        expect(value).toBe(false)
      })
      expect(
        fails(() => {
          assertFalse(value)
        })
      ).toBe(replaced)
    }
  )

  it.each([[O.none()], [O.some(1)], [O.some(undefined)], [O.some(O.none())]])(
    "assertNone fails where expect(O.isNone(…)).toBe(true) fails, for %s",
    (option: O.Option<unknown>) => {
      const replaced = fails(() => {
        expect(noneOf(option)).toBe(true)
      })
      expect(
        fails(() => {
          assertNone(option)
        })
      ).toBe(replaced)
    }
  )

  it.each([[O.none()], [O.some(1)], [O.some(undefined)], [O.some(O.none())]])(
    "assertNone fails where expect(O.isSome(…)).toBe(false) fails, for %s",
    (option: O.Option<unknown>) => {
      const replaced = fails(() => {
        expect(someOf(option)).toBe(false)
      })
      expect(
        fails(() => {
          assertNone(option)
        })
      ).toBe(replaced)
    }
  )
})

describe("the test-asserts fix", () => {
  it.each([
    ["expect(O.isNone(x)).toBe(true)", "expect(O.isNone(found)).toBe(true)", "assertNone(found)"],
    ["expect(O.isSome(x)).toBe(false)", "expect(O.isSome(found)).toBe(false)", "assertNone(found)"],
    [
      "a guard of Result that is no hand narrowing",
      "expect(Result.isResult(r)).toBe(true)",
      "assertTrue(Result.isResult(r))"
    ],
    [
      "a guard of Exit that is no hand narrowing, given false",
      "expect(Exit.isInterrupted(exit)).toBe(false)",
      "assertFalse(Exit.isInterrupted(exit))"
    ],
    ["a place a bare if runs", "if (ready) expect(S.is(Row)(row)).toBe(true)", "if (ready) assertTrue(S.is(Row)(row))"],
    ["assertTrue(O.isNone(x))", "assertTrue(O.isNone(found))", "assertNone(found)"],
    ["assertFalse(O.isSome(x))", "assertFalse(O.isSome(found))", "assertNone(found)"],
    [
      "a value over several lines, with a comment inside it",
      "expect(\n  O.isNone(\n    lookup(/* the key */ key)\n  )\n).toBe(true)",
      "assertNone(lookup(/* the key */ key))"
    ],
    ["a value in brackets, which it keeps", "expect(O.isNone((a, b))).toBe(true)", "assertNone((a, b))"],
    ["a schema's curried guard", "expect(S.is(Row)(row)).toBe(true)", "assertTrue(S.is(Row)(row))"],
    ["a guard of Schema", "expect(Schema.isSchema(row)).toBe(true)", "assertTrue(Schema.isSchema(row))"],
    ["a guard of Predicate", "expect(P.isString(cell)).toBe(true)", "assertTrue(P.isString(cell))"],
    ["a guard given to .toBe(false)", "expect(S.is(Row)(row)).toBe(false)", "assertFalse(S.is(Row)(row))"],
    [
      "a guard of Predicate given to .toBe(false)",
      "expect(P.isString(cell)).toBe(false)",
      "assertFalse(P.isString(cell))"
    ],
    [
      "a guard of Option that assertTrue does not narrow",
      "expect(O.isOption(found)).toBe(true)",
      "assertTrue(O.isOption(found))"
    ],
    ["a guard in brackets", "expect((S.is(Row)(row))).toBe(true)", "assertTrue(S.is(Row)(row))"],
    [
      "a place inside a test body",
      'it("a", () => {\n  expect(S.is(Row)(row)).toBe(true)\n})',
      'it("a", () => {\n  assertTrue(S.is(Row)(row))\n})'
    ]
  ])("rewrites %s, to its fixed point, and the law refuses nothing after", (_, before, after) => {
    expectRewritten({ before: `${header}${before}\n`, after: `${header}${after}\n` })
  })

  it("writes Option as the file names it", () => {
    expectRewritten({
      before: `${header}import * as Option from "effect/Option"\nexpect(Option.isNone(found)).toBe(Option.none())\nexpect(Option.isNone(found)).toBe(true)\n`,
      after: `${header}import * as Option from "effect/Option"\nexpect(Option.isNone(found)).toBe(Option.none())\nassertNone(found)\n`
    })
  })

  it.each([
    ["assertTrue(O.isSome(x)), which needs the value", "assertTrue(O.isSome(found))"],
    ["expect(O.isSome(x)).toBe(true)", "expect(O.isSome(found)).toBe(true)"],
    ["expect(O.isNone(x)).toBe(false)", "expect(O.isNone(found)).toBe(false)"],
    ["a Result shape", "assertTrue(Result.isSuccess(result))"],
    ["an Exit shape", "expect(Exit.isFailure(exit)).toBe(true)"],
    ["an assert given a message", 'assertTrue(O.isNone(found), "nothing is found")'],
    ["an expect given a message", 'expect(S.is(Row)(row), "a row").toBe(true)'],
    ["a call whose value is read", "const done = expect(S.is(Row)(row)).toBe(true)"],
    ["a call an arrow gives back", "const check = () => expect(S.is(Row)(row)).toBe(true)"],
    ["a comment outside the value", "expect(O.isNone(found) /* why */).toBe(true)"],
    ["a comment before the boolean", "expect(S.is(Row)(row)).toBe(/* why */ true)"],
    ["a type argument on expect", "expect<boolean>(S.is(Row)(row)).toBe(true)"],
    ["a statement in brackets", "(expect(S.is(Row)(row)).toBe(true))"],
    ["a spread value", "expect(O.isNone(...values)).toBe(true)"],
    ["an Option guard given two values", "expect(O.isNone(found, other)).toBe(true)"],
    ["a call under await", "await expect(S.is(Row)(row)).toBe(true)"]
  ])("leaves %s, still refused", (_, line) => {
    expectLeft({ source: `${header}${line}\n`, refused: 1 })
  })

  it.each([
    ["a negated expect", "expect(S.is(Row)(row)).not.toBe(false)"],
    ["an expect that resolves", "expect(S.is(Row)(row)).resolves.toBe(true)"],
    ["a soft expect", "expect.soft(S.is(Row)(row)).toBe(true)"]
  ])("leaves %s, which the law does not refuse", (_, line) => {
    expectLeft({ source: `${header}${line}\n`, refused: 0 })
  })

  it.each([
    [
      "an O that is not Effect's",
      'import { expect } from "@effect/vitest"\nimport { assertNone } from "@effect/vitest/utils"\nimport * as O from "./mine.ts"\nassertNone(O.none())\nexpect(O.isNone(found)).toBe(true)\n'
    ],
    [
      "an expect that is not Vitest's",
      'import { expect } from "./mine.ts"\nimport { assertTrue } from "@effect/vitest/utils"\nassertTrue(true)\nexpect(S.is(Row)(row)).toBe(true)\n'
    ],
    [
      "a second binding named assertNone",
      'import { expect } from "@effect/vitest"\nimport * as O from "effect/Option"\nconst assertNone = (found: unknown) => found\nexpect(O.isNone(found)).toBe(true)\n'
    ],
    [
      "an assert it would add where the utils do not resolve",
      'import { expect } from "vitest"\nexpect(S.is(Row)(row)).toBe(true)\n'
    ],
    [
      "a comment on the line of an import that must change",
      'import { expect } from "@effect/vitest" // the runner\nimport { assertTrue } from "@effect/vitest/utils"\nexpect(S.is(Row)(row)).toBe(true)\n'
    ],
    [
      "expect.assertions, which counts only expect's asserts",
      'import { expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nassertTrue(true)\nexpect.assertions(1)\nexpect(S.is(Row)(row)).toBe(true)\n'
    ],
    [
      "expect.hasAssertions, which counts only expect's asserts",
      'import { expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nassertTrue(true)\nexpect.hasAssertions()\nexpect(S.is(Row)(row)).toBe(true)\n'
    ],
    [
      "the utils imported whole, beside which a named import would be a second",
      'import { expect } from "@effect/vitest"\nimport * as U from "@effect/vitest/utils"\nU.assertTrue(true)\nexpect(1).toBe(1)\nexpect(S.is(Row)(row)).toBe(true)\n'
    ]
  ])("leaves a file with %s, still refused", (_, source) => {
    expectLeft({ source, refused: 1 })
  })

  it.each([
    [
      "the assert imported already, expect still read",
      'import { expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nexpect(1).toBe(1)\nexpect(S.is(Row)(row)).toBe(true)\n',
      'import { expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nexpect(1).toBe(1)\nassertTrue(S.is(Row)(row))\n'
    ],
    [
      "the assert imported under another name",
      'import { expect } from "@effect/vitest"\nimport { assertNone as none } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\nnone(O.none())\nexpect(1).toBe(1)\nexpect(O.isNone(found)).toBe(true)\n',
      'import { expect } from "@effect/vitest"\nimport { assertNone as none } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\nnone(O.none())\nexpect(1).toBe(1)\nnone(found)\n'
    ],
    [
      "the assert added in its ASCII place beside the utils' names",
      'import { expect } from "@effect/vitest"\nimport { assertDefined, assertSome } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\nassertDefined(1)\nassertSome(O.some(1), 1)\nexpect(1).toBe(1)\nexpect(O.isNone(found)).toBe(true)\n',
      'import { expect } from "@effect/vitest"\nimport { assertDefined, assertNone, assertSome } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\nassertDefined(1)\nassertSome(O.some(1), 1)\nexpect(1).toBe(1)\nassertNone(found)\n'
    ],
    [
      "the assert absent, a declaration of the utils written after Vitest's",
      'import { describe, expect, it } from "@effect/vitest"\nimport * as O from "effect/Option"\ndescribe.skip\nit.skip\nexpect(O.none()).toBe(O.none())\nexpect(O.isNone(found)).toBe(true)\n',
      'import { describe, expect, it } from "@effect/vitest"\nimport { assertNone } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\ndescribe.skip\nit.skip\nexpect(O.none()).toBe(O.none())\nassertNone(found)\n'
    ],
    [
      "assertTrue and assertFalse absent, both added in one declaration",
      'import { describe, expect } from "@effect/vitest"\ndescribe.skip\nexpect(1).toBe(1)\nexpect(S.is(Row)(row)).toBe(true)\nexpect(P.isString(cell)).toBe(false)\n',
      'import { describe, expect } from "@effect/vitest"\nimport { assertFalse, assertTrue } from "@effect/vitest/utils"\ndescribe.skip\nexpect(1).toBe(1)\nassertTrue(S.is(Row)(row))\nassertFalse(P.isString(cell))\n'
    ],
    [
      "expect no longer read, removed from its declaration",
      'import { describe, expect, it } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\ndescribe.skip\nit.skip\nassertTrue(true)\nexpect(S.is(Row)(row)).toBe(true)\n',
      'import { describe, it } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\ndescribe.skip\nit.skip\nassertTrue(true)\nassertTrue(S.is(Row)(row))\n'
    ],
    [
      "expect and O no longer read, their declarations written as the utils' one",
      'import { expect } from "@effect/vitest"\nimport * as O from "effect/Option"\nexpect(O.isNone(found)).toBe(true)\n',
      'import { assertNone } from "@effect/vitest/utils"\nassertNone(found)\n'
    ],
    [
      "assertTrue no longer read and assertNone added, in one declaration",
      'import { assertTrue } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\nO.none()\nassertTrue(O.isNone(found))\n',
      'import { assertNone } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\nO.none()\nassertNone(found)\n'
    ],
    [
      "assertTrue dropped by one place and written by another, so kept",
      'import { expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\nO.none()\nassertTrue(O.isNone(found))\nexpect(S.is(Row)(row)).toBe(true)\n',
      'import { assertNone, assertTrue } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\nO.none()\nassertNone(found)\nassertTrue(S.is(Row)(row))\n'
    ],
    [
      "a comment above the import, which stays",
      '// the runner\nimport { describe, expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\ndescribe.skip\nassertTrue(true)\nexpect(S.is(Row)(row)).toBe(true)\n',
      '// the runner\nimport { describe } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\ndescribe.skip\nassertTrue(true)\nassertTrue(S.is(Row)(row))\n'
    ],
    [
      "single quotes and semicolons, which the new declaration follows",
      "import { expect, it } from '@effect/vitest';\nit.skip;\nexpect(1).toBe(1);\nexpect(S.is(Row)(row)).toBe(true);\n",
      "import { expect, it } from '@effect/vitest';\nimport { assertTrue } from '@effect/vitest/utils';\nit.skip;\nexpect(1).toBe(1);\nassertTrue(S.is(Row)(row));\n"
    ],
    [
      "Expect from vitest, beside the utils",
      'import { expect } from "vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nassertTrue(true)\nexpect(S.is(Row)(row)).toBe(true)\n',
      'import { assertTrue } from "@effect/vitest/utils"\nassertTrue(true)\nassertTrue(S.is(Row)(row))\n'
    ],
    [
      "CRLF line breaks, which a new declaration and a removal keep",
      'import { expect } from "@effect/vitest"\r\nimport * as O from "effect/Option"\r\nO.none()\r\nexpect(O.isNone(found)).toBe(true)\r\n',
      'import { assertNone } from "@effect/vitest/utils"\r\nimport * as O from "effect/Option"\r\nO.none()\r\nassertNone(found)\r\n'
    ],
    [
      "a Vitest import over several lines, after which the new declaration is written",
      'import {\n  describe,\n  expect\n} from "@effect/vitest"\ndescribe.skip\nexpect(1).toBe(1)\nexpect(S.is(Row)(row)).toBe(true)\n',
      'import {\n  describe,\n  expect\n} from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\ndescribe.skip\nexpect(1).toBe(1)\nassertTrue(S.is(Row)(row))\n'
    ],
    [
      "a type written inline in the utils' declaration, copied as written",
      'import { expect } from "@effect/vitest"\nimport { type Options, assertTrue } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\nassertTrue(true)\nO.none()\nexpect(1).toBe(1)\nexpect(O.isNone(found)).toBe(true)\n',
      'import { expect } from "@effect/vitest"\nimport { type Options, assertNone, assertTrue } from "@effect/vitest/utils"\nimport * as O from "effect/Option"\nassertTrue(true)\nO.none()\nexpect(1).toBe(1)\nassertNone(found)\n'
    ],
    [
      "the utils imported only as types, beside which the values get a declaration of their own",
      'import { expect } from "@effect/vitest"\nimport type { Options } from "@effect/vitest/utils"\nexpect(1).toBe(1)\nexpect(S.is(Row)(row)).toBe(true)\n',
      'import { expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nimport type { Options } from "@effect/vitest/utils"\nexpect(1).toBe(1)\nassertTrue(S.is(Row)(row))\n'
    ],
    [
      "expect kept because a type reads it",
      'import { expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nassertTrue(true)\ntype Expect = typeof expect\nexpect(S.is(Row)(row)).toBe(true)\n',
      'import { expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nassertTrue(true)\ntype Expect = typeof expect\nassertTrue(S.is(Row)(row))\n'
    ],
    [
      "expect kept because expect.extend reads it",
      'import { expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nassertTrue(true)\nexpect.extend({})\nexpect(S.is(Row)(row)).toBe(true)\n',
      'import { expect } from "@effect/vitest"\nimport { assertTrue } from "@effect/vitest/utils"\nassertTrue(true)\nexpect.extend({})\nassertTrue(S.is(Row)(row))\n'
    ],
    [
      "CRLF line breaks and an import written after one that stays",
      'import { expect, it } from "@effect/vitest"\r\nit.skip\r\nexpect(1).toBe(1)\r\nexpect(S.is(Row)(row)).toBe(true)\r\n',
      'import { expect, it } from "@effect/vitest"\r\nimport { assertTrue } from "@effect/vitest/utils"\r\nit.skip\r\nexpect(1).toBe(1)\r\nassertTrue(S.is(Row)(row))\r\n'
    ]
  ])("changes the imports with %s", (_, before, after) => {
    expectRewritten({ before, after })
  })

  it("rewrites every place of a file in one rewrite with its import, and nothing in a file that is not a test", () => {
    const source =
      'import { expect, it } from "@effect/vitest"\nimport * as O from "effect/Option"\nit("a", () => {\n  expect(O.isNone(first)).toBe(true)\n  expect(S.is(Row)(row)).toBe(true)\n  expect(O.isNone(second)).toBe(true)\n})\n'
    const outcome = fixedPoint(FixSubject.make({ file: fixedTestFile, source, hashedKit: [] }), [testAssertsSpec])
    expect(outcome.text).toBe(
      'import { it } from "@effect/vitest"\nimport { assertNone, assertTrue } from "@effect/vitest/utils"\nit("a", () => {\n  assertNone(first)\n  assertTrue(S.is(Row)(row))\n  assertNone(second)\n})\n'
    )
    expect(A.map(outcome.applied, (written) => [written.rewrite.law, written.pass, written.line])).toEqual([
      ["test-asserts:check", 1, 4]
    ])
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    const elsewhere = fixedPoint(FixSubject.make({ file: fixedFile, source, hashedKit: [] }), [testAssertsSpec])
    expect(elsewhere.text).toBe(source)
    expect(refusedIn({ file: fixedFile, source })).toEqual([])
  })

  it("gives each rewrite at the offset the law refuses, so the two agree place by place", () => {
    const source = `${header}expect(O.isNone(found)).toBe(true)\nexpect(O.isSome(found)).toBe(true)\nexpect(S.is(Row)(row)).toBe(true)\n`
    const parsed = parsedAs({ file: fixedTestFile, source })
    const drafts = O.match(parsed.program, {
      onNone: () => A.empty<RewriteDraft>(),
      onSome: (program) =>
        testAssertsRewrites({ program, read: { file: fixedTestFile, source, comments: parsed.comments } })
    })
    const places = refused(source)
    expect(A.length(places)).toBe(3)
    expect(A.map(drafts, (draft) => draft.at)).toEqual([places[0], places[2]])
  })
})

describe("the test-asserts fix beside the other fixes of the registry", () => {
  /** A test file every fix reads: a test, where the defaults law does not read. */
  const all = "packages/tooling/x/test/a.test.ts"

  /** An arrow test body that holds a test-asserts place and an option-identity place. */
  const source = A.join(
    [
      'import { expect, it } from "@effect/vitest"',
      'import { assertNone } from "@effect/vitest/utils"',
      'import * as Effect from "effect/Effect"',
      'import * as O from "effect/Option"',
      'it.effect("a", () => Effect.gen(function* () {',
      "  expect(O.isNone(found)).toBe(true)",
      "  yield* Effect.succeed(O.match(found, { onNone: () => 0, onSome: (n) => n }))",
      "}))",
      ""
    ],
    "\n"
  )

  /** What the three fixes make of it. */
  const after = A.join(
    [
      'import { it } from "@effect/vitest"',
      'import { assertNone } from "@effect/vitest/utils"',
      'import * as Effect from "effect/Effect"',
      'import * as O from "effect/Option"',
      'it.effect("a", Effect.fnUntraced(function* () {',
      "  assertNone(found)",
      "  yield* Effect.succeed(O.getOrElse(found, () => 0))",
      "}))",
      ""
    ],
    "\n"
  )

  it("writes an import a deferred place keeps in the same pass as the place that drops its other read", () => {
    const deferred = A.join(
      [
        'import { expect, it } from "@effect/vitest"',
        'import { assertNone, assertTrue } from "@effect/vitest/utils"',
        'import * as O from "effect/Option"',
        "it.skip",
        "expect(1).toBe(1)",
        "assertNone(O.none())",
        "assertTrue(O.isNone(found))",
        "expect(S.is(Row)(O.match(row, { onNone: () => fallback, onSome: (a) => a }))).toBe(true)",
        ""
      ],
      "\n"
    )
    const lines = Str.split("\n")(deferred)
    const first = fixedOnce(FixSubject.make({ file: all, source: deferred, hashedKit: [] }), safeFixSpecs)
    expect(A.map(first.applied, (written) => written.rewrite.law)).toEqual(["option-identity:check"])
    expect(first.text).toBe(
      A.join(
        A.appendAll(A.take(lines, 7), ["expect(S.is(Row)(O.getOrElse(row, () => fallback))).toBe(true)", ""]),
        "\n"
      )
    )
    const second = fixedOnce(FixSubject.make({ file: all, source: first.text, hashedKit: [] }), safeFixSpecs)
    expect(A.map(second.applied, (written) => written.rewrite.law)).toEqual(["test-asserts:check"])
    expect(second.text).toBe(
      A.join(
        A.appendAll(A.take(lines, 6), [
          "assertNone(found)",
          "assertTrue(S.is(Row)(O.getOrElse(row, () => fallback)))",
          ""
        ]),
        "\n"
      )
    )
    const third = fixedOnce(FixSubject.make({ file: all, source: second.text, hashedKit: [] }), safeFixSpecs)
    expect(third.applied).toEqual([])
    expect(A.map([deferred, first.text, second.text], unreadImports)).toEqual([[], [], []])
  })

  it("settles in three passes: the two places inside the body first, the arrow next", () => {
    const outcome = fixedPoint(FixSubject.make({ file: all, source, hashedKit: [] }), safeFixSpecs)
    expect(outcome.text).toBe(after)
    expect(A.map(outcome.applied, (written) => [written.rewrite.law, written.pass, written.line])).toEqual([
      ["option-identity:check", 1, 7],
      ["test-asserts:check", 1, 6],
      ["test-bodies:check", 2, 5]
    ])
    expect(outcome.passes).toBe(3)
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    const again = fixedOnce(FixSubject.make({ file: all, source: outcome.text, hashedKit: [] }), safeFixSpecs)
    expect(again.applied).toEqual([])
  })
})

describe("SafeFixes with the registry's laws, for test-asserts", () => {
  /** `input.source` fixed as `input.file` by the laws its layer is given. */
  const fixedAt = Effect.fnUntraced(function* (input: {
    readonly file: string
    readonly source: string
  }): Effect.fn.Return<FixOutcome, never, SafeFixes> {
    const fixes = yield* SafeFixes
    return yield* fixes.fixFile(input)
  })

  it("lists the test-asserts law", () => {
    expect(A.map(safeFixSpecs, (spec) => spec.check)).toContain("test-asserts:check")
  })

  it.effect(
    "fixes a test file's hand narrowings, and leaves a source file as it was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source =
        'import { expect } from "@effect/vitest"\nimport * as O from "effect/Option"\nexpect(O.isNone(found)).toBe(true)\n'
      const tested = yield* inTree({}, fixedAt({ file: fixedTestFile, source }).pipe(withFixes(SafeFixes.layer)))
      expect(tested.text).toBe('import { assertNone } from "@effect/vitest/utils"\nassertNone(found)\n')
      expect(tested.end).toEqual(FixEnd.cases.Settled.make({}))
      const code = yield* inTree({}, fixedAt({ file: fixedFile, source }).pipe(withFixes(SafeFixes.layer)))
      expect(code.text).toBe(source)
      expect(code.applied).toEqual([])
    })
  )
})
