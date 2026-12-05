/**
 * The documentation fixer may edit verified comment evidence and must leave source and warnings intact.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { RepoError } from "../src/Cli.errors.ts"
import { fixLoopComments, loopComments } from "../src/commands/Docs/DocLoopFix.rules.ts"

const file = "src/Examples.rules.ts"
const text = "/**\n * Old lead.\n *\n * **Gotchas**\n * Never assign an expired token.\n */"
const source = `${text}\nexport const issue = () => 1\n// hazard: expired token\nexport const live = true\n`
const edit = { kind: "DocBlock", line: 1, text, evidence: "Old lead.", replacement: "Correct lead." } as const

describe("fixLoopComments", () => {
  it.effect(
    "changes only the confirmed excerpt and keeps warnings and code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const next = yield* fixLoopComments({ file, source, edits: [edit] })
      expect(next).toBe(
        `/**\n * Correct lead.\n *\n * **Gotchas**\n * Never assign an expired token.\n */\nexport const issue = () => 1\n// hazard: expired token\nexport const live = true\n`
      )
    })
  )

  it.effect(
    "refuses a warning overwrite, a code injection, and a stale anchor",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      for (const replacement of [
        { ...edit, evidence: "Never assign an expired token.", replacement: "Assign any token." },
        { ...edit, replacement: "*/\nexport const injected = true\n/**" },
        { ...edit, line: 2 }
      ]) {
        const result = yield* Effect.result(fixLoopComments({ file, source, edits: [replacement] }))
        assertFailure(
          Result.mapError(result, (error) => error.path),
          file
        )
      }
    })
  )

  it.effect(
    "refuses overlapping confirmed excerpts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* Effect.result(
        fixLoopComments({ file, source, edits: [edit, { ...edit, evidence: "lead.", replacement: "second." }] })
      )
      assertFailure(
        Result.mapError(result, (error) => error.path),
        file
      )
    })
  )

  it.effect(
    "requires a valid changed category for a confirmed category finding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const category = { ...edit, evidence: "*/", requiresCategoryChange: true }
      const next = yield* fixLoopComments({
        file,
        source,
        edits: [{ ...category, replacement: "*\n * @category programs\n */" }]
      })
      expect(next).toContain(" * @category programs")
      for (const replacement of ["*\n * @category unknown\n */", "*\n */"]) {
        const result = yield* Effect.result(fixLoopComments({ file, source, edits: [{ ...category, replacement }] }))
        assertFailure(
          Result.mapError(result, (error) => error.path),
          file
        )
      }
    })
  )

  it.effect(
    "removes a prose line after Unicode text but refuses hazards and string contents",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const target = "// Repeats the declaration"
      const program = `const label = "🍎"\n${target}\nconst available = true\n`
      const prose = { kind: "ProseComment", line: 2, text: target, evidence: target, replacement: "" } as const
      const next = yield* fixLoopComments({ file, source: program, edits: [prose] })
      expect(next).toBe('const label = "🍎"\nconst available = true\n')
      const wordsOnly = yield* fixLoopComments({
        file,
        source: program,
        edits: [{ ...prose, evidence: "Repeats the declaration" }]
      })
      expect(wordsOnly).toBe(next)
      for (const refused of ["// hazard: depletes stock", "// inside a string"]) {
        const attempted =
          refused === "// inside a string"
            ? `const label = "🍎"\nconst other = "${refused}"\n`
            : `const label = "🍎"\n${refused}\n`
        const result = yield* Effect.result(
          fixLoopComments({
            file,
            source: attempted,
            edits: [{ ...prose, text: refused, evidence: refused }]
          })
        )
        assertFailure(
          Result.mapError(result, (error) => error.path),
          file
        )
      }
    })
  )
})

it("associates identical prose with each declaration and fingerprints its code without line positions", () => {
  const prose = "// Availability is inferred"
  const first = `${prose}\nconst live = true\n`
  const second = `${prose}\nconst ready = true\n`
  const changed = `${prose}\nconst live = false\n`
  const read = (source: string) => O.getOrElse(loopComments({ file, source }), A.empty)
  const locations = read(first + second)
  const seen = A.map(locations, (comment) => comment.fingerprint)
  expect(seen).toHaveLength(2)
  expect(seen[0]).not.toBe(seen[1])
  expect(A.map(read("\n\n" + first + second), (comment) => comment.fingerprint)).toEqual(seen)
  expect(A.map(read(changed + second), (comment) => comment.fingerprint)[0]).not.toBe(seen[0])
})
