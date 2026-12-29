/**
 * Provision one detached copy of merged hooks per clone. The foreground hooks
 * keep their worktree and never wait for a network fetch.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { isolatedGit } from "../../internal/isolatedGit.ts"
import { pushOrigin } from "../Pr/Push.rules.ts"
import { buildQuick } from "./BuildQuick.task.ts"

const source = "refs/remotes/origin/main"
const key = "beep.editHookRoot"
const unit = "inventory-import-edit-hook"
const cli = "packages/tooling/tool/cli"
const buildStep = `${unit}.build.conf`

const run = Effect.fn("ShareHooks.run")(function* (input: {
  readonly tool: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const result = yield* isolatedGit(repo).run(input.tool, input.args, { stdin: "" })
  if (result.code !== 0)
    return yield* RepoError.make({
      path: input.tool,
      message: `${input.tool} ${A.join(input.args, " ")} failed. ${Str.trim(result.stderr)}`
    })
  return Str.trim(result.stdout)
})

const git = (...args: ReadonlyArray<string>) => run({ tool: "git", args: ["-c", "core.hooksPath=/dev/null", ...args] })

const checkSetting = Effect.fn("ShareHooks.checkSetting")(function* (
  root: string
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const read = yield* isolatedGit(repo).run("git", ["config", "--local", "--get-all", key])
  if (read.code === 1) return
  if (read.code !== 0 || Str.trim(read.stdout) !== root)
    return yield* RepoError.make({
      path: key,
      message: `Check git config --local --get-all ${key}. Refusing to replace an existing hook selection.`
    })
})

const lockReason = "Shared edit hook"

const checkLock = Effect.fn("ShareHooks.checkLock")(function* (dir: string): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const file = repo.join(dir, "locked")
  const reason = (yield* repo.exists(file)) ? yield* repo.text(file) : ""
  if (
    !A.contains(
      [lockReason, "Dedicated edit hook source, refreshed by inventory-import-edit-hook.timer"],
      Str.trim(reason)
    )
  )
    return yield* RepoError.make({
      path: dir,
      message: "The worktree at the hook destination is not reserved for shared hooks."
    })
})

const inspect = Effect.fn("ShareHooks.inspect")(function* (input: {
  readonly root: string
  readonly common: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const { root, common } = input
  const repo = yield* Repo
  const there = (...args: ReadonlyArray<string>) => git("-C", root, ...args)
  const top = yield* there("rev-parse", "--show-toplevel")
  const shared = yield* there("rev-parse", "--path-format=absolute", "--git-common-dir")
  if (top !== root || shared !== common)
    return yield* RepoError.make({ path: root, message: `${root} must be a dedicated worktree of this clone.` })
  const dir = yield* there("rev-parse", "--absolute-git-dir")
  yield* checkLock(dir)
  const head = repo.join(dir, "HEAD")
  const ref = yield* repo.text(head)
  const changes = yield* there("status", "--porcelain")
  if (Str.startsWith(ref, "ref:") || Str.isNonEmpty(changes))
    return yield* RepoError.make({ path: root, message: `Leave ${root} detached and clean before refreshing hooks.` })
  yield* there("merge-base", "--is-ancestor", "HEAD", source)
  return head
})

const checkout = Effect.fn("ShareHooks.checkout")(function* (input: {
  readonly fetch: boolean
}): Effect.fn.Return<{ readonly root: string; readonly head: string }, RepoError, Repo> {
  const repo = yield* Repo
  const common = yield* git("rev-parse", "--path-format=absolute", "--git-common-dir")
  if (repo.join(repo.dirname(common), ".git") !== common)
    return yield* RepoError.make({
      path: common,
      message: "Install shared hooks from a clone with a standard Git directory."
    })
  const root = repo.join(repo.dirname(common), ".claude/worktrees/beep-edit-runtime")
  yield* checkSetting(root)
  if (input.fetch)
    yield* git(
      "fetch",
      "--quiet",
      "--no-tags",
      "--no-write-fetch-head",
      "--no-auto-maintenance",
      "--no-recurse-submodules",
      "origin",
      `refs/heads/main:${source}`
    )
  yield* git("cat-file", "-e", `${source}:${cli}/src/commands/Hook/LatestHook.task.ts`)
  if (!(yield* repo.exists(root)))
    yield* git("worktree", "add", "--detach", "--lock", "--reason", lockReason, root, source)
  const head = yield* inspect({ root, common })
  yield* git("-C", root, "merge", "--quiet", "--ff-only", "--no-overwrite-ignore", source)
  return { root, head }
})

const writeNew = Effect.fn("ShareHooks.writeNew")(function* (input: {
  readonly file: string
  readonly content: string
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const { file, content } = input
  const repo = yield* Repo
  if (yield* repo.exists(file)) {
    const current = yield* repo.text(file)
    if (current !== content)
      return yield* RepoError.make({ path: file, message: `Inspect ${file} before installing. Its contents differ.` })
    return
  }
  const fs = yield* FileSystem.FileSystem
  yield* fs
    .makeDirectory(repo.dirname(file), { recursive: true })
    .pipe(
      Effect.andThen(fs.writeFileString(file, content, { flag: "wx", mode: 0o600 })),
      RepoError.mapWriteError({ path: file, root: repo.root })
    )
})

const systemctl = (...words: ReadonlyArray<string>) => run({ tool: "systemctl", args: ["--user", ...words] })
const userManager = systemctl("show", "--property=Version")

/**
 * Adds the build step to a refresh service, and answers whether anything was written. It is a drop-in of its own, so a
 * service installed before it stays as it is. The file is this command's, and is replaced when the Bun it names moved.
 */
