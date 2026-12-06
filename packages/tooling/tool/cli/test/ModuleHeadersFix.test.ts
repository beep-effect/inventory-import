/**
 * The safe fix of `module-headers:check`: each shape it rewrites, to its exact text, at its fixed point and with the
 * law silent after; each shape it leaves, unchanged and still refused; the hazards of a file's first lines (a hashbang,
 * a directive, a pragma or tool's marker, a licence, CRLF, a byte-order mark, indentation, a blank line inside the comments); a file the law does
 * not read; and the fix run through `SafeFixes` with the laws the registry lists.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import type { FixOutcome, RewriteDraft } from "../src/commands/Fix/Fix.schema.ts"
import { FixEnd, FixSubject } from "../src/commands/Fix/Fix.schema.ts"
import { safeFixSpecs } from "../src/commands/Fix/SafeFixes.data.ts"
import { fixedPoint, fixesFile } from "../src/commands/Fix/SafeFixes.rules.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { moduleHeadersSpec } from "../src/commands/Laws/IdiomRules.check.ts"
import { moduleHeaderRewrites } from "../src/commands/Laws/internal/moduleHeadersFix.ts"
import { parsedAs } from "../src/commands/Laws/internal/tryCode.ts"
import { expectFixedPointAt, fixedFile, fixedTestFile, withFixes } from "./support/fixes.ts"
import { inTree } from "./support/tree.ts"

/** The header the fix writes for one line of words, lines ended by `\n`. */
const headerOf = (lead: string): string => `/**\n * ${lead}\n *\n * @packageDocumentation\n */`

/** A header in I3's form with no blank line after it. */
const tight = headerOf("What the module is for.")

/** `at.source` read as `at.file` and fixed to its fixed point by the module-headers fix alone. */
const fixedText = (at: { readonly file: string; readonly source: string }): string =>
  fixedPoint(FixSubject.make({ file: at.file, source: at.source, hashedKit: [] }), [moduleHeadersSpec]).text

/** The offsets of `at.source`, read as `at.file`, that the module-headers law refuses; none when it does not parse. */
const refusedIn = (at: { readonly file: string; readonly source: string }): ReadonlyArray<number> => {
  const parsed = parsedAs(at)
  return O.match(parsed.program, {
    onNone: () => A.empty(),
    onSome: (program) =>
      moduleHeadersSpec.offsets(program, { file: at.file, source: at.source, comments: parsed.comments })
  })
}

/** Asserts that the fix writes `at.source` as `after` at its fixed point, the law refusing it before and not after. */
const expectRewritten = (at: { readonly file: string; readonly source: string; readonly after: string }): void => {
  const place = { file: at.file, source: at.source }
  expect(A.length(refusedIn(place))).toBeGreaterThan(0)
  const fixed = fixedText(place)
  expect(fixed).toBe(at.after)
  expect(refusedIn({ file: at.file, source: fixed })).toEqual([])
  expectFixedPointAt(moduleHeadersSpec, place)
}

/** Asserts that the fix leaves `at.source` as it is, and that the law still refuses it. */
const expectLeft = (at: { readonly file: string; readonly source: string }): void => {
  expect(fixedText(at)).toBe(at.source)
  expect(A.length(refusedIn(at))).toBe(1)
}

