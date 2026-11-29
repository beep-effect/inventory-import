/**
 * Both forms of a repository operation keep the same file and process scope.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"

import { Repo, toolDisplay } from "../src/Repo.service.ts"
import { inTree } from "./support/tree.ts"

describe("repository operation call forms", () => {
  it.effect("keeps the acted-on path first and resolves it from the supplied folder", () =>
    pipe(
      {},
      inTree(
        Effect.gen(function* () {
          const repo = yield* Repo
          const folder = repo.join(repo.root, "docs")
          const file = repo.join(folder, "note.txt")
          yield* repo.write(file, "first")
          expect(repo.relative(file, folder)).toBe("note.txt")
          expect(pipe(file, repo.relative(folder))).toBe("note.txt")
          yield* pipe(file, repo.write("second"))
          const text = yield* repo.text(file)
          expect(text).toBe("second")
        })
      )
    )
  )

  it.effect("starts the same tool with optional settings in either form", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const direct = yield* repo.run("git", ["--version"])
        const piped = yield* pipe("git", repo.run(["--version"]))
        const stdin = "repository input\n"
        const cwd = repo.join(repo.root, "tools")
        yield* repo.write(repo.join(cwd, "README.md"), "fixture")
        const options = { cwd, stdin, env: { REPO_CLI_TEST_VALUE: "from the caller" } }
        const args = ["-c", 'printf "%s\\n" "$PWD" "$REPO_CLI_TEST_VALUE"; cat']
        const configured = yield* repo.run("sh", args, options)
        const pipedConfigured = yield* pipe("sh", repo.run(args, options))
        const expected = `${cwd}\nfrom the caller\n${stdin}`
        expect(direct.code).toBe(0)
        expect(piped.stdout).toBe(direct.stdout)
        expect(configured.code).toBe(0)
        expect(configured.stdout).toBe(expected)
        expect(pipedConfigured.code).toBe(0)
        expect(pipedConfigured.stdout).toBe(expected)
      })
    )
  )
})

it("projects the exit code and both streams in display order", () => {
  expect(toolDisplay({ code: 3, stdout: "  one", stderr: "two  " })).toEqual({ code: 3, output: "one\ntwo" })
  expect(toolDisplay({ code: 0, stdout: " one ", stderr: "" })).toEqual({ code: 0, output: "one" })
  expect(toolDisplay({ code: 0, stdout: "", stderr: " two " })).toEqual({ code: 0, output: "two" })
  expect(toolDisplay({ code: 0, stdout: "", stderr: "" })).toEqual({ code: 0, output: "" })
})
