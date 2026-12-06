/**
 * The law against checks turned off: each comment that turns a linter's or the compiler's check off, at its file and
 * line with its exact sentence; what passes (`@ts-expect-error`, the words in a string or a sentence); and what is not
 * read (the components copied into `@inventory/ui`, and code outside `apps/` and `packages/`).
 *
 * The directives are built from their parts, so this file, which the law reads, holds none of them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import type { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { SilencedFinding, placesOf, silenced, silencedLeftOut } from "../src/commands/Laws/Silenced.check.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

/** A line comment: built, so the law does not read this file's own text as one. */
const comment = (words: string) => `${"/"}${"/"} ${words}`

const nextLine = `${"oxlint"}-disable-next-line`
const wholeFile = `${"eslint"}-disable`
const ignore = `@ts-${"ignore"}`
const noCheck = `@ts-${"nocheck"}`
const expectError = `@ts-${"expect-error"}`

/** A file with one of each comment that turns a check off, and the two that pass. */
const silencedSource = A.join(
  [
    comment(noCheck),
    comment(`${nextLine} no-console`),
    "console.log(1)",
    comment(ignore),
    "count()",
    `${"/"}* ${wholeFile} *${"/"}`,
    comment(`${expectError} a test of the types`),
    'export const said = "the words are allowed in a string"',
    ""
  ],
  "\n"
)

/** The law in a git repository whose main holds the tree, as "every file git would commit" is git's answer. */
const inRepository = Effect.fnUntraced(function* (): Effect.fn.Return<Report, RepoError, Repo> {
  yield* onMain()
  const found = yield* silenced()
  return render(SilencedFinding.silencedSentence)(found)
})

const notRead = `apps/ and packages/ and scratchpad/ are read, tests included, but ${silencedLeftOut}`

const instead =
  "turns a check off: make the line pass the check, or, for a rule with an exception, write the exception where the rule is set (an overrides entry of the package's .oxlintrc.json, as @inventory/form does); a test of the types writes @ts-expect-error"

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

describe("laws silenced", () => {
  it("reads a linter's directive, @ts-ignore and @ts-nocheck, each at its line, and passes @ts-expect-error", () => {
    expect(placesOf({ file: "packages/x/src/a.ts", text: silencedSource })).toEqual([
      { line: 1, directive: noCheck },
      { line: 2, directive: nextLine },
      { line: 4, directive: ignore },
      { line: 6, directive: wholeFile }
    ])
    expect(placesOf({ file: "packages/x/src/b.ts", text: "export const b = 1\n" })).toEqual([])
  })

  it.effect(
    "refuses each place in apps/ and packages/, tests included, but the copied components and code elsewhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/x/src/a.ts": silencedSource,
          "apps/y/test/b.test.ts": `${comment(`${nextLine} no-console`)}\nconsole.log(1)\n`,
          [`${silencedLeftOut}button.tsx`]: silencedSource,
          "scratchpad/c.ts": silencedSource
        },
        inRepository()
      )
      expect(report.failed).toBe(true)
      expect(places(report)).toEqual([
        "err: silenced:check FAIL",
        "err: apps/y/test/b.test.ts:1",
        "err: packages/x/src/a.ts:1",
        "err: packages/x/src/a.ts:2",
        "err: packages/x/src/a.ts:4",
        "err: packages/x/src/a.ts:6",
        "err: scratchpad/c.ts:1",
        "err: scratchpad/c.ts:2",
        "err: scratchpad/c.ts:4",
        "err: scratchpad/c.ts:6"
      ])
      expect(A.get(printed(report), 1)).toEqual(O.some(`err: apps/y/test/b.test.ts:1  ${nextLine} ${instead}`))
    })
  )

  it.effect(
    "passes a tree with no comment that turns a check off, and says how many files it read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/x/src/a.ts": `${comment(`${expectError} a test of the types`)}\nexport const a: string = 1\n`,
          [`${silencedLeftOut}button.tsx`]: silencedSource
        },
        inRepository()
      )
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([
        `out: silenced:check OK  no comment turns a check off in the 1 file read (${notRead})`
      ])
    })
  )
})