describe("the module-headers fix, the design's shapes", () => {
  it.each([
    [
      "a // line with a blank line after it",
      fixedFile,
      "// What the module is for.\n\nexport const a = 1\n",
      `${headerOf("What the module is for.")}\n\nexport const a = 1\n`
    ],
    [
      "a // line in a test file",
      fixedTestFile,
      "// The tests.\n\nexport {}\n",
      `${headerOf("The tests.")}\n\nexport {}\n`
    ],
    [
      "a /* */ block in a vendored component",
      "packages/foundation/ui-system/ui/src/components/button.tsx",
      "/* A button. */\n\nexport {}\n",
      `${headerOf("A button.")}\n\nexport {}\n`
    ],
    [
      "a run of two // lines, in one block",
      fixedFile,
      '// The sync.\n// It never writes main.\n\nimport * as A from "effect/Array"\nexport const n = A.length([])\n',
      '/**\n * The sync.\n * It never writes main.\n *\n * @packageDocumentation\n */\n\nimport * as A from "effect/Array"\nexport const n = A.length([])\n'
    ],
    [
      "a header with an import right under it, given a blank line",
      fixedFile,
      `${tight}\nimport * as A from "effect/Array"\nexport const n = A.length([])\n`,
      `${tight}\n\nimport * as A from "effect/Array"\nexport const n = A.length([])\n`
    ],
    [
      'a header with "use client" right under it, given a blank line',
      "packages/fixed/src/Fixed.tsx",
      `${tight}\n"use client"\n`,
      `${tight}\n\n"use client"\n`
    ]
  ])("rewrites %s, to its fixed point, and the law refuses nothing after", (_, file, source, after) => {
    expectRewritten({ file, source, after })
  })

  it.each([
    ["a // line that touches the first statement", "// What the module is for.\nexport const a = 1\n"],
    ["a /* */ block that touches the first statement", "/* What the module is for. */\nexport const a = 1\n"],
    [
      "a JSDoc block with no @packageDocumentation, the first export's doc",
      "/** The first export's doc. */\nexport const b = 1\n"
    ],
    ["a source module with no comment", "export const a = 1\n"],
    ["a // line whose text holds */", "// It closes with */ early.\n\nexport {}\n"],
    ["a run that mixes // and /* */", "// The module.\n/* A note. */\n\nexport {}\n"],
    ["a block with a // line under it", "/* The module. */\n// A note.\n\nexport {}\n"],
    ["a run with a tool's directive in it", "// The module.\n// @ts-expect-error\n\nexport {}\n"],
    ["a /// line", "/// The module.\n\nexport {}\n"],
    ["a run with no words", "//\n//\n\nexport {}\n"],
    ["a block of several lines that do not open with *", "/* The module.\n   It reads. */\n\nexport {}\n"],
    ["a header whose line goes on after */", `${tight} export const a = 1\n`]
  ])("leaves %s, still refused", (_, source) => {
    expectLeft({ file: fixedFile, source })
  })

  it("leaves a header after use client, still refused", () => {
    expectLeft({ file: "packages/fixed/src/Fixed.tsx", source: '"use client"\n// A grid.\n\nexport {}\n' })
    expectLeft({ file: "packages/fixed/src/Fixed.tsx", source: `"use client"\n${tight}\n\nexport {}\n` })
  })
})

