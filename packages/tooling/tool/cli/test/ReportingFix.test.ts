/**
 * The safe fix of `reporting`: each refusal it gives the Info getter, to its exact text, at its fixed point and with
 * the law silent after; each shape it leaves, unchanged and still refused; the imports it adds, keeps and refuses to
 * add; several places in one file; a file the law does not read; and the fix run through `SafeFixes` with the laws the
 * registry lists.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"

import type { RepoError } from "../src/Cli.errors.ts"
import type { FixOutcome, RewriteDraft } from "../src/commands/Fix/Fix.schema.ts"
import { FixEnd, FixSubject } from "../src/commands/Fix/Fix.schema.ts"
import { safeFixSpecs } from "../src/commands/Fix/SafeFixes.data.ts"
import { fixedPoint, fixesFile } from "../src/commands/Fix/SafeFixes.rules.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { reportingSpec } from "../src/commands/Laws/Failures.check.ts"
import { reportingRewrites } from "../src/commands/Laws/internal/reportingFix.ts"
import { parsedAs } from "../src/commands/Laws/internal/tryCode.ts"
import { expectFixedPoint, fixedFile, fixedTestFile, withFixes } from "./support/fixes.ts"
import { inTree } from "./support/tree.ts"

/** The imports of a file that already reads both names, and `S`. */
const imported = `import * as ErrorReporter from "effect/ErrorReporter"\nimport type * as LogLevel from "effect/LogLevel"\nimport * as S from "effect/Schema"\n`

/** The getter the fix writes after a body's `{`, without the line break it adds before an empty body's `}`. */
const getter = `\n  /** A refusal: one Info line naming who was refused what, with no stack. */\n  override get [ErrorReporter.severity](): LogLevel.Severity {\n    return "Info"\n  }`

/** `source` read as `fixedFile` and fixed to its fixed point by the reporting fix alone. */
const fixedText = (source: string): string =>
  fixedPoint(FixSubject.make({ file: fixedFile, source, hashedKit: [] }), [reportingSpec]).text

/** The offsets of `source`, read as `fixedFile`, that the reporting law refuses; none for a text that does not parse. */
const refused = (source: string): ReadonlyArray<number> => {
  const parsed = parsedAs({ file: fixedFile, source })
  return O.match(parsed.program, {
    onNone: () => A.empty(),
    onSome: (program) => reportingSpec.offsets(program, { file: fixedFile, source, comments: parsed.comments })
  })
}

