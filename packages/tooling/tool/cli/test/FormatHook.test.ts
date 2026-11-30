/**
 * The edit hook that formats a file after an agent writes it (imports.md, IM-1): it runs the file's own checkout's
 * oxfmt on that one file, and it never refuses. The one thing not to break: a payload it cannot read, a file oxfmt
 * does not format and a checkout with no oxfmt end with nothing run and nothing said.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { formatHook } from "../src/commands/Laws/FormatHook.task.ts"
import { inTree, json } from "./support/tree.ts"

// A stand-in for oxfmt: it writes `formatted` over the file it is given last, so the test sees that it ran.
const oxfmt = '#!/bin/sh\nfor last; do :; done\nprintf "formatted\\n" > "$last"\n'

/** What the hook did for an edit of `file` (from the root) in a git checkout: whether it ran, and the file after. */
const editOf = Effect.fn("editOf")(function* (input: {
  readonly file: string
  readonly withOxfmt: boolean
  readonly stdin?: string
}): Effect.fn.Return<readonly [boolean, string], RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.run("git", ["init", "-q"])
  if (input.withOxfmt) {
    const bin = repo.join(repo.root, "node_modules", ".bin", "oxfmt")
    yield* repo.write(bin, oxfmt)
    yield* repo.run("chmod", ["+x", bin])
  }
  const path = repo.join(repo.root, input.file)
  const ran = yield* formatHook(input.stdin ?? json({ tool_name: "Edit", tool_input: { file_path: path } }))
  return [ran, yield* repo.text(path)] as const
})

describe("laws format-hook", () => {
  it.effect(
    "formats the file an edit wrote with its checkout's oxfmt",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const after = yield* inTree({ "src/a.ts": "const a=1\n" }, editOf({ file: "src/a.ts", withOxfmt: true }))
      expect(after).toEqual([true, "formatted\n"])
    })
  )

  it.effect(
    "runs nothing for a Markdown file, a checkout with no oxfmt or a payload it cannot read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const markdown = yield* inTree({ "notes.md": "# a\n" }, editOf({ file: "notes.md", withOxfmt: true }))
      const bare = yield* inTree({ "src/a.ts": "const a=1\n" }, editOf({ file: "src/a.ts", withOxfmt: false }))
      const unread = yield* inTree(
        { "src/a.ts": "const a=1\n" },
        editOf({ file: "src/a.ts", withOxfmt: true, stdin: "not json" })
      )
      expect([markdown, bare, unread]).toEqual([
        [false, "# a\n"],
        [false, "const a=1\n"],
        [false, "const a=1\n"]
      ])
    })
  )
})