describe("the module-headers fix, the hazards of a file's first lines", () => {
  it("keeps a hashbang and a TypeScript directive above the header it writes", () => {
    expectRewritten({
      file: fixedFile,
      source: "#!/usr/bin/env bun\n// The command.\n\nexport {}\n",
      after: `#!/usr/bin/env bun\n${headerOf("The command.")}\n\nexport {}\n`
    })
    expectRewritten({
      file: fixedFile,
      source: "// @ts-nocheck\n// The module.\n\nexport {}\n",
      after: `// @ts-nocheck\n${headerOf("The module.")}\n\nexport {}\n`
    })
  })

  it("leaves a licence comment before a header, and a plain comment before one", () => {
    expectLeft({ file: fixedFile, source: `/*! (c) A licence. */\n${tight}\n\nexport {}\n` })
    expectLeft({ file: fixedFile, source: `/* @license MIT */\n\n${tight}\n\nexport {}\n` })
    expectLeft({ file: fixedFile, source: `// Copyright the authors.\n\n${tight}\n\nexport {}\n` })
  })

  it("leaves a JSX pragma, still refused", () => {
    expectLeft({ file: fixedFile, source: "// @jsxImportSource preact\n\nexport {}\n" })
    expectLeft({ file: fixedFile, source: "// The module.\n// @jsx h\n\nexport {}\n" })
  })

  it("leaves a fast-refresh mark, still refused", () => {
    expectLeft({ file: fixedFile, source: "// @refresh reset\n\nexport {}\n" })
  })

  it("leaves a coverage ignore, still refused", () => {
    expectLeft({ file: fixedFile, source: "// istanbul ignore file\n\nexport {}\n" })
    expectLeft({ file: fixedFile, source: "// c8 ignore start\n\nexport {}\n" })
  })

  it("leaves a formatter ignore, still refused", () => {
    expectLeft({ file: fixedFile, source: "// prettier-ignore the table below\n\nexport {}\n" })
    expectLeft({ file: fixedFile, source: "// The module.\n// biome-ignore lint: kept\n\nexport {}\n" })
  })

  it("leaves a test environment, still refused", () => {
    expectLeft({ file: fixedFile, source: "// @vitest-environment jsdom\n\nexport {}\n" })
    expectLeft({ file: fixedFile, source: "// @jest-environment node\n\nexport {}\n" })
  })

  it("leaves a lint directive inside a line's text, still refused", () => {
    expectLeft({ file: fixedFile, source: "// The module. oxlint-disable-line no-console\n\nexport {}\n" })
    expectLeft({ file: fixedFile, source: "// The module.\n// eslint-disable no-console\n\nexport {}\n" })
  })

  it("leaves an SPDX identifier, still refused", () => {
    expectLeft({ file: fixedFile, source: "// SPDX-License-Identifier: MIT\n\nexport {}\n" })
  })

  it("leaves a line that opens with Copyright, still refused", () => {
    expectLeft({ file: fixedFile, source: "// The module.\n// Copyright 2026 the authors.\n\nexport {}\n" })
  })

  it("leaves a (c) and the copyright sign, still refused", () => {
    expectLeft({ file: fixedFile, source: "// (c) The authors.\n\nexport {}\n" })
    expectLeft({ file: fixedFile, source: `// ${String.fromCodePoint(0xa9)} The authors.\n\nexport {}\n` })
  })

  it("writes CRLF line ends where the file has them", () => {
    expectRewritten({
      file: fixedFile,
      source: "// The module.\r\n// Its second line.\r\n\r\nexport {}\r\n",
      after:
        "/**\r\n * The module.\r\n * Its second line.\r\n *\r\n * @packageDocumentation\r\n */\r\n\r\nexport {}\r\n"
    })
    const crlf = A.join(Str.split("\n")(tight), "\r\n")
    expectRewritten({ file: fixedFile, source: `${crlf}\r\nexport {}\r\n`, after: `${crlf}\r\n\r\nexport {}\r\n` })
  })

  it("keeps a byte-order mark, and writes the header after it or leaves the file", () => {
    const source = "\uFEFF// The module.\n\nexport {}\n"
    const fixed = fixedText({ file: fixedFile, source })
    expect([`\uFEFF${headerOf("The module.")}\n\nexport {}\n`, source]).toContain(fixed)
    expect(Str.startsWith("\uFEFF")(fixed)).toBe(true)
    expectFixedPointAt(moduleHeadersSpec, { file: fixedFile, source })
  })

  it("leaves an indented opening comment, and joins an indented line under the first", () => {
    expectLeft({ file: fixedFile, source: "\t// The module.\n\nexport {}\n" })
    expectRewritten({
      file: fixedFile,
      source: "//\tThe module.\n  // Its second line.\n\nexport {}\n",
      after: "/**\n * The module.\n * Its second line.\n *\n * @packageDocumentation\n */\n\nexport {}\n"
    })
  })

  it("writes only the first run when a blank line parts the comments, and keeps an empty // as an empty line", () => {
    expectRewritten({
      file: fixedFile,
      source: "// The module.\n\n// A note on the first export.\nexport const a = 1\n",
      after: `${headerOf("The module.")}\n\n// A note on the first export.\nexport const a = 1\n`
    })
    expectRewritten({
      file: fixedFile,
      source: "// The module.\n//\n// It reads.\n\nexport {}\n",
      after: "/**\n * The module.\n *\n * It reads.\n *\n * @packageDocumentation\n */\n\nexport {}\n"
    })
  })

  it("reads a block of several lines that each open with *", () => {
    expectRewritten({
      file: fixedFile,
      source: "/*\n * The module.\n * It reads.\n */\n\nexport {}\n",
      after: "/**\n * The module.\n * It reads.\n *\n * @packageDocumentation\n */\n\nexport {}\n"
    })
  })

  it("gives each rewrite at the offset the law refuses", () => {
    const source = "#!/usr/bin/env bun\n// The command.\n\nexport {}\n"
    const parsed = parsedAs({ file: fixedFile, source })
    const drafts = O.match(parsed.program, {
      onNone: () => A.empty<RewriteDraft>(),
      onSome: (program) => moduleHeaderRewrites(program, { file: fixedFile, source, comments: parsed.comments })
    })
    expect(A.map(drafts, (draft) => draft.at)).toEqual(refusedIn({ file: fixedFile, source }))
  })

  it("rewrites nothing in a file the law does not read", () => {
    const file = "vendor/a.ts"
    const source = "// The module.\n\nexport {}\n"
    expect(fixesFile(moduleHeadersSpec, FixSubject.make({ file, source, hashedKit: [] }))).toBe(false)
    expect(fixedText({ file, source })).toBe(source)
  })
})

describe("SafeFixes with the registry's laws, for module headers", () => {
  /** `input.source` fixed as `input.file` by the laws its layer is given. */
  const fixedAt = Effect.fnUntraced(function* (input: {
    readonly file: string
    readonly source: string
  }): Effect.fn.Return<FixOutcome, never, SafeFixes> {
    const fixes = yield* SafeFixes
    return yield* fixes.fixFile(input)
  })

  it("lists the module-headers law", () => {
    expect(A.map(safeFixSpecs, (spec) => spec.check)).toContain("module-headers:check")
  })

  it.effect(
    "writes a // header as JSDoc, and leaves one that touches the first statement",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source = "// What the module is for.\n\nexport const a = 1\n"
      const fixed = yield* inTree({}, fixedAt({ file: fixedFile, source }).pipe(withFixes(SafeFixes.layer)))
      expect(fixed.text).toBe(`${headerOf("What the module is for.")}\n\nexport const a = 1\n`)
      expect(fixed.end).toEqual(FixEnd.cases.Settled.make({}))
      const touching = "// What the module is for.\nexport const a = 1\n"
      const left = yield* inTree(
        {},
        fixedAt({ file: fixedFile, source: touching }).pipe(withFixes(SafeFixes.layer))
      )
      expect(left.text).toBe(touching)
      expect(left.applied).toEqual([])
    })
  )
})
