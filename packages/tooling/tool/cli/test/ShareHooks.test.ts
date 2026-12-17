/**
 * Install and refresh shared hook programs in disposable clones. Only the
 * scheduler and launcher installer are simulated. Git fetches from the fixture itself.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { given } from "../src/Groups.command.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { installDriver } from "../src/commands/Conflicts/Driver.task.ts"
import { within } from "../src/commands/Hook/Hook.task.ts"
import { sharedSources } from "../src/commands/Hook/LatestEdit.task.ts"
import { shareHooks } from "../src/commands/Hook/ShareHooks.task.ts"
import { committed, inGitTree, repoRunLayer } from "./support/tree.ts"

const cli = "packages/tooling/tool/cli"
const loader = `${cli}/src/commands/Hook/LatestHook.task.ts`
const unit = "inventory-import-edit-hook"
const tree = {
  ".gitignore": "/.claude/worktrees/\n",
  [loader]: "initial\n",
  [`${cli}/systemd/${unit}.service`]: `EnvironmentFile=%h/.config/${unit}.env\n`,
  [`${cli}/systemd/${unit}.timer`]: "OnUnitInactiveSec=5min\n"
}
const refresh = shareHooks({ once: true })
const success = Effect.succeed(toolAnswer({ code: 0, stderr: "", stdout: "", bytes: new Uint8Array() }))

it.effect("selects the same detached copy from a linked checkout and advances only that copy", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const caller = repo.join(repo.root, ".claude/worktrees/another")
      yield* repo.run("git", ["remote", "add", "origin", repo.root])
      yield* repo.run("git", ["worktree", "add", "--detach", caller, "HEAD"])
      const fromCaller = refresh.pipe(within(Repo.layer({ cwd: caller })), Effect.provide(Digest.layerWebCrypto))
      yield* fromCaller
      const root = repo.join(repo.root, ".claude/worktrees/beep-edit-runtime")
      const selected = yield* sharedSources()
      assertSome(selected, repo.join(root, cli, "src"))
      const branch = yield* repo.run("git", ["-C", root, "symbolic-ref", "-q", "HEAD"])
      expect(branch.code).toBe(1)
      yield* repo.write(repo.join(repo.root, loader), "merged\n")
      yield* committed("advance the fixture")
      yield* repo.run("git", ["branch", "-f", "main", "HEAD"])
      yield* fromCaller
      const updated = yield* repo.text(repo.join(root, loader))
      const untouched = yield* repo.text(repo.join(caller, loader))
      expect(updated).toBe("merged\n")
      expect(untouched).toBe("initial\n")
      yield* repo.write(repo.join(root, loader), "local\n")
      const refused = yield* Effect.flip(refresh)
      expect(refused.message).toContain("detached and clean")
      const kept = yield* repo.text(repo.join(root, loader))
      expect(kept).toBe("local\n")
    })
  )
)

it.effect("refuses an unrelated worktree or a different existing selection", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.run("git", ["remote", "add", "origin", repo.root])
      const root = repo.join(repo.root, ".claude/worktrees/beep-edit-runtime")
      yield* repo.run("git", ["worktree", "add", "--detach", root, "HEAD"])
      const unreserved = yield* Effect.flip(refresh)
      expect(unreserved.message).toContain("not reserved")
      yield* repo.run("git", ["config", "--local", "beep.editHookRoot", "elsewhere"])
      const other = yield* Effect.flip(refresh)
      expect(other.message).toContain("existing hook selection")
      const choice = yield* repo.run("git", ["config", "--local", "--get", "beep.editHookRoot"])
      expect(Str.trim(choice.stdout)).toBe("elsewhere")
    })
  )
)

it.effect("installs a clone-specific timer twice without replacing a user edit", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.run("git", ["remote", "add", "origin", repo.root])
      const home = repo.join(repo.root, "test home")
      const enabled: Array<string> = []
      const runner = repoRunLayer((tool, args, options) => {
        if (!A.contains(args, "systemctl")) return repo.run(tool, args, options)
        if (A.contains(args, "enable")) enabled.push(...A.takeRight(args, 1))
        return success
      })
      const install = shareHooks({ once: false }).pipe(
        given(runner),
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ HOME: home })))
      )
      const serviceManager = repoRunLayer((tool, args, options) =>
        A.contains(args, "systemctl")
          ? Effect.succeed(toolAnswer({ code: 1, stderr: "unavailable", stdout: "", bytes: new Uint8Array() }))
          : repo.run(tool, args, options)
      )
      const failure = yield* shareHooks({ once: false }).pipe(
        given(serviceManager),
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ HOME: home }))),
        Effect.flip
      )
      expect(failure.message).toContain("unavailable")
      const disabled = yield* repo.run("git", ["config", "--local", "--get", "beep.editHookRoot"])
      expect(disabled.code).toBe(1)
      yield* install
      yield* install
      const timer = A.getUnsafe(enabled, 0)
      expect(enabled).toEqual([timer, timer])
      expect(timer).toMatch(/^inventory-import-edit-hook-[a-f0-9]+\.timer$/)
      const name = Str.replace(timer, /\.timer$/, "")
      const service = repo.join(home, ".config/systemd/user", name + ".service")
      const body = yield* repo.text(service)
      expect(body).toContain(`EnvironmentFile=%h/.config/${name}.env`)
      const env = yield* repo.text(repo.join(home, ".config", name + ".env"))
      expect(env).toContain(`EDIT_ROOT="${repo.root}/.claude/worktrees/beep-edit-runtime"`)
      yield* repo.write(service, "custom\n")
      const refused = yield* Effect.flip(install)
      expect(refused.message).toContain("contents differ")
      const kept = yield* repo.text(service)
      expect(kept).toBe("custom\n")
    })
  )
)

it.effect("reinstalls only launchers without an active saved adapter", () =>
  inGitTree(
    { "lefthook.yml": "{}\n" },
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.run("git", ["config", "--local", "beep.editHookRoot", repo.root])
      const installs: Array<ReadonlyArray<string>> = []
      const runner = repoRunLayer((tool, args, options) => {
        if (tool !== "bun") return repo.run(tool, args, options)
        installs.push(args)
        return success
      })
      for (const name of ["pre-push", "pre-commit", "prepare-commit-msg"]) {
        yield* repo.write(repo.join(repo.root, ".git/hooks", name), "guarded\n")
        yield* repo.write(repo.join(repo.root, ".git/beep/hook-adapter/prepared", name), "guarded\n")
      }
      yield* installDriver().pipe(given(runner))
      expect(installs).toEqual([])
      yield* repo.write(repo.join(repo.root, ".git/hooks/pre-commit"), "regenerated\n")
      yield* installDriver().pipe(given(runner))
      expect(installs).toEqual([["run", "--silent", "lefthook", "install", "pre-commit"]])
    })
  )
)
