/**
 * The push guard of the PreToolUse hook: which pushes it refuses and which run without asking, the folder it reads a
 * push in, the branch and tags it asks git for, the pre-push step's kept refs, and `hook bash` refusing a bare
 * `git push` from a real checkout of `main` and a tag pushed by its bare name.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"

import { Repo } from "../src/Repo.service.ts"
import type { TagQuery } from "../src/commands/Pr/CheckedOut.service.ts"
import { CheckedOut } from "../src/commands/Pr/CheckedOut.service.ts"
import { pushHookOutput } from "../src/commands/Pr/PrHook.task.ts"
import {
  keptRowsRefusal,
  needsBranch,
  pushRefusal,
  pushesOf,
  tagCandidates,
  withTags
} from "../src/commands/Pr/PushHook.rules.ts"
import { inTree, json } from "./support/tree.ts"

const HOME = O.some("/home/someone")
const CWD = O.some("/work/repo")

/** The refusal for a command whose pushes run on `branch`. */
const refusalOn = (branch: O.Option<string>) => (command: string) =>
  A.head(
    A.filterMap(
      pushesOf(command, { cwd: CWD, home: HOME }),
      Filter.fromPredicateOption((push) => pushRefusal(push, branch))
    )
  )

const onFeature = refusalOn(O.some("feat/x"))
const onMain = refusalOn(O.some("main"))

describe("what the push guard refuses", () => {
  it.each([
    "git push --force",
    "git push -f origin feat/x",
    "git push -uf origin feat/x",
    "git push --force-with-lease origin feat/x",
    "git push --force-with-lease=feat/x:abc origin feat/x",
    "git push origin +feat/x",
    "git push --mirror origin",
    "git push --all origin",
    "git push --tags",
    "git push origin --follow-tags",
    "git push origin main",
    "git push origin feat/x:main",
    "git push origin HEAD:main",
    "git push origin HEAD:refs/heads/main",
    "git push origin refs/heads/main",
    "git push origin :main",
    "git push origin --delete main",
    "git push -d origin release/0.7",
    "git push origin release/0.7",
    "git push --atomic origin release/0.7 v0.7.0",
    "git push origin v0.7.0",
    "git push origin refs/tags/anything",
    "git -C /elsewhere push origin main",
    "git -c push.default=current push origin main",
    "/usr/bin/git push origin main",
    "cd /work/repo && git add -A && git commit -m x && git push origin main",
    "git commit -m 'fix: x'; git push origin main",
    "echo $(git push origin main)"
  ])("refuses %s", (command) => {
    expect(O.isSome(onFeature(command))).toBe(true)
  })

  it.each(["git push", "git push origin", "git push -u origin HEAD", "git push origin @"])(
    "refuses %s from a checkout of main",
    (command) => {
      expect(O.isSome(onMain(command))).toBe(true)
    }
  )

  it.each([
    "git push",
    "git push -u origin feat/x",
    "git push origin HEAD",
    "git push --set-upstream origin feat/x",
    "git push origin feat/x:feat/x",
    "git push origin --delete feat/old",
    "git push -o ci.skip origin feat/x",
    "git push --repo origin feat/x",
    "git push origin feat/main-screen",
    "git push origin feat/v2",
    "git push --dry-run origin feat/x",
    'git commit -m "docs: never git push origin main"',
    "echo 'git push --force'",
    "rg 'git push origin main' docs",
    "git log --oneline -1 && git status",
    "git stash push -u -m tag"
  ])("lets %s through", (command) => {
    assertNone(onFeature(command))
  })

  it("refuses a push that names no destination when git cannot name the branch, and asks for it by name", () => {
    const unnamed = refusalOn(O.none())
    expect(O.getOrThrow(unnamed("git push"))).toContain("Name the branch: `git push origin <branch>`")
    expect(O.isSome(unnamed('cd "$W" && git push origin HEAD'))).toBe(true)
    assertNone(unnamed("git push -u origin feat/x"))
  })
})

