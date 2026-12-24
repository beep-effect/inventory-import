import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  LockfileFinding,
  changedLines,
  depsLockfile,
  fileTargets,
  lockfileScratch
} from "../src/commands/Deps/DepsLockfile.task.ts"
import { inTree, json, printed } from "./support/tree.ts"

// Two workspaces with no dependency outside them, so bun resolves them offline with an empty cache: the case that
// reached main (5183962b), where one workspace's package.json gained a `workspace:*` dependency and bun.lock did not.
const kernel = json({ name: "@x/kernel", version: "0.0.0" })
const app = (deps: Record<string, string>) => json({ name: "@x/app", version: "0.0.0", devDependencies: deps })

const run = (addDependency: boolean) =>
  inTree(
    {
      "packages/patches/test/doc-examples/empty.txt": "",
      "packages/kernel/package.json": kernel,
      "packages/app/package.json": app({})
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const made = yield* repo.run("bun", ["install", "--lockfile-only", "--offline"], { cwd: repo.root })
      expect(made.code).toBe(0)
      if (addDependency)
        yield* repo.write(repo.join(repo.root, "packages/app/package.json"), app({ "@x/kernel": "workspace:*" }))
      const before = yield* repo.text(repo.join(repo.root, "bun.lock"))
      const frozen = yield* repo.run("bun", ["install", "--lockfile-only", "--frozen-lockfile", "--offline"], {
        cwd: repo.root
      })
      const report = yield* Effect.map(depsLockfile(), render(LockfileFinding.lockfileSentence))
      const after = yield* repo.text(repo.join(repo.root, "bun.lock"))
      const scratchLeft = yield* repo.exists(repo.join(repo.root, lockfileScratch))
      return { report, frozen: frozen.code, untouched: before === after, scratchLeft }
    })
  )

describe("deps lockfile", () => {
  it.effect(
    "passes when bun.lock holds what every package.json asks for, and writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* run(false)
      expect(printed(result.report)).toEqual([
        "out: lockfile:check  bun.lock holds what the 3 package.json files ask for: bun install changes nothing"
      ])
      expect(result.report.failed).toBe(false)
      expect(result.untouched).toBe(true)
      expect(result.scratchLeft).toBe(false)
    })
  )

  it.effect(
    "fails on a workspace dependency bun.lock lacks, which --frozen-lockfile lets through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* run(true)
      // bun's own check accepts it: the reason this command exists. When this starts failing, bun sees it itself, and
      // `lockfile:check` can go back to `--frozen-lockfile`.
      // decision: 2026-11-29-lockfile-check-resolves-not-frozen
      expect(result.frozen).toBe(0)
      expect(result.report.failed).toBe(true)
      const said = printed(result.report)[0] ?? ""
      expect(said).toContain("err: lockfile:check  bun.lock is behind the package.json files")
      expect(said).toContain('+        "@x/kernel": "workspace:*",')
      expect(said).toContain("Run `bun install` and commit bun.lock.")
      expect(result.untouched).toBe(true)
      expect(result.scratchLeft).toBe(false)
    })
  )
})

describe("the files a lockfile is resolved from", () => {
  it("names every file: dependency from the root, and nothing else", () => {
    const join = (...segments: ReadonlyArray<string>) => A.join(segments, "/")
    expect(fileTargets({ a: "file:vendor/a.tgz", b: "catalog:", c: "workspace:*", d: 4 }, "packages/x", join)).toEqual([
      "packages/x/vendor/a.tgz"
    ])
  })

  it("keeps a diff's changed lines and its hunk headers, not its file headers", () => {
    expect(
      changedLines(
        A.join(
          [
            "diff --git a/x b/x",
            "--- a/bun.lock",
            "+++ b/bun.lock",
            "@@ -1,0 +2 @@",
            '+  "a": "1",',
            "-  gone",
            " same"
          ],
          "\n"
        )
      )
    ).toEqual(["@@ -1,0 +2 @@", '+  "a": "1",', "-  gone"])
  })
})
