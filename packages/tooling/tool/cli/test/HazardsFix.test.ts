/**
 * The safe fix of `hazards`: each spelling of the word `hazard` it writes again, to its exact text, at its fixed point
 * and with the law silent after; each shape it leaves, unchanged and still refused; a place in a file of CRLF line ends
 * and one after text outside ASCII; a comment beside the place kept; several places in one file; a file the law does not read; and the fix run through `SafeFixes` with the laws the
 * registry lists.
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
import { fixedPoint, fixesFile } from "../src/commands/Fix/SafeFixes.rules.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { hazardsSpec } from "../src/commands/Laws/Comments.check.ts"
import { hazardRewrites } from "../src/commands/Laws/internal/commentsCode.ts"
import { parsedAs } from "../src/commands/Laws/internal/tryCode.ts"
import { expectFixedPoint, fixedFile, withFixes } from "./support/fixes.ts"
import { inTree } from "./support/tree.ts"

/** `lines` as the body of a function, each line given as it stands in it. */
const inBody = (lines: string): string => `export const f = () => {\n${lines}\n  return 1\n}\n`

/** `source` read as `fixedFile` and fixed to its fixed point by the hazards fix alone. */
const fixedText = (source: string): string =>
  fixedPoint(FixSubject.make({ file: fixedFile, source, hashedKit: [] }), [hazardsSpec]).text

/** The offsets of `source`, read as `fixedFile`, that the hazards law refuses; none for a text that does not parse. */
const refused = (source: string): ReadonlyArray<number> => {
  const parsed = parsedAs({ file: fixedFile, source })
  return O.match(parsed.program, {
    onNone: () => A.empty(),
    onSome: (program) => hazardsSpec.offsets(program, { file: fixedFile, source, comments: parsed.comments })
  })
}

