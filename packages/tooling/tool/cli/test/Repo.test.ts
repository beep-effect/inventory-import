/**
 * Both forms of a repository operation keep the same file and process scope.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as R from "effect/Record"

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
        const options = { cwd, stdin, env: R.singleton("REPO_CLI_TEST_VALUE", "from the caller") }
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

describe("whether a path exists", () => {
  it.effect("is true for a file there and false for one not there", () =>
    inTree(
      { "docs/note.txt": "here" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const there = yield* repo.exists(repo.join(repo.root, "docs/note.txt"))
        const notThere = yield* repo.exists(repo.join(repo.root, "docs/other.txt"))
        expect([there, notThere]).toEqual([true, false])
      })
    )
  )

  it.effect("fails, naming the path, when the check itself fails, and never answers false", () =>
    inTree(
      { "locked/inner.txt": "here" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const locked = repo.join(repo.root, "locked")
        const inner = repo.join(locked, "inner.txt")
        // A folder that cannot be searched: whether inner.txt is in it cannot be known, so it is not taken as absent.
        yield* fs.chmod(locked, 0o000)
        const error = yield* repo
          .exists(inner)
          .pipe(
            Effect.flip,
            Effect.ensuring(fs.chmod(locked, 0o755).pipe(Effect.ignore({ log: "Debug", message: "unlock" })))
          )
        expect(error.path).toBe("./locked/inner.txt")
        expect(error.message).toContain("./locked/inner.txt could not be checked for:")
        expect(error.message).not.toContain(repo.root)
        expect(error.message).toContain("PermissionDenied")
      })
    )
  )
})