describe("what the push guard says", () => {
  it("names what it refused, the rule, and the push to write instead", () => {
    const refusal = O.getOrThrow(onFeature("git push origin main"))
    expect(Str.startsWith("Refused: a push to `main`. CLAUDE.md: never push to `main`")(refusal)).toBe(true)
    expect(Str.includes("`git push -u origin <branch>`")(refusal)).toBe(true)
  })

  it("says when the push is the checked-out branch, a deletion, a force or a tag", () => {
    expect(O.getOrThrow(onMain("git push"))).toContain("a push to the checked-out branch, `main`")
    expect(O.getOrThrow(onFeature("git push origin :release/0.7"))).toContain(
      "a deletion of the release branch `release/0.7`"
    )
    expect(O.getOrThrow(onFeature("git push origin +feat/x"))).toContain("a force push (`+feat/x`)")
    expect(O.getOrThrow(onFeature("git push origin v0.7.0"))).toContain("a push to the tag `v0.7.0`")
  })
})

describe("a tag pushed by its bare name", () => {
  const push = (command: string) => O.getOrThrow(A.head(pushesOf(command, { cwd: CWD, home: HOME })))

  it("asks git about each bare refspec source, and nothing qualified", () => {
    expect(tagCandidates(push("git push origin nightly HEAD:feat/x +rc1:rc1"))).toEqual(["nightly", "rc1"])
    expect(tagCandidates(push("git push origin refs/heads/feat/x HEAD @"))).toEqual([])
    expect(tagCandidates(push("git push -o ci.skip origin"))).toEqual([])
  })

  it("reads a bare name that is a tag as that tag, and refuses it whatever its name", () => {
    const read = (command: string) => pushRefusal(withTags(push(command), ["nightly"]), O.some("feat/x"))
    expect(O.getOrThrow(read("git push --dry-run origin nightly"))).toContain("a push to the tag `nightly`")
    expect(O.getOrThrow(read("git push origin nightly:later"))).toContain("a push to the tag `later`")
    expect(O.getOrThrow(read("git push origin +nightly"))).toContain("a force push")
    assertNone(read("git push origin feat/x"))
    assertNone(read("git push -o nightly origin feat/x"))
  })

  it("leaves the remote and option values alone", () => {
    expect(withTags(push("git push -o nightly origin nightly"), ["nightly", "origin"]).args).toEqual([
      "-o",
      "nightly",
      "origin",
      "refs/tags/nightly"
    ])
  })
})

describe("what the pre-push step refuses", () => {
  const sha = Str.repeat("1", 40)
  const zero = Str.repeat("0", 40)

  it.each([
    ["refs/heads/main", "a push to `main`"],
    ["refs/heads/release/test", "a push to the release branch `release/test`"],
    ["refs/tags/standing-authority-disposable-tag", "a push to the tag `standing-authority-disposable-tag`"],
    ["refs/tags/v0.7.0", "a push to the tag `v0.7.0`"]
  ])("refuses %s", (destination, said) => {
    expect(O.getOrThrow(keptRowsRefusal([{ head: sha, destination }]))).toContain(`Refused: ${said}.`)
  })

  it("refuses a deletion of a kept ref and names BEEP_KEPT_PUSH for Benjamin's own push", () => {
    const refusal = O.getOrThrow(keptRowsRefusal([{ head: zero, destination: "refs/heads/release/0.7" }]))
    expect(refusal).toContain("a deletion of the release branch `release/0.7`")
    expect(refusal).toContain("BEEP_KEPT_PUSH=1")
  })

  it("lets feature branches through", () => {
    assertNone(
      keptRowsRefusal([
        { head: sha, destination: "refs/heads/feat/x" },
        { head: zero, destination: "refs/heads/feat/old" },
        { head: sha, destination: "refs/heads/feat/v2" }
      ])
    )
  })
})

