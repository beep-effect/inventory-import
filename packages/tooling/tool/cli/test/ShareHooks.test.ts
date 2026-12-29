/**
 * Install and refresh shared hook programs in disposable clones. Only the
 * scheduler and launcher installer are simulated. Git fetches from the fixture itself.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"

import { RepoError } from "../src/Cli.errors.ts"
import { given } from "../src/Groups.command.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { conflictsInstallCommand } from "../src/commands/Conflicts/Conflicts.command.ts"
import { installDriver } from "../src/commands/Conflicts/Driver.task.ts"
import { within } from "../src/commands/Hook/Hook.task.ts"
import { sharedSources } from "../src/commands/Hook/LatestEdit.task.ts"
import { installSharedHooks, shareHooks } from "../src/commands/Hook/ShareHooks.task.ts"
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
const unavailable = Effect.succeed(toolAnswer({ code: 1, stderr: "unavailable", stdout: "", bytes: new Uint8Array() }))

layer(Digest.layerWebCrypto)("shared hook programs", (it) => {
  it.effect("selects the same detached copy from a linked checkout and advances only that copy", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const caller = repo.join(repo.root, ".claude/worktrees/another")
        yield* repo.run("git", ["remote", "add", "origin", repo.root])
        yield* repo.run("git", ["worktree", "add", "--detach", caller, "HEAD"])
        const callerRepo = Repo.layer({ cwd: caller }).pipe(Layer.provide(Digest.layerWebCrypto))
        const fromCaller = refresh.pipe(within(callerRepo))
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

  it.effect("still refreshes when the hook file cannot be built, and says so", () =>
    inGitTree(
      { ...tree, [`${cli}/src/commands/Hook/Quick.main.ts`]: "// the entry\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["remote", "add", "origin", repo.root])
        const broken = repoRunLayer((tool, args, options) =>
          A.contains(args, "build") ? unavailable : repo.run(tool, args, options)
        )
        const said = yield* refresh.pipe(given(broken))
        expect(said).toContain("Refreshed once")
        expect(said).toContain("Did not build the hook file")
        expect(said).toContain("unavailable")
        const selected = yield* sharedSources()
        assertSome(selected, repo.join(repo.root, ".claude/worktrees/beep-edit-runtime", cli, "src"))
        const built = yield* repo.exists(repo.join(repo.root, ".git/beep/hook-quick.js"))
        expect(built).toBe(false)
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

  const canonical = "https://github.com/beep-effect/inventory-import.git"
  const tracking = "refs/remotes/origin/main"

  it.effect("reuses an active clone-specific timer without replacing a user edit", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["remote", "add", "origin", repo.root])
        const home = repo.join(repo.root, "test home")
        const enabled: Array<string> = []
        const runner = repoRunLayer((tool, args, options) => {
          if (!A.contains(args, "systemctl")) return repo.run(tool, args, options)
          if (A.contains(args, "is-enabled") && A.isReadonlyArrayEmpty(enabled)) return unavailable
          if (A.contains(args, "enable")) enabled.push(...A.takeRight(args, 1))
          return success
        })
        const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({ HOME: home }))
        const setup = shareHooks({ once: false }).pipe(within(settings))
        const install = setup.pipe(given(runner))
        const serviceManager = repoRunLayer((tool, args, options) =>
          A.contains(args, "systemctl") ? unavailable : repo.run(tool, args, options)
        )
        const failure = yield* setup.pipe(given(serviceManager), Effect.flip)
        expect(failure.message).toContain("unavailable")
        const disabled = yield* repo.run("git", ["config", "--local", "--get", "beep.editHookRoot"])
        expect(disabled.code).toBe(1)
        yield* repo.run("git", ["remote", "set-url", "origin", canonical])
        const prepare = Command.runWith(conflictsInstallCommand, { version: "0.0.0" })
        const automatic = prepare(["--share-hooks"]).pipe(within(settings), given(runner))
        yield* automatic
        yield* automatic
        const selected = yield* sharedSources()
        assertSome(selected, repo.join(repo.root, ".claude/worktrees/beep-edit-runtime", cli, "src"))
        yield* repo.run("git", ["remote", "set-url", "origin", repo.root])
        yield* install
        const timer = A.getUnsafe(enabled, 0)
        expect(enabled).toEqual([timer])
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

  it.effect("adds the build step to a service installed before it, and leaves that service as it was", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["remote", "add", "origin", repo.root])
        const home = repo.join(repo.root, "test home")
        const calls: Array<string> = []
        const at = (bun: string) =>
          repoRunLayer((tool, args, options) => {
            if (A.contains(args, "systemctl")) {
              calls.push(
                A.lastNonEmpty(["", ...A.filter(args, (word) => word === "daemon-reload" || word === "enable")])
              )
              return success
            }
            if (A.contains(args, "process.execPath"))
              return Effect.succeed(toolAnswer({ code: 0, stderr: "", stdout: `${bun}\n`, bytes: new Uint8Array() }))
            return repo.run(tool, args, options)
          })
        const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({ HOME: home }))
        const share = (bun: string) => shareHooks({ once: false }).pipe(within(settings), given(at(bun)))
        const reloads = () => A.filter(calls, Str.isNonEmpty)
        yield* share("/opt/one/bin/bun")
        expect(reloads()).toEqual([])
        const folder = repo.join(home, ".config/systemd/user")
        const listed = yield* repo.run("ls", [folder])
        const service = A.findFirst(Str.split("\n")(listed.stdout), Str.endsWith(".service"))
        const name = yield* Effect.fromOption(service).pipe(Effect.orDie)
        const before = yield* repo.text(repo.join(folder, name))

        const step = `${cli}/systemd/${unit}.build.conf`
        const template = yield* repo.text(new URL(`../systemd/${unit}.build.conf`, import.meta.url).pathname)
        yield* repo.write(repo.join(repo.root, step), template)
        yield* repo.run("git", ["add", step])
        yield* repo.run("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-qm", "step"])
        yield* repo.run("git", ["branch", "-f", "main", "HEAD"])
        const added = repo.join(folder, `${name}.d`, "build.conf")
        yield* share("/opt/one/bin/bun")
        yield* share("/opt/one/bin/bun")
        expect(reloads()).toEqual(["daemon-reload"])
        const first = yield* repo.text(added)
        expect(first).toContain('"PATH=/opt/one/bin:/usr/bin:/bin" bun ')
        expect(first).toContain("hook build --moved")

        yield* share("/opt/two/bin/bun")
        expect(reloads()).toEqual(["daemon-reload", "daemon-reload"])
        const second = yield* repo.text(added)
        expect(second).toContain("PATH=/opt/two/bin:")
        const after = yield* repo.text(repo.join(folder, name))
        expect(after).toBe(before)
      })
    )
  )

  it.effect("refreshes from the local tracking ref on each install without a user manager or a fetch", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["remote", "add", "origin", canonical])
        const runner = repoRunLayer((tool, args, options) => {
          if (A.contains(args, "fetch"))
            return Effect.die(
              RepoError.make({ path: "git fetch", message: "Installation must use the local tracking ref" })
            )
          if (A.contains(args, "systemctl")) return unavailable
          return repo.run(tool, args, options)
        })
        const install = installSharedHooks.pipe(
          within(ConfigProvider.layer(ConfigProvider.fromUnknown({}))),
          given(runner)
        )
        yield* install
        const absent = yield* sharedSources()
        assertNone(absent)
        yield* repo.run("git", ["update-ref", tracking, "HEAD"])
        yield* install
        const root = repo.join(repo.root, ".claude/worktrees/beep-edit-runtime")
        const selected = yield* sharedSources()
        assertSome(selected, repo.join(root, cli, "src"))
        yield* repo.write(repo.join(repo.root, loader), "next\n")
        yield* committed("advance the local tracking ref")
        yield* repo.run("git", ["update-ref", tracking, "HEAD"])
        yield* install
        const updated = yield* repo.text(repo.join(root, loader))
        expect(updated).toBe("next\n")
        yield* repo.write(repo.join(root, loader), "private\n")
        yield* install
        const kept = yield* repo.text(repo.join(root, loader))
        expect(kept).toBe("private\n")
      })
    )
  )

  it.effect("leaves forks, CI and opted-out clones alone", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["remote", "add", "origin", repo.root])
        yield* repo.run("git", ["update-ref", tracking, "HEAD"])
        const runner = repoRunLayer((tool, args, options) => {
          if (A.contains(args, "systemctl") || A.contains(args, "fetch"))
            return Effect.die(
              RepoError.make({ path: "hook setup", message: "An excluded clone attempted automatic setup" })
            )
          return repo.run(tool, args, options)
        })
        const install = installSharedHooks.pipe(given(runner))
        const local = install.pipe(within(ConfigProvider.layer(ConfigProvider.fromUnknown({}))))
        yield* local
        yield* repo.run("git", ["remote", "set-url", "origin", canonical])
        yield* install.pipe(within(ConfigProvider.layer(ConfigProvider.fromUnknown({ CI: "true" }))))
        yield* repo.run("git", ["config", "--local", "beep.autoShareHooks", "false"])
        yield* local
        const selected = yield* repo.run("git", ["config", "--local", "--get", "beep.editHookRoot"])
        expect(selected.code).toBe(1)
        const created = yield* repo.exists(repo.join(repo.root, ".claude/worktrees/beep-edit-runtime"))
        expect(created).toBe(false)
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
})
