/**
 * `laws conflict-markers`: a line git writes in a conflicted file is refused in any file git would commit, and a
 * Markdown code block may quote one.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { ConflictMarkersFinding, conflictMarkers, markdownMarkers } from "../src/commands/Laws/ConflictMarkers.check.ts"
import { inTree, printed } from "./support/tree.ts"

// Put together at run time, so this file holds none of the lines it tests.
const open = `${Str.repeat(7)("<")} HEAD`
const between = Str.repeat(7)("=")
const close = `${Str.repeat(7)(">")} origin/main`
const base = `${Str.repeat(7)("|")} merged common ancestors`
const lines = (...all: ReadonlyArray<string>) => `${A.join(all, "\n")}\n`

// git answers "every file git would commit", so the folder is made a repository first.
const inRepository = Effect.gen(function* () {
  const repo = yield* Repo
  yield* repo.run("git", ["init", "-q"])
  const found = yield* conflictMarkers()
  return render(ConflictMarkersFinding.conflictMarkersSentence)(found)
})

const refused =
  "err: conflict-markers:check FAIL  a merge conflict was committed: settle it, keeping what each side meant, and take its lines out, at:"

describe("laws conflict-markers", () => {
  it.effect(
    "passes a tree with none, a Markdown heading's underline and a quoted conflict in a code block",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const report = yield* inTree(
        {
          "packages/x/src/a.ts": lines("export const a = 1", `// ${open} is said, not written at the start`),
          "docs/conflicts.md": lines("Title", between, "", "```text", open, "ours", between, "theirs", close, "```")
        },
        inRepository
      )
      expect(printed(report)).toEqual([
        "out: conflict-markers:check OK  no line of a merge conflict in any file git would commit (a Markdown code block may quote one)"
      ])
    })
  )

  it.effect(
    "names each line of a conflict, in code, in a comment, in a new file and in Markdown outside a block",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const report = yield* inTree(
        {
          ".gitignore": "**/test/doc-examples/\n",
          "packages/x/test/doc-examples/Example.1.ts": lines(open, between, close),
          "packages/x/src/Root.ts": lines("/**", open, " * ours", between, " * theirs", close, " */"),
          "packages/x/test/new.test.ts": lines(open, "a", base, "b", between, "c", close),
          "docs/notes.md": lines("# notes", open, "ours", between, "theirs", close)
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        refused,
        "err: packages/x/src/Root.ts:2",
        "err: packages/x/src/Root.ts:4",
        "err: packages/x/src/Root.ts:6",
        "err: packages/x/test/new.test.ts:1",
        "err: packages/x/test/new.test.ts:3",
        "err: packages/x/test/new.test.ts:5",
        "err: packages/x/test/new.test.ts:7",
        "err: docs/notes.md:2",
        "err: docs/notes.md:4",
        "err: docs/notes.md:6"
      ])
    })
  )

  it("reads a Markdown file's own lines: a code block is quoted, an underline outside a conflict is a heading", () => {
    expect(markdownMarkers(["Title", between, "~~~", open, "~~~", close, between])).toEqual([6])
  })
})
