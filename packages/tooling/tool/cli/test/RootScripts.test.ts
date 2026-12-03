/**
 * `scripts rewrite`: a mention of a root script that goes is made the line that runs its command, a `--` kept only
 * where the command hands words on, a bracket naming the same command dropped, a longer or kept name left alone, a
 * second run changing nothing; every removed script's command is a command of `beep`'s tree; the files are named
 * without `--write` and written with it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { helpTreeOf } from "@beep/cli-help/Walk"
import { rootCommand } from "@beep/repo-cli/Root"

import type { RepoError } from "../src/Cli.errors.ts"
import { door } from "../src/Door.data.ts"
import type { Repo } from "../src/Repo.service.ts"
import { removedScripts } from "../src/commands/RootScripts/RemovedScripts.data.ts"
import { redirectOf, rewriteMentions } from "../src/commands/RootScripts/RootScripts.rules.ts"
import { RewriteFinding } from "../src/commands/RootScripts/RootScripts.schema.ts"
import { rewriteScripts } from "../src/commands/RootScripts/RootScripts.task.ts"
import { inTree } from "./support/tree.ts"

/** The text after a rewrite with the real list. */
const rewritten = (text: string): string => rewriteMentions({ text, removed: removedScripts }).text

/** A finding, as a word and its numbers. */
const said = RewriteFinding.match({
  Wrote: ({ file, mentions }) => `Wrote ${file} ${mentions}`,
  Would: ({ file, mentions }) => `Would ${file} ${mentions}`,
  Clean: ({ files }) => `Clean ${files}`
})

describe("a mention of a root script that goes", () => {
  it("is made the line that runs its command, wherever it stands", () => {
    expect(rewritten("Run `bun run docs:check` before a push.")).toBe("Run `bun run beep docs check` before a push.")
    expect(rewritten('repair: "bun run deps:update",')).toBe('repair: "bun run beep deps update",')
    expect(rewritten("bun run check:ci")).toBe("bun run beep check run --tier ci")
  })

  it("loses a -- that handed the script its words, and keeps one its command hands on", () => {
    expect(rewritten("`bun run alchemy:repin -- main`")).toBe("`bun run beep vendor alchemy repin main`")
    expect(rewritten("`bun run check:ci -- --filter=x`")).toBe("`bun run beep check run --tier ci -- --filter=x`")
  })

  it("loses a bracket that names the same command again", () => {
    expect(rewritten("Check: `bun run try:check` (`bun run beep laws try`), part of `bun run check`.")).toBe(
      "Check: `bun run beep laws try`, part of `bun run check`."
    )
    expect(rewritten("`bun run imports:check` (`bun run beep laws imports`, which holds paths too)")).toBe(
      "`bun run beep laws imports` (which holds paths too)"
    )
  })

  it("leaves a kept name, a longer name and text with none alone, and a second run changes nothing", () => {
    const kept = "`bun run check:changed`, `bun run docs:checked`, `bun run test`, `docs:check`"
    expect(rewriteMentions({ text: kept, removed: removedScripts }).mentions).toBe(0)
    const once = rewritten("`bun run scratch:drop` and `bun run format:check`")
    expect(once).toBe("`bun run beep scratch drop` and `bun run beep laws format`")
    expect(rewriteMentions({ text: once, removed: removedScripts }).mentions).toBe(0)
  })
})

describe("the hook's redirect", () => {
  it("answers a removed name with its command, and passes a name the folder's package.json still holds", () => {
    const answer = redirectOf({ command: "bun run docs:check", removed: removedScripts, here: ["beep", "check"] })
    expect(O.getOrElse(answer, () => "")).toContain("Run instead:\n  bun run beep docs check")
    assertNone(redirectOf({ command: "bun run check", removed: removedScripts, here: ["beep"] }))
    assertNone(redirectOf({ command: "bun run docs:check", removed: removedScripts, here: ["beep", "docs:check"] }))
  })
})

describe("the removed scripts", () => {
  it("each run a command of beep's tree, and none is one of the names that stay", () => {
    const tree = helpTreeOf({ root: rootCommand, door })
    const lines = A.map(tree.commands, (command) => A.join([door, ...A.drop(command.path, 1)], " "))
    const reaches = (command: string) =>
      A.some(lines, (line) => command === line || Str.startsWith(`${line} `)(command))
    expect(A.filter(removedScripts, (script) => !reaches(script.command))).toEqual([])
    expect(removedScripts.length).toBe(97)
    expect(A.filter(removedScripts, (script) => script.name === "check" || script.name === "preview")).toEqual([])
  })
})

describe("scripts rewrite", () => {
  it.effect(
    "names each file with a mention without --write, writes them with it, then finds none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files = ["a.md", "b.ts", "c.md"]
      const run = Effect.fnUntraced(function* (): Effect.fn.Return<
        ReadonlyArray<ReadonlyArray<string>>,
        RepoError,
        Repo
      > {
        const would = yield* rewriteScripts({ files, write: false })
        const wrote = yield* rewriteScripts({ files, write: true })
        const after = yield* rewriteScripts({ files, write: false })
        return A.map([would, wrote, after], A.map(said))
      })
      const runs = yield* inTree(
        { "a.md": "`bun run docs:check` and `bun run typecheck`", "b.ts": '"bun run deps:lint"', "c.md": "none" },
        run()
      )
      expect(runs).toEqual([["Would a.md 2", "Would b.ts 1"], ["Wrote a.md 2", "Wrote b.ts 1"], ["Clean 3"]])
    })
  )
})
