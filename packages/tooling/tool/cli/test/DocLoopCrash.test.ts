/**
 * The crash fixture's own contract, run as the recovery test runs it, in a subprocess: given anything but a checkout
 * and a boundary it ends with status 2 and writes nothing, and any other failure still says what went wrong. Its two
 * abrupt boundaries are run by `DocLoopCommand.test.ts`.
 *
 * **Details**
 *
 * decision: 2026-12-05-process-exits-fixture-output
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { inTree } from "./support/tree.ts"

const crashHarness = new URL("./support/docLoopCrash.ts", import.meta.url).pathname
const packageRoot = new URL("..", import.meta.url).pathname

/** The fixture run with `args`, as the recovery test runs it. */
const crash = Effect.fnUntraced(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<ReturnType<typeof toolAnswer>, RepoError, Repo> {
  const repo = yield* Repo
  return yield* repo.run("bun", [crashHarness, ...args], { cwd: packageRoot })
})

describe("the doc loop's crash fixture", () => {
  it.effect(
    "ends with status 2 and writes nothing when it is not given a checkout and a boundary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const invalid: ReadonlyArray<ReadonlyArray<string>> = [
            [],
            [repo.root],
            [repo.root, "Elsewhere"],
            ["", "BeforeCheckout"]
          ]
          const answers = yield* Effect.forEach(
            invalid,
            (args) =>
              Effect.map(crash(args), (answer) => ({
                args,
                code: answer.code,
                stdout: answer.stdout,
                stderr: answer.stderr
              })),
            { concurrency: 1 }
          )
          expect(answers).toEqual(A.map(invalid, (args) => ({ args, code: 2, stdout: "", stderr: "" })))
        })
      )
    })
  )

  it.effect(
    "still reports a failure that is not about its arguments",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      yield* inTree(
        {},
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem
          // A folder no repository holds: the loop cannot find its root and fails, and says so.
          const outside = yield* fs.makeTempDirectoryScoped({ prefix: "doc-loop-crash-" }).pipe(Effect.orDie)
          const answer = yield* crash([outside, "BeforeCheckout"])
          expect(answer.code).toBe(1)
          expect(answer.stdout + answer.stderr).toContain("is not inside a repository")
        })
      )
    })
  )
})
