import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import {
  LockfileStagedFinding,
  depsLockfileStaged,
  resolvesLockfile
} from "../src/commands/Deps/DepsLockfileStaged.task.ts"
import { inTree, json, onMain } from "./support/tree.ts"

// Two workspaces with no dependency outside them, so bun resolves them offline with an empty cache: the case that
// reached main, where one workspace's package.json gained a dependency and bun.lock did not.
const kernel = json({ name: "@x/kernel", version: "0.0.0" })
const app = (deps: Record<string, string>) => json({ name: "@x/app", version: "0.0.0", devDependencies: deps })
const tree = { "packages/kernel/package.json": kernel, "packages/app/package.json": app({}) }

/** The paths git has staged, in its order. */
const stagedPaths = Effect.fn("stagedPaths")(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["diff", "--cached", "--name-only"])
  return answer.stdout
})

/** A tree on `main` with a current bun.lock committed. */
const committedLockfile = Effect.fn("committedLockfile")(function* (): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const made = yield* repo.run("bun", ["install", "--lockfile-only", "--offline"], { cwd: repo.root })
  expect(made.code).toBe(0)
  yield* onMain()
})

describe("deps lockfile --staged", () => {
  it("reads a package.json anywhere, bun.lock and bunfig.toml as changing the lockfile, and nothing else", () => {
    expect(resolvesLockfile("package.json")).toBe(true)
    expect(resolvesLockfile("packages/app/package.json")).toBe(true)
    expect(resolvesLockfile("bun.lock")).toBe(true)
    expect(resolvesLockfile("bunfig.toml")).toBe(true)
    expect(resolvesLockfile("src/package.json.ts")).toBe(false)
    expect(resolvesLockfile("README.md")).toBe(false)
  })

  it.effect("adds bun.lock to the commit when a staged package.json asks for something it lacks", () =>
    inTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* committedLockfile()
        yield* repo.write(repo.join(repo.root, "packages/app/package.json"), app({ "@x/kernel": "workspace:*" }))
        yield* repo.run("git", ["add", "--", "packages/app/package.json"])
        const finding = yield* depsLockfileStaged()
        expect(finding).toEqual(LockfileStagedFinding.cases.Added.make({}))
        const staged = yield* stagedPaths()
        expect(staged).toBe("bun.lock\npackages/app/package.json\n")
        const lock = yield* repo.text(repo.join(repo.root, "bun.lock"))
        expect(lock).toContain('"@x/kernel": "workspace:*"')
      })
    )
  )

  it.effect("runs nothing when no package.json is staged", () =>
    inTree(
      { ...tree, "README.md": "one\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* committedLockfile()
        // The working tree's package.json asks for more, but it is not staged: the commit does not change it.
        yield* repo.write(repo.join(repo.root, "packages/app/package.json"), app({ "@x/kernel": "workspace:*" }))
        yield* repo.write(repo.join(repo.root, "README.md"), "two\n")
        yield* repo.run("git", ["add", "--", "README.md"])
        const finding = yield* depsLockfileStaged()
        expect(finding).toEqual(LockfileStagedFinding.cases.Untouched.make({}))
        const staged = yield* stagedPaths()
        expect(staged).toBe("README.md\n")
      })
    )
  )

  it.effect("says the lockfile is current when the staged package.json changes nothing bun.lock holds", () =>
    inTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* committedLockfile()
        yield* repo.write(
          repo.join(repo.root, "packages/kernel/package.json"),
          json({ name: "@x/kernel", version: "0.0.0", description: "The kernel" })
        )
        yield* repo.run("git", ["add", "--", "packages/kernel/package.json"])
        const finding = yield* depsLockfileStaged()
        expect(finding).toEqual(LockfileStagedFinding.cases.Current.make({}))
        const staged = yield* stagedPaths()
        expect(staged).toBe("packages/kernel/package.json\n")
      })
    )
  )

  it.effect("leaves a bun.lock with unstaged changes of its own alone", () =>
    inTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* committedLockfile()
        const lock = yield* repo.text(repo.join(repo.root, "bun.lock"))
        yield* repo.write(repo.join(repo.root, "bun.lock"), `${lock}\n`)
        yield* repo.write(repo.join(repo.root, "packages/app/package.json"), app({ "@x/kernel": "workspace:*" }))
        yield* repo.run("git", ["add", "--", "packages/app/package.json"])
        const finding = yield* depsLockfileStaged()
        expect(finding).toEqual(LockfileStagedFinding.cases.LeftAlone.make({}))
        const staged = yield* stagedPaths()
        expect(staged).toBe("packages/app/package.json\n")
        const kept = yield* repo.text(repo.join(repo.root, "bun.lock"))
        expect(kept).toBe(`${lock}\n`)
      })
    )
  )
})