const writeBuildStep = Effect.fn("ShareHooks.writeBuildStep")(function* (input: {
  readonly root: string
  readonly service: string
}): Effect.fn.Return<boolean, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const template = repo.join(input.root, cli, "systemd", buildStep)
  // A shared copy older than this step has no template, and no command for it to start.
  if (!(yield* repo.exists(template))) return false
  const bun = yield* run({ tool: "bun", args: ["-p", "process.execPath"] })
  if (/[\r\n"\\%$]/.test(bun))
    return yield* RepoError.make({ path: bun, message: "Install Bun under a path systemd reads as it is written." })
  const text = yield* repo.text(template)
  const content = Str.replaceAll(text, "@BUN_FOLDER@", repo.dirname(bun))
  const file = repo.join(`${input.service}.d`, "build.conf")
  if ((yield* repo.exists(file)) && (yield* repo.text(file)) === content) return false
  yield* repo.write(file, content)
  return true
})

const startTimer = Effect.fn("ShareHooks.startTimer")(function* (input: {
  readonly timer: string
  readonly changed: boolean
}): Effect.fn.Return<void, RepoError, Repo> {
  const { timer, changed } = input
  const running =
    (yield* Effect.isSuccess(systemctl("is-enabled", "--quiet", timer))) &&
    (yield* Effect.isSuccess(systemctl("is-active", "--quiet", timer)))
  if (running && !changed) return
  yield* systemctl("daemon-reload")
  if (running) return
  yield* systemctl("enable", "--now", timer)
})

const enableTimer = Effect.fn("ShareHooks.enableTimer")(function* (input: {
  readonly root: string
  readonly head: string
}): Effect.fn.Return<string, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const home = yield* Config.schema(S.NonEmptyString, "HOME").pipe(
    Effect.mapError(() => RepoError.make({ path: "HOME", message: "Set HOME before installing the user timer." }))
  )
  const { root, head } = input
  if (/[\r\n"\\]/.test(root + head))
    return yield* RepoError.make({
      path: root,
      message: "Use a checkout path without quotes, backslashes or newlines."
    })
  const folder = repo.join(home, ".config")
  const content = `EDIT_ROOT="${root}"\nEDIT_HEAD="${head}"\n`
  const legacy = repo.join(folder, unit + ".env")
  const digest = yield* repo.sha256(new TextEncoder().encode(root))
  const existing = (yield* repo.exists(legacy)) && (yield* repo.text(legacy)) === content
  const name = existing ? unit : `${unit}-${digest}`
  yield* writeNew({ file: repo.join(folder, name + ".env"), content })
  for (const extension of ["service", "timer"]) {
    const template = yield* repo.text(repo.join(root, cli, "systemd", `${unit}.${extension}`))
    const file = repo.join(folder, "systemd/user", `${name}.${extension}`)
    yield* writeNew({ file, content: Str.replace(template, unit + ".env", name + ".env") })
  }
  const timer = name + ".timer"
  const changed = yield* writeBuildStep({ root, service: repo.join(folder, "systemd/user", `${name}.service`) })
  yield* startTimer({ timer, changed })
  return timer
})

/**
 * Builds the prebuilt hook file from the refreshed copy and says what came of it. Without the file, or with an older
 * one, every hook runs the full command, so a failure here never fails the refresh.
 */
const quickBuilt = Effect.fn("ShareHooks.quickBuilt")(function* (
  root: string
): Effect.fn.Return<string, never, Repo | FileSystem.FileSystem | Digest.Digest> {
  const repo = yield* Repo
  return yield* buildQuick(repo.join(root, cli, "src")).pipe(
    Effect.map(O.match({ onNone: () => "", onSome: (file) => ` Built ${file}.` })),
    Effect.catch((error) =>
      Effect.succeed(` Did not build the hook file, so hooks run the full command. ${error.message}`)
    )
  )
})

/**
 * Fetch main and select its clean hook programs for this clone. A single refresh
 * leaves scheduling to the caller. A failed setup leaves the previous selection in place.
 *
 * @category programs
 */
export const shareHooks = Effect.fn("ShareHooks.shareHooks")(function* (input: {
  readonly once: boolean
}): Effect.fn.Return<string, RepoError, Repo | FileSystem.FileSystem | Digest.Digest> {
  const copy = yield* checkout({ fetch: true })
  const revision = yield* git("-C", copy.root, "rev-parse", "HEAD")
  if (!input.once) yield* userManager
  const schedule = input.once ? "Refreshed once" : `Enabled ${yield* enableTimer(copy)}`
  yield* git("config", "--local", key, copy.root)
  const built = yield* quickBuilt(copy.root)
  return `${schedule}. Shared hooks at ${revision} in ${copy.root}.${built}`
})

/** Use the same repository URL policy as publication, applied to the fetch remote. */
const automatic = Effect.gen(function* () {
  const hosted = yield* Config.option(Config.String("CI")).pipe(Effect.orElseSucceed(() => O.some("true")))
  if (O.isSome(hosted)) return false
  const repo = yield* Repo
  const runner = isolatedGit(repo)
  const origin = yield* runner.run("git", ["remote", "get-url", "--all", "origin"])
  if (origin.code !== 0 || O.isNone(pushOrigin(origin.stdout))) return false
  const setting = yield* runner.run("git", ["config", "--local", "--bool", "--get", "beep.autoShareHooks"])
  return setting.code === 1 || (setting.code === 0 && Str.trim(setting.stdout) === "true")
})

/**
 * Select locally fetched hooks during dependency installation. The user timer handles
 * network refreshes. Without a user manager the next install picks up new merges.
 * A setup failure leaves dependency installation and the existing hook choice intact.
 *
 * @category programs
 */
export const installSharedHooks = Effect.gen(function* () {
  if (!(yield* automatic)) return
  const copy = yield* checkout({ fetch: false })
  const scheduled = yield* Effect.isSuccess(userManager)
  const updates = scheduled ? `updates via ${yield* enableTimer(copy)}` : "refreshes on install"
  yield* git("config", "--local", key, copy.root)
  const built = yield* quickBuilt(copy.root)
  yield* Console.log(`Shared hooks in ${copy.root} (${updates}).${built}`)
}).pipe(Effect.catch((error) => Console.warn(`Skipped automatic hook setup. ${error.message}`)))