describe("the reporting fix", () => {
  it.each([
    [
      "a 404 with an empty body",
      `${imported}export class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\n`,
      `${imported}export class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {${getter}\n}\n`
    ],
    [
      "a 404 whose body has a member, the getter before it",
      `${imported}class NotFound extends S.TaggedError<NotFound>()("NotFound", { id: S.String }, { description: "gone", httpApiStatus: 404 }) { get reason() { return this.id } }\n`,
      `${imported}class NotFound extends S.TaggedError<NotFound>()("NotFound", { id: S.String }, { description: "gone", httpApiStatus: 404 }) {${getter} get reason() { return this.id } }\n`
    ],
    [
      "a 403",
      `${imported}class Forbidden extends S.TaggedError<Forbidden>()("Forbidden", {}, { httpApiStatus: 403 }) {}\n`,
      `${imported}class Forbidden extends S.TaggedError<Forbidden>()("Forbidden", {}, { httpApiStatus: 403 }) {${getter}\n}\n`
    ],
    [
      "a 422",
      `${imported}class Invalid extends S.TaggedError<Invalid>()("Invalid", {}, { httpApiStatus: 422 }) {}\n`,
      `${imported}class Invalid extends S.TaggedError<Invalid>()("Invalid", {}, { httpApiStatus: 422 }) {${getter}\n}\n`
    ],
    [
      "a 410 on Schema.TaggedError in a file that imports neither name, both imports added",
      `import * as Schema from "effect/Schema"\nclass Gone extends Schema.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 410 }) {}\n`,
      `import * as Schema from "effect/Schema"\nimport * as ErrorReporter from "effect/ErrorReporter"\nimport type * as LogLevel from "effect/LogLevel"\nclass Gone extends Schema.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 410 }) {${getter}\n}\n`
    ],
    [
      "a 404 in a file that already imports both, the getter only",
      `import * as ErrorReporter from "effect/ErrorReporter"\nimport type * as LogLevel from "effect/LogLevel"\nimport * as S from "effect/Schema"\nexport class ItemNotFound extends S.TaggedError<ItemNotFound>()("ItemNotFound", {}, { httpApiStatus: 404 }) {}\n`,
      `import * as ErrorReporter from "effect/ErrorReporter"\nimport type * as LogLevel from "effect/LogLevel"\nimport * as S from "effect/Schema"\nexport class ItemNotFound extends S.TaggedError<ItemNotFound>()("ItemNotFound", {}, { httpApiStatus: 404 }) {${getter}\n}\n`
    ]
  ])("writes %s, to its fixed point, and the law refuses nothing after", (_, before, after) => {
    expect(A.length(refused(before))).toBe(1)
    const fixed = fixedText(before)
    expect(fixed).toBe(after)
    expect(refused(fixed)).toEqual([])
    expectFixedPoint(reportingSpec, before)
  })

  it.each([
    [
      "only the LogLevel import when ErrorReporter is imported",
      `import * as ErrorReporter from "effect/ErrorReporter"\nimport * as S from "effect/Schema"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\n`,
      `import * as ErrorReporter from "effect/ErrorReporter"\nimport * as S from "effect/Schema"\nimport type * as LogLevel from "effect/LogLevel"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {${getter}\n}\n`
    ],
    [
      "no import when LogLevel is imported as a value",
      `import * as ErrorReporter from "effect/ErrorReporter"\nimport * as LogLevel from "effect/LogLevel"\nimport * as S from "effect/Schema"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\nexport const all = LogLevel.values\n`,
      `import * as ErrorReporter from "effect/ErrorReporter"\nimport * as LogLevel from "effect/LogLevel"\nimport * as S from "effect/Schema"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {${getter}\n}\nexport const all = LogLevel.values\n`
    ],
    [
      "the line break of a file written with CRLF",
      `import * as S from "effect/Schema"\r\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\r\n`,
      `import * as S from "effect/Schema"\r\nimport * as ErrorReporter from "effect/ErrorReporter"\r\nimport type * as LogLevel from "effect/LogLevel"\r\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {\r\n  /** A refusal: one Info line naming who was refused what, with no stack. */\r\n  override get [ErrorReporter.severity](): LogLevel.Severity {\r\n    return "Info"\r\n  }\r\n}\r\n`
    ]
  ])("writes %s", (_, before, after) => {
    expect(fixedText(before)).toBe(after)
    expect(refused(after)).toEqual([])
    expectFixedPoint(reportingSpec, before)
  })

  it.each([
    [
      "a 409 with no severity",
      `${imported}class Busy extends S.TaggedError<Busy>()("Busy", {}, { httpApiStatus: 409 }) {}\n`
    ],
    [
      "a 429 with no severity",
      `${imported}class Slow extends S.TaggedError<Slow>()("Slow", {}, { httpApiStatus: 429 }) {}\n`
    ],
    [
      "a 409 that declares Info, the wrong level",
      `${imported}class Busy extends S.TaggedError<Busy>()("Busy", {}, { httpApiStatus: 409 }) {${getter}\n}\n`
    ],
    [
      "a 404 that declares Warn, the wrong level",
      `${imported}class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {\n  override get [ErrorReporter.severity](): LogLevel.Severity {\n    return "Warn"\n  }\n}\n`
    ],
    [
      "a 404 whose severity the law cannot read as a literal",
      `${imported}const level: LogLevel.Severity = "Info"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {\n  override get [ErrorReporter.severity](): LogLevel.Severity {\n    return level\n  }\n}\n`
    ],
    [
      "a 404 that writes the key as a string",
      `${imported}class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {\n  get "~effect/ErrorReporter/severity"() {\n    return "Info"\n  }\n}\n`
    ],
    [
      "a Domain.Rejection, whose form is a field",
      `${imported}import * as Domain from "@beep/domain"\nclass Gone extends Domain.Rejection("Gone", {}, { description: "gone", httpApiStatus: 404 }) {}\n`
    ],
    [
      "a TaggedError of a module that is not effect/Schema",
      `import * as ErrorReporter from "effect/ErrorReporter"\nimport type * as LogLevel from "effect/LogLevel"\nimport * as S from "./mine.ts"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\n`
    ],
    [
      "ErrorReporter bound to another module",
      `import * as ErrorReporter from "./reporter.ts"\nimport * as S from "effect/Schema"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\n`
    ],
    [
      "LogLevel declared by the file",
      `import * as S from "effect/Schema"\nconst LogLevel = 1\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\nexport const level = LogLevel\n`
    ],
    [
      "an anonymous class",
      `${imported}export default class extends S.TaggedError<Error>()("Gone", {}, { httpApiStatus: 404 }) {}\n`
    ],
    [
      "a class another class of the file extends by name",
      `${imported}class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\nexport class Lost extends Gone {}\n`
    ],
    [
      "a field of the schema named by the severity key, which a getter would refuse to assign",
      `${imported}class Gone extends S.TaggedError<Gone>()("Gone", { "~effect/ErrorReporter/severity": S.Literal("Warn") }, { httpApiStatus: 404 }) {}\n`
    ],
    [
      "a body with an index signature, which could hold the key",
      `${imported}class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {\n  [k: string]: unknown\n}\n`
    ],
    [
      "fields given by a name, which the fix cannot read",
      `${imported}const fields = { id: S.String }\nclass Gone extends S.TaggedError<Gone>()("Gone", fields, { httpApiStatus: 404 }) {}\n`
    ]
  ])("leaves %s, still refused", (_, source) => {
    expect(fixedText(source)).toBe(source)
    expect(A.length(refused(source))).toBe(1)
  })

  it("writes every place of a file and the imports in one rewrite, and leaves a 409 refused", () => {
    const source = `import * as S from "effect/Schema"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\nclass Busy extends S.TaggedError<Busy>()("Busy", {}, { httpApiStatus: 409 }) {}\nclass Denied extends S.TaggedError<Denied>()("Denied", {}, { httpApiStatus: 403 }) {}\n`
    const outcome = fixedPoint(FixSubject.make({ file: fixedFile, source, hashedKit: [] }), [reportingSpec])
    expect(outcome.text).toBe(
      `import * as S from "effect/Schema"\nimport * as ErrorReporter from "effect/ErrorReporter"\nimport type * as LogLevel from "effect/LogLevel"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {${getter}\n}\nclass Busy extends S.TaggedError<Busy>()("Busy", {}, { httpApiStatus: 409 }) {}\nclass Denied extends S.TaggedError<Denied>()("Denied", {}, { httpApiStatus: 403 }) {${getter}\n}\n`
    )
    expect(A.map(outcome.applied, (written) => [written.rewrite.law, written.pass, written.line])).toEqual([
      ["reporting:check", 1, 2]
    ])
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    expect(A.length(refused(outcome.text))).toBe(1)
  })

  it("writes each place as its own rewrite when the file imports both names", () => {
    const source = `${imported}class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\nclass Denied extends S.TaggedError<Denied>()("Denied", {}, { httpApiStatus: 403 }) {}\n`
    const outcome = fixedPoint(FixSubject.make({ file: fixedFile, source, hashedKit: [] }), [reportingSpec])
    expect(outcome.text).toBe(
      `${imported}class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {${getter}\n}\nclass Denied extends S.TaggedError<Denied>()("Denied", {}, { httpApiStatus: 403 }) {${getter}\n}\n`
    )
    expect(A.map(outcome.applied, (written) => [written.pass, written.line])).toEqual([
      [1, 4],
      [1, 5]
    ])
    expect(refused(outcome.text)).toEqual([])
  })

  it("gives each rewrite at an offset the law refuses, so the two agree place by place", () => {
    const source = `${imported}class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\nclass Busy extends S.TaggedError<Busy>()("Busy", {}, { httpApiStatus: 409 }) {}\n`
    const parsed = parsedAs({ file: fixedFile, source })
    const drafts = O.match(parsed.program, {
      onNone: () => A.empty<RewriteDraft>(),
      onSome: (program) => reportingRewrites({ program, read: { file: fixedFile, source, comments: parsed.comments } })
    })
    const places = refused(source)
    expect(A.length(places)).toBe(2)
    // The law lists its places as its walk meets them, the last class first; in the file's order the 404 comes first.
    expect(A.map(drafts, (draft) => draft.at)).toEqual(A.take(A.sort(places, Num.Order), 1))
  })

  it("writes nothing in a file the law does not read: a vendored file and a test", () => {
    const source = `${imported}class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\n`
    const vendored = FixSubject.make({ file: "vendor/fixed/a.ts", source, hashedKit: [] })
    expect(fixesFile(reportingSpec, vendored)).toBe(false)
    expect(fixedPoint(vendored, [reportingSpec]).applied).toEqual([])
    const test = fixedPoint(FixSubject.make({ file: fixedTestFile, source, hashedKit: [] }), [reportingSpec])
    expect(test.text).toBe(source)
    expect(test.applied).toEqual([])
  })
})