describe("the hazards fix", () => {
  it.each([
    ["the word spelt with a capital", "  // Hazard: spelt with a capital.", "  // hazard: spelt with a capital."],
    ["no blank after the colon", "  // hazard:no blank after the colon.", "  // hazard: no blank after the colon."],
    ["capitals and a hyphen", "  // HAZARD - the cache is shared", "  // hazard: the cache is shared"],
    ["no blank after the slashes", "  //hazard: x", "  // hazard: x"],
    ["two blanks on each side of the mark", "  //  hazard:  x", "  // hazard: x"],
    ["an exclamation mark", "  // Hazard! the write is not atomic", "  // hazard: the write is not atomic"],
    ["a dash", "  // hazard — the lock is held", "  // hazard: the lock is held"]
  ])("writes %s again, to its fixed point, and the law refuses nothing after", (_, before, after) => {
    const source = inBody(before)
    expect(A.length(refused(source))).toBe(1)
    const fixed = fixedText(source)
    expect(fixed).toBe(inBody(after))
    expect(refused(fixed)).toEqual([])
    expectFixedPoint(hazardsSpec, source)
  })

  it.each([
    ["another word for it", inBody("  // Warning: another word for it.")],
    ["Gotcha", inBody("  // Gotcha: the order matters.")],
    ["Caution", inBody("  // Caution: the order matters.")],
    ["Danger", inBody("  // Danger: the order matters.")],
    ["Beware", inBody("  // Beware - the order matters.")],
    ["Careful", inBody("  // Careful! the order matters.")],
    ["a block comment in a body", inBody("  /* hazard: a block, not a line. */")],
    ["a doc block in a body", inBody("  /** hazard: a doc block, not a line. */")],
    ["a doc block on a declaration", "/** hazard: a declaration's warning is its Gotchas. */\nexport const a = 1\n"],
    ["a mark outside a body", "// Hazard: at the top of a module there is no body.\nexport const a = 1\n"],
    ["a mark with nothing after it", inBody("  // Hazard:")],
    ["a mark with only blanks after it", inBody("  // Hazard:   ")]
  ])("leaves %s, still refused", (_, source) => {
    expect(fixedText(source)).toBe(source)
    expect(A.length(refused(source))).toBe(1)
  })

  it("writes a place in a file of CRLF line ends, and keeps them", () => {
    const crlf = (lines: string): string => `export const f = () => {\r\n${lines}\r\n  return 1\r\n}\r\n`
    const source = crlf("  // HAZARD - the cache is shared")
    expect(A.length(refused(source))).toBe(1)
    expect(fixedText(source)).toBe(crlf("  // hazard: the cache is shared"))
    expect(refused(fixedText(source))).toEqual([])
    expectFixedPoint(hazardsSpec, source)
  })

  it("writes a place after text outside ASCII, at the place itself", () => {
    const named = `  const name = "Zo${String.fromCodePoint(0xeb)} ${String.fromCodePoint(0x1f6a7)}"\n`
    const source = inBody(`${named}  // HAZARD - the cache is shared`)
    expect(A.length(refused(source))).toBe(1)
    expect(fixedText(source)).toBe(inBody(`${named}  // hazard: the cache is shared`))
    expect(refused(fixedText(source))).toEqual([])
    expectFixedPoint(hazardsSpec, source)
  })

  it("keeps a comment beside the place: a block before it on its line and a line above it", () => {
    const source = inBody("  // Why the order matters.\n  /* kept */ // Hazard: the order matters.")
    const fixed = fixedText(source)
    expect(fixed).toBe(inBody("  // Why the order matters.\n  /* kept */ // hazard: the order matters."))
    expect(refused(fixed)).toEqual([])
    expectFixedPoint(hazardsSpec, source)
  })

  it("writes every place of a file in one pass, a nested body's too, and leaves the ones it may not write", () => {
    const source = `export const f = () => {\n  // Hazard: the first.\n  const g = function () {\n    // HAZARD! the nested one.\n    return 2\n  }\n  // Warning: a word for a person.\n  return g()\n}\n`
    const outcome = fixedPoint(FixSubject.make({ file: fixedFile, source, hashedKit: [] }), [hazardsSpec])
    expect(outcome.text).toBe(
      `export const f = () => {\n  // hazard: the first.\n  const g = function () {\n    // hazard: the nested one.\n    return 2\n  }\n  // Warning: a word for a person.\n  return g()\n}\n`
    )
    expect(A.map(outcome.applied, (written) => [written.rewrite.law, written.pass, written.line])).toEqual([
      ["hazards:check", 1, 2],
      ["hazards:check", 1, 4]
    ])
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    expect(A.length(refused(outcome.text))).toBe(1)
  })

  it("gives each rewrite at the offset the law refuses, so the two agree place by place", () => {
    const source = inBody("  // Hazard: written.\n  // Warning: left.")
    const parsed = parsedAs({ file: fixedFile, source })
    const drafts = O.match(parsed.program, {
      onNone: () => A.empty<RewriteDraft>(),
      onSome: (program) => hazardRewrites({ program, comments: parsed.comments })
    })
    const places = refused(source)
    expect(A.map(drafts, (draft) => draft.at)).toEqual(A.take(places, 1))
    expect(A.length(places)).toBe(2)
  })

  it("writes nothing in a file the law does not read", () => {
    const subject = FixSubject.make({ file: "vendor/fixed/a.ts", source: inBody("  // Hazard: x"), hashedKit: [] })
    expect(fixesFile(hazardsSpec, subject)).toBe(false)
    const outcome = fixedPoint(subject, [hazardsSpec])
    expect(outcome.text).toBe(subject.source)
    expect(outcome.applied).toEqual([])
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

  it("lists the hazards law after the two before it", () => {
    expect(
      A.take(
        A.map(safeFixSpecs, (spec) => spec.check),
        3
      )
    ).toEqual(["option-identity:check", "test-bodies:check", "hazards:check"])
  })

  it.effect(
    "writes a hazard's mark in a source file, and leaves a file the law does not read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source = inBody("  // HAZARD - the cache is shared")
      const code = yield* inTree({}, fixedAt({ file: fixedFile, source }).pipe(withFixes(SafeFixes.layer)))
      expect(code.text).toBe(inBody("  // hazard: the cache is shared"))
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
