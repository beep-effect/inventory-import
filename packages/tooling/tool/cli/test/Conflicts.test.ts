/**
 * `conflicts census`: each file's kind, and two merges replayed in a repository made here, one that conflicted in a
 * plan only and one that merged clean.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Scope from "effect/Scope"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Line } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { bookkeepingOnly, kindOf, targetLines } from "../src/commands/Conflicts/Conflicts.rules.ts"
import { ReplayedMerge } from "../src/commands/Conflicts/Conflicts.schema.ts"
import { census } from "../src/commands/Conflicts/Conflicts.task.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const git = (...args: ReadonlyArray<string>) =>
  Effect.flatMap(Repo, (repo) =>
    repo.run("git", [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.test",
      "-c",
      "commit.gpgsign=false",
      ...args
    ])
  )

/** A branch from main that writes `file` as `text` and commits it. */
const branch = Effect.fn("branch")(function* (input: {
  readonly name: string
  readonly file: string
  readonly text: string
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  yield* git("checkout", "-q", "-b", input.name, "main")
  yield* repo.write(repo.join(repo.root, input.file), input.text)
  yield* git("commit", "-q", "-am", input.name)
})

const lines = (found: ReadonlyArray<Line>) => printed(render((line: Line) => line)(found))

describe("conflicts census", () => {
  it("gives each file its kind", () => {
    expect(
      A.map(
        [
          "explorations/ideal-architecture/DECISIONS.md",
          "goals/x/VERDICTS.md",
          "goals/quality/PLAN.md",
          "CLAUDE.md",
          "docs/commands.md",
          "packages/x/ledgers/waits.json",
          "packages/tooling/tool/cli/ledgers/dual.json",
          "packages/x/test/Encoded.types.test.ts",
          "packages/catalog/domain/test/Catalog.lock.json",
          "package.json",
          "packages/x/turbo.json",
          "packages/x/package.json",
          "explorations/x/research/01-a.md",
          "packages/x/src/a.ts"
        ],
        kindOf
      )
    ).toEqual([
      "Log",
      "Log",
      "Status",
      "Status",
      "Status",
      "Generated",
      "Generated",
      "Generated",
      "Generated",
      "Registry",
      "Registry",
      "Source",
      "Source",
      "Source"
    ])
  })

  it("holds the goal to no merge that conflicted in bookkeeping only, and says how many are still to come", () => {
    const merge: {
      (files: ReadonlyArray<string>): (commit: string) => ReplayedMerge
      (commit: string, files: ReadonlyArray<string>): ReplayedMerge
    } = dual(2, (commit: string, files: ReadonlyArray<string>) =>
      ReplayedMerge.make({ commit, day: DateTime.makeUnsafe("2026-11-30"), files })
    )
    const clean = merge("a", [])
    const plan = merge("b", ["goals/x/PLAN.md"])
    const code = merge("c", ["goals/x/PLAN.md", "packages/x/src/a.ts"])
    expect(A.map([clean, plan, code], bookkeepingOnly)).toEqual([false, true, false])
    expect(lines(targetLines({ after: "x", limit: 50, merges: [clean, code] }))).toEqual([
      "out: conflicts census OK  none of the 2 merges after x conflicted in bookkeeping only, 48 to come"
    ])
    expect(lines(targetLines({ after: "x", limit: 2, merges: [clean, plan, plan] }))).toEqual([
      "err: conflicts census FAIL  1 of the 2 merges after x conflicted in bookkeeping only: a file two unrelated lanes both edit is left, at:",
      "err:   b (2026-11-30): goals/x/PLAN.md"
    ])
  })

  it.effect(
    "replays each merge of a repository: one conflicted in a plan only, one merged clean",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const found = yield* inTree(
        { "goals/x/PLAN.md": "| 1 | a | todo |\n", "packages/x/src/a.ts": "export const a = 1\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* git("checkout", "-q", "main")
          yield* branch({ name: "one", file: "goals/x/PLAN.md", text: "| 1 | a | doing |\n" })
          yield* branch({ name: "two", file: "goals/x/PLAN.md", text: "| 1 | a | done |\n" })
          yield* branch({ name: "three", file: "packages/x/src/a.ts", text: "export const a = 2\n" })
          yield* git("checkout", "-q", "main")
          yield* git("merge", "-q", "--no-ff", "--no-edit", "one")
          // two meets one in the same cell: settled by hand, as a session would.
          yield* git("merge", "-q", "--no-ff", "--no-edit", "two")
          yield* repo.write(repo.join(repo.root, "goals/x/PLAN.md"), "| 1 | a | done |\n")
          yield* git("commit", "-q", "-am", "merge two")
          yield* git("merge", "-q", "--no-ff", "--no-edit", "three")
          return yield* census({ at: "main", after: O.none(), limit: 50 })
        })
      )
      expect(lines(found)).toEqual(
        A.appendAll(
          [
            expect.stringMatching(
              /^out: conflicts census at [0-9a-f]{40}: 1 of 3 merges conflicted, the most on \d{4}-\d{2}-\d{2} \(1\)$/
            ),
            "out:   1 of them in logs, plans, generated files and root registries only: no source file",
            "out:   1 in exactly one file; most often goals/x/PLAN.md (1)",
            "out:   each conflict a merge and a file, 1 in all, by kind:",
            "out:   Append-only logs: 0 conflicts; worst none",
            "out:   Status and standing documents: 1 conflicts; worst goals/x/PLAN.md (1)"
          ],
          [
            "out:   Generated files: 0 conflicts; worst none",
            "out:   Root registries: 0 conflicts; worst none",
            "out:   Source and tests: 0 conflicts; worst none"
          ]
        )
      )
    })
  )
})