describe("SafeFixes with the registry's laws, reporting among them", () => {
  /** `input.source` fixed as `input.file` by the laws its layer is given. */
  const fixedAt = Effect.fnUntraced(function* (input: {
    readonly file: string
    readonly source: string
  }): Effect.fn.Return<FixOutcome, never, SafeFixes> {
    const fixes = yield* SafeFixes
    return yield* fixes.fixFile(input)
  })

  it("lists the reporting law after the four before it", () => {
    expect(
      A.take(
        A.map(safeFixSpecs, (spec) => spec.check),
        5
      )
    ).toEqual([
      "option-identity:check",
      "test-bodies:check",
      "hazards:check",
      "module-headers:check",
      "reporting:check"
    ])
  })

  it.effect(
    "gives a refusal its getter in a source file, and leaves a file the law does not read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source = `import * as S from "effect/Schema"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\n`
      const code = yield* inTree({}, fixedAt({ file: fixedFile, source }).pipe(withFixes(SafeFixes.layer)))
      expect(code.text).toBe(
        `import * as S from "effect/Schema"\nimport * as ErrorReporter from "effect/ErrorReporter"\nimport type * as LogLevel from "effect/LogLevel"\nclass Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {${getter}\n}\n`
      )
      expect(code.end).toEqual(FixEnd.cases.Settled.make({}))
      const vendored = yield* inTree(
        {},
        fixedAt({ file: "vendor/fixed/a.ts", source }).pipe(withFixes(SafeFixes.layer))
      )
      expect(vendored.text).toBe(source)
      expect(vendored.applied).toEqual([])
    })
  )
})
