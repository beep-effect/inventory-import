/**
 * The merge driver regenerates pages from staged inputs. These cases use a temporary Git index and
 * stand in for the two documentation commands that supply the page contents.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import type { RunOptions } from "../src/Repo.service.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { regeneratePages } from "../src/commands/Conflicts/Regenerate.task.ts"
import { inGitTree } from "./support/tree.ts"

const tree = { "docs/commands.md": "old commands", "docs/map.md": "old map", "input.md": "staged input" }

const regenerate = Effect.fnUntraced(function* (input: {
  readonly automatic: boolean
  readonly failMap?: boolean
}): Effect.fn.Return<void, RepoError, Repo> {
  const { failMap = false } = input
  const repo = yield* Repo
  const run: Repo["Service"]["run"] = dual(
    (args) => P.isString(args[0]),
    (command: string, args: ReadonlyArray<string>, options?: RunOptions) => {
      if (command !== "bun") return repo.run(command, args, options)
      const page = args[3]
      expect(args).toEqual(["run", "beep", "docs", page, "--write"])
      expect(["commands", "map"]).toContain(page)
      if (failMap && page === "map")
        return Effect.succeed(toolAnswer({ code: 1, stdout: "map stopped", stderr: "", bytes: new Uint8Array() }))
      return repo
        .write(repo.join(repo.root, `docs/${page}.md`), `new ${page}`)
        .pipe(Effect.as(toolAnswer({ code: 0, stdout: "", stderr: "", bytes: new Uint8Array() })))
    }
  )
  yield* regeneratePages(input.automatic).pipe(Effect.provideService(Repo, Repo.of({ ...repo, run })))
})

it.effect("stages both generated pages and asks automatic merges to continue only when the index changed", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const first = yield* Effect.flip(regenerate({ automatic: true }))
      expect(first.path).toBe("merge commit")
      expect(first.message).toContain("git merge --continue")
      expect((yield* repo.run("git", ["show", ":docs/commands.md"])).stdout).toBe("new commands")
      expect((yield* repo.run("git", ["show", ":docs/map.md"])).stdout).toBe("new map")
      yield* regenerate({ automatic: true })
    })
  )
)

it.effect("lets a manual commit include newly generated pages and leaves an unrelated untracked file alone", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.write(repo.join(repo.root, "notes.md"), "working note")
      yield* regenerate({ automatic: false })
      expect(Str.trim((yield* repo.run("git", ["diff", "--cached", "--name-only"])).stdout)).toBe(
        "docs/commands.md\ndocs/map.md"
      )
    })
  )
)

const refusesDirty = Effect.fnUntraced(function* (path: string): Effect.fn.Return<void, RepoError | void> {
  yield* inGitTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.write(repo.join(repo.root, path), "unstaged")
      const failure = yield* Effect.flip(regenerate({ automatic: false }))
      expect(failure.path).toBe("git")
      expect(failure.message).toContain(path)
      const commands = yield* repo.text(repo.join(repo.root, "docs/commands.md"))
      expect(commands).toBe("old commands")
    })
  )
})

it.effect("refuses unstaged tracked inputs before writing the pages", () => refusesDirty("input.md"))
it.effect("refuses an untracked standard before writing the pages", () => refusesDirty("docs/standards/new.md"))

it.effect("reports the failed page and leaves earlier writes unstaged", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const failure = yield* Effect.flip(regenerate({ automatic: false, failMap: true }))
      expect(failure.path).toBe("docs/map.md")
      expect(failure.message).toContain("map stopped")
      const commands = yield* repo.text(repo.join(repo.root, "docs/commands.md"))
      expect(commands).toBe("new commands")
      expect((yield* repo.run("git", ["show", ":docs/commands.md"])).stdout).toBe("old commands")
    })
  )
)