describe("the folder a push is read in", () => {
  const directoryOf = (command: string) => A.map(pushesOf(command, { cwd: CWD, home: HOME }), (push) => push.directory)

  it("starts in the payload's folder and follows cd and git -C", () => {
    expect(directoryOf("git push")).toEqual([O.some("/work/repo")])
    expect(directoryOf("cd /other && git push")).toEqual([O.some("/other")])
    expect(directoryOf("cd sub && git push")).toEqual([O.some("/work/repo/sub")])
    expect(directoryOf("cd ~/x && git push")).toEqual([O.some("/home/someone/x")])
    expect(directoryOf("cd && git push")).toEqual([O.some("/home/someone")])
    expect(directoryOf("git -C /other push")).toEqual([O.some("/other")])
    expect(directoryOf("cd /other; git -C sub push")).toEqual([O.some("/other/sub")])
  })

  it("does not know the folder after a cd into a variable or back", () => {
    expect(directoryOf('cd "$W" && git push')).toEqual([O.none()])
    expect(directoryOf("cd - && git push")).toEqual([O.none()])
  })

  it("asks for the branch only when a push names no destination", () => {
    const needs = (command: string) => A.map(pushesOf(command, { cwd: CWD, home: HOME }), needsBranch)
    expect(needs("git push")).toEqual([true])
    expect(needs("git push origin")).toEqual([true])
    expect(needs("git push origin HEAD")).toEqual([true])
    expect(needs("git push -u origin feat/x")).toEqual([false])
  })
})

const payload: {
  (cwd: string): (command: string) => string
  (command: string, cwd: string): string
} = dual(2, (command: string, cwd: string): string => json({ tool_name: "Bash", tool_input: { command }, cwd }))

describe("the push guard program", () => {
  it.effect(
    "asks for the branch in the push's folder and refuses a push of main",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asked = yield* Ref.make(A.empty<string>())
      const checkedOut = CheckedOut.of({
        branchIn: Effect.fn("test.branchIn")(function* (directory: string): Effect.fn.Return<O.Option<string>> {
          yield* Ref.update(asked, A.append(directory))
          return directory === "/main-checkout" ? O.some("main") : O.some("feat/x")
        }),
        tagsIn: Effect.fn("test.tagsIn")(function* ({ names }: TagQuery): Effect.fn.Return<ReadonlyArray<string>> {
          return A.filter(names, (name) => name === "nightly")
        })
      })
      const run = (stdin: string) => pushHookOutput(stdin, HOME).pipe(Effect.provideService(CheckedOut, checkedOut))
      const onMain = yield* run(payload("git push", "/main-checkout"))
      const elsewhere = yield* run(payload("cd /worktree && git push", "/main-checkout"))
      const named = yield* run(payload("git push -u origin feat/x", "/main-checkout"))
      const tag = yield* run(payload("git push --dry-run origin nightly", "/worktree"))
      expect(O.getOrThrow(tag)).toContain("a push to the tag `nightly`")
      expect(O.isSome(onMain)).toBe(true)
      assertNone(elsewhere)
      assertNone(named)
      const folders = yield* Ref.get(asked)
      expect(folders).toEqual(["/main-checkout", "/worktree"])
    })
  )
})

const BIN = new URL("../src/bin.main.ts", import.meta.url).pathname

describe("hook bash, on a real checkout", () => {
  it.effect(
    "refuses a bare git push from a checkout of main and lets a branch's push through",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q", "-b", "main", repo.root])
          const bare = yield* repo.run("bun", [BIN, "hook", "bash"], { stdin: payload("git push", repo.root) })
          const named = yield* repo.run("bun", [BIN, "hook", "bash"], {
            stdin: payload("git push -u origin feat/x", repo.root)
          })
          yield* repo.run("git", ["-C", repo.root, "switch", "-q", "-c", "feat/x"])
          const onBranch = yield* repo.run("bun", [BIN, "hook", "bash"], { stdin: payload("git push", repo.root) })
          expect(bare.code).toBe(2)
          expect(Str.includes("Refused: a push to the checked-out branch, `main`.")(bare.stderr)).toBe(true)
          expect([named.code, named.stderr]).toEqual([0, ""])
          expect([onBranch.code, onBranch.stderr]).toEqual([0, ""])
          yield* repo.run("git", [
            "-C",
            repo.root,
            "-c",
            "user.name=t",
            "-c",
            "user.email=t@example.com",
            "commit",
            "-q",
            "--allow-empty",
            "-m",
            "x"
          ])
          yield* repo.run("git", ["-C", repo.root, "tag", "nightly"])
          const tag = yield* repo.run("bun", [BIN, "hook", "bash"], {
            stdin: payload("git push --dry-run origin nightly", repo.root)
          })
          expect(tag.code).toBe(2)
          expect(Str.includes("Refused: a push to the tag `nightly`.")(tag.stderr)).toBe(true)
        })
      ),
    { timeout: 30_000 }
  )
})
