/**
 * Both forms of a repository operation keep the same file and process scope.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Digest from "effect/crypto/Digest"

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

  // A second name of the old file keeps its text only where the new text took the path in one move: written in place,
  // the file would be cut short first, and a reader at that moment would see a part.
  it.effect("replaces a file in one step, and leaves nothing of the text it moved", () =>
    inTree(
      { "docs/note.txt": "first" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const file = repo.join(repo.root, "docs/note.txt")
        const before = repo.join(repo.root, "before.txt")
        yield* fs.link(file, before)
        yield* repo.replace({ path: file, text: "second" })
        const texts = yield* Effect.forEach([before, file], repo.text, { concurrency: 1 })
        expect(texts).toEqual(["first", "second"])
        const made = repo.join(repo.root, "made/here/note.txt")
        yield* repo.replace({ path: made, text: "new" })
        const text = yield* repo.text(made)
        expect(text).toBe("new")
        // A path that is a folder takes no file: the failure names the path, and the text written for it goes.
        const refused = yield* repo.replace({ path: repo.join(repo.root, "docs"), text: "third" }).pipe(Effect.flip)
        expect(refused.path).toBe("./docs")
        const left = yield* repo.files(repo.join(repo.root, ".turbo"))
        expect(left).toEqual([])
      })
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

describe("a folder's entries", () => {
  // The folder is listed first and each name read after, so another process can remove a file or a folder in between.
  it.effect("leaves out a file and a folder removed while they are read, and keeps the rest", () =>
    inTree(
      { "made/gone.txt": "old", "made/kept.txt": "kept", "made/old/gone.txt": "old" },
      Effect.gen(function* () {
        const real = yield* FileSystem.FileSystem
        const { root, join } = yield* Repo
        const gone = join(root, "made/gone.txt")
        const old = join(root, "made/old")
        const racing = FileSystem.make({
          ...real,
          // The file goes once its folder is listed, and the folder once it is known to be there.
          readDirectory: (folder, options) =>
            folder === old
              ? Effect.andThen(real.remove(old, { recursive: true }), real.readDirectory(old, options))
              : Effect.tap(real.readDirectory(folder, options), () => real.remove(gone, { force: true }))
        })
        const built = yield* Layer.build(
          Repo.layer({ cwd: root }).pipe(
            Layer.provide(Digest.layerWebCrypto),
            Layer.provide(Layer.succeed(FileSystem.FileSystem, racing)),
            Layer.provide(NodeServices.layer)
          )
        )
        const found = yield* Context.get(built, Repo).files(join(root, "made"))
        expect(found).toEqual([join(root, "made/kept.txt")])
      })
    )
  )

  it.effect("fails, naming the link, on one whose target is missing: it is there, and what it is cannot be said", () =>
    inTree(
      { "docs/note.txt": "here" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        yield* fs.symlink(repo.join(repo.root, "docs/none.txt"), repo.join(repo.root, "docs/link.txt"))
        const error = yield* repo.entries(repo.join(repo.root, "docs")).pipe(Effect.flip)
        expect(error.path).toBe("./docs/link.txt")
      })
    )
  )
})
