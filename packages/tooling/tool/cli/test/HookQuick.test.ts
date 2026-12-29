/**
 * The prebuilt hook file as Claude Code starts it: each launcher line is read from the project settings and run by
 * `sh` in a disposable clone whose shared checkout holds the real hook sources. The full command behind it is the
 * real one, started by a stand-in that first writes the hook's name to a log, so a case tells which of the two
 * answered. What must hold whatever becomes of the file: a refused command stays refused and a secret stays hidden.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { RepoError } from "../src/Cli.errors.ts"
import { given } from "../src/Groups.command.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { buildQuick, buildSharedQuick } from "../src/commands/Hook/BuildQuick.task.ts"
import type { QuickHook } from "../src/commands/Hook/Quick.schema.ts"
import { QuickRecord, QuickStamp } from "../src/commands/Hook/Quick.schema.ts"
import { shareHooks } from "../src/commands/Hook/ShareHooks.task.ts"
import { claudeSettingsSource } from "./support/rootSources.ts"
import { committed, inGitTree, json, repoRunLayer } from "./support/tree.ts"

const checkout = new URL("../../../../../", import.meta.url).pathname
const cli = "packages/tooling/tool/cli"
const rules = `${cli}/src/commands/Hook/Hook.rules.ts`
const typeServer = `${cli}/src/commands/Check/TypeServer.command.ts`

/** The loader the refresh looks for, and what the two bundles hold of the CLI. One missing here fails the build by name. */
const copied = [
  `${cli}/src/commands/Hook/LatestHook.task.ts`,
  rules,
  ...A.map(
    [
      "commands/Hook/Quick.main.ts",
      "commands/Hook/Quick.task.ts",
      "commands/Hook/Quick.schema.ts",
      "commands/Hook/Redact.rules.ts",
      "commands/Hook/Redact.schema.ts",
      "Sha256Hex.schema.ts",
      "internal/identity.ts",
      "commands/Check/TypeCheck.schema.ts",
      "commands/Check/TypeCheck.service.ts",
      "commands/Check/TypeServer.command.ts",
      "commands/Check/TypeSocket.task.ts",
      "Cli.errors.ts",
      "Door.data.ts",
      "Report.schema.ts",
      "Repo.schema.ts",
      "Repo.service.ts",
      "Sync.schema.ts",
      "internal/reportFormatting.ts",
      "internal/toolThreads.ts"
    ],
    (file) => `${cli}/src/${file}`
  )
]

/** The full command: logs that it ran, then runs this checkout's own CLI and never a copy the machine shares. */
const fullCommand = `import { appendFileSync } from "node:fs"
appendFileSync(process.env.FULL_LOG, process.argv[3] + "\\n")
delete process.env.CLAUDE_PROJECT_DIR
await import(${json(`${checkout}${cli}/src/bin.main.ts`)})
`

const HookList = S.Array(S.Struct({ hooks: S.Array(S.Struct({ command: S.String })) }))
const decodeSettings = S.decodeEffect(
  S.fromJsonString(S.Struct({ hooks: S.Struct({ PreToolUse: HookList, PostToolUse: HookList }) }))
)

type Services = Repo | FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
type Failure = RepoError | S.SchemaError | PlatformError.PlatformError | PlatformError.BadArgument

/** What a hook answered, and whether the full command was started for it. */
interface Answer {
  readonly code: number
  readonly out: string
  readonly err: string
  readonly full: boolean
}

/** A payload for one of the two hooks. */
interface Asked {
  readonly hook: QuickHook
  readonly payload: string
}

interface Clone {
  readonly shared: string
  readonly file: string
  readonly ask: (asked: Asked) => Effect.Effect<Answer, Failure>
}

/** A clone that shares its hooks, with the file built by the refresh itself. */
const clone = Effect.fn("HookQuickTest.clone")(function* (): Effect.fn.Return<Clone, Failure, Services> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  yield* fs.symlink(`${checkout}node_modules`, repo.join(repo.root, "node_modules"))
  yield* repo.run("git", ["remote", "add", "origin", repo.root])
  const said = yield* shareHooks({ once: true })
  const file = repo.join(repo.root, ".git/beep/hook-quick.js")
  expect(said).toContain(`Built ${file}.`)
  const text = yield* repo.text(`${checkout}${claudeSettingsSource}`)
  const { hooks } = yield* decodeSettings(text)
  const commands = A.flatMap([...hooks.PreToolUse, ...hooks.PostToolUse], (entry) =>
    A.map(entry.hooks, ({ command }) => command)
  )
  const ask: Clone["ask"] = Effect.fnUntraced(function* ({ hook, payload }): Effect.fn.Return<Answer, Failure> {
    const command = A.findFirst(commands, Str.endsWith(` hook ${hook}`))
    if (O.isNone(command)) return yield* RepoError.make({ path: claudeSettingsSource, message: `No hook ${hook}` })
    const log = yield* fs.makeTempFile({ prefix: "full-" })
    const ran = yield* repo.run("sh", ["-c", command.value], {
      stdin: payload,
      env: { CLAUDE_PROJECT_DIR: repo.root, FULL_LOG: log }
    })
    const started = yield* repo.text(log)
    yield* fs.remove(log)
    return { code: ran.code, out: ran.stdout, err: ran.stderr, full: Str.isNonEmpty(started) }
  })
  return { shared: repo.join(repo.root, ".claude/worktrees/beep-edit-runtime"), file, ask }
})

/** The hook sources, read from this checkout. */
const sources = Effect.fn("HookQuickTest.sources")(function* (): Effect.fn.Return<
  R.ReadonlyRecord<string, string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const texts = yield* Effect.forEach(copied, (name) => repo.text(`${checkout}${name}`), { concurrency: "unbounded" })
  return R.fromEntries(A.zip(copied, texts))
})

/** The refresh service's own two git steps, read from its unit. The step its drop-in adds is `buildSharedQuick`. */
const pulled = Effect.fn("HookQuickTest.pulled")(function* (shared: string): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const unit = yield* repo.text(`${checkout}${cli}/systemd/inventory-import-edit-hook.service`)
  const steps = A.filter(Str.split("\n")(unit), Str.startsWith("ExecStart="))
  expect(steps).toHaveLength(2)
  yield* Effect.forEach(
    steps,
    Effect.fnUntraced(function* (step): Effect.fn.Return<void, RepoError, Repo> {
      const words = Str.split(" ")(Str.replaceAll(step, "${EDIT_ROOT}", shared))
      const ran = yield* repo.run("/usr/bin/git", A.drop(words, 1))
      expect(ran.code).toBe(0)
    }),
    { concurrency: 1 }
  )
})

/** Puts one more line at the end of a file on `main`. */
const landed = Effect.fn("HookQuickTest.landed")(function* (name: string): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const path = repo.join(repo.root, name)
  const text = (yield* repo.exists(path)) ? yield* repo.text(path) : ""
  yield* repo.write(path, `${text}// landed\n`)
  yield* committed("a landed change")
  yield* repo.run("git", ["branch", "-f", "main", "HEAD"])
})

interface Manager {
  /** What `systemctl show` says of the type server's unit. */
  readonly shows: string
  /** The status `systemctl try-restart` ends with. */
  readonly code: number
}

/** The timed refresh with a stand-in for `systemctl`, and how many restarts it asked for so far. */
const refreshing = Effect.fn("HookQuickTest.refreshing")(function* (
  shared: string
): Effect.fn.Return<
  (manager: Manager) => Effect.Effect<{ readonly said: string; readonly restarts: number }, Failure, Services>,
  never,
  Repo
> {
  const repo = yield* Repo
  const restarts: Array<string> = []
  return Effect.fnUntraced(function* (
    manager: Manager
  ): Effect.fn.Return<{ readonly said: string; readonly restarts: number }, Failure, Services> {
    const managed = repoRunLayer((tool, args, options) => {
      if (!A.contains(args, "systemctl")) return repo.run(tool, args, options)
      const answer = { bytes: new Uint8Array(), stderr: "" }
      if (!A.contains(args, "try-restart"))
        return Effect.succeed(toolAnswer({ ...answer, code: 0, stdout: manager.shows }))
      restarts.push(A.join(args, " "))
      // The service is ordered after the refresh, so a restart that is waited for ends only at the refresh's time limit.
      const code = A.contains(args, "--no-block") ? manager.code : 1
      return Effect.succeed(toolAnswer({ ...answer, code, stdout: "" }))
    })
    yield* pulled(shared)
    const said = yield* buildSharedQuick({ moved: true }).pipe(given(managed))
    return { said, restarts: restarts.length }
  })
})

const running = (root: string): Manager => ({ shows: `ActiveState=active\nWorkingDirectory=${root}\n`, code: 0 })

const inClone = <E>(test: (clone: Clone) => Effect.Effect<void, E, Services>) =>
  inGitTree(
    { ".gitignore": "/.claude/worktrees/\nnode_modules\n", [`${cli}/src/bin.main.ts`]: fullCommand },
    Effect.gen(function* () {
      const repo = yield* Repo
      const files = yield* sources()
      yield* Effect.forEach(R.toEntries(files), ([file, text]) => repo.write(repo.join(repo.root, file), text), {
        concurrency: 1
      })
      yield* committed("hooks")
      yield* repo.run("git", ["branch", "-f", "main", "HEAD"])
      const made = yield* clone()
      yield* test(made)
    })
  )

const bash = (command: string) => json({ tool_name: "Bash", tool_input: { command }, cwd: "/work/repo" })
const output = (stdout: string) => json({ tool_name: "Bash", tool_response: { stdout, stderr: "" } })

/** Assembled here, so that no file holds a text shaped like a token. */
const secret = `ghp${"_"}${A.join(A.replicate("a1B2", 9), "")}`

const push = bash("git push --force origin main")
const create = bash("gh pr create --fill")
const quiet = bash("ls -la")
const secretOutput = output(`token\n${secret}\n`)

const answered = { code: 0, out: "", err: "", full: false }

layer(Digest.layerWebCrypto)("the prebuilt hook file", (it) => {
  it.effect(
    "gives the full command's answer, and starts it only for what may be refused or redacted",
    () =>
      inClone(
        Effect.fnUntraced(function* ({ ask, file }: Clone): Effect.fn.Return<void, Failure, Services> {
          const fs = yield* FileSystem.FileSystem
          const cases: ReadonlyArray<readonly [QuickHook, string, boolean]> = [
            ["bash", quiet, false],
            ["bash", bash("git status && bun run beep docs check"), false],
            ["bash", bash("git push origin HEAD:refs/heads/feature"), true],
            ["bash", push, true],
            ["bash", create, true],
            ["bash", bash("bun run check"), true],
            ["bash", "", true],
            ["redact", output("plain text"), false],
            ["redact", "not json", false],
            ["redact", secretOutput, true]
          ]
          const asked = Effect.forEach(cases, ([hook, payload]) => ask({ hook, payload }), { concurrency: 4 })
          const quick = yield* asked
          yield* fs.remove(file)
          const full = yield* asked
          expect(A.map(quick, (answer) => answer.full)).toEqual(A.map(cases, ([, , started]) => started))
          expect(A.every(full, (answer) => answer.full)).toBe(true)
          expect(A.map(quick, ({ code, out, err }) => [code, out, err])).toEqual(
            A.map(full, ({ code, out, err }) => [code, out, err])
          )
          // The answers compared are not all empty: the push and the pull request are refused, the token is replaced.
          expect(A.map(quick, ({ code }) => code)).toEqual([0, 0, 0, 2, 2, 0, 0, 0, 0, 0])
          expect(O.exists(A.last(quick), ({ out }) => Str.includes("[redacted GitHubToken]")(out))).toBe(true)
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "still refuses a forbidden push and hides a secret whatever became of the file",
    () =>
      inClone(
        Effect.fnUntraced(function* ({ ask, file, shared }: Clone): Effect.fn.Return<void, Failure, Services> {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const built = yield* repo.text(file)
          const firstLine = `${A.headNonEmpty(Str.split("\n")(built))}\n`
          const written = (text: string) => fs.writeFileString(file, text)
          const sharedRules = repo.join(shared, rules)
          const rulesText = yield* repo.text(sharedRules)
          // Each is undone by the next, which writes the whole file; the older one changes a source and leaves the file.
          const faults: R.ReadonlyRecord<string, Effect.Effect<void, Failure>> = {
            older: repo.write(sharedRules, `${rulesText}\n// changed\n`),
            "a source gone": fs.remove(sharedRules),
            unstamped: repo
              .write(sharedRules, rulesText)
              .pipe(Effect.andThen(written(Str.replace(/\n[^\n]*$/, "")(built)))),
            "cut in half": written(Str.slice(0, built.length / 2)(built)),
            empty: written(""),
            "throws at load": written(`${firstLine}throw new Error("load")\n${built}`),
            "throws while judging": written(`${firstLine}await Bun.stdin.text(); throw new Error("judging")\n`),
            hangs: written(`${firstLine}while (true) {}\n`),
            unreadable: fs.chmod(file, 0o000),
            missing: fs.remove(file)
          }
          const fine = yield* ask({ hook: "redact", payload: output("plain") })
          expect(fine).toEqual(answered)
          const seen = yield* Effect.forEach(
            R.toEntries(faults),
            Effect.fnUntraced(function* ([name, fault]): Effect.fn.Return<readonly [string, unknown], Failure> {
              yield* fault
              const [clean, refused, hidden] = yield* Effect.all(
                [
                  ask({ hook: "bash", payload: quiet }),
                  ask({ hook: "bash", payload: push }),
                  ask({ hook: "redact", payload: secretOutput })
                ],
                { concurrency: "unbounded" }
              )
              return [
                name,
                {
                  handedOver: clean.full,
                  refused: refused.code,
                  hidden: Str.includes("[redacted GitHubToken]")(hidden.out) && !Str.includes(secret)(hidden.out)
                }
              ]
            }),
            { concurrency: 1 }
          )
          expect(R.fromEntries(seen)).toEqual(R.map(faults, () => ({ handedOver: true, refused: 2, hidden: true })))
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "leaves a push to the full command even when the file claims there is nothing to do",
    () =>
      inClone(
        Effect.fnUntraced(function* ({ ask, file }: Clone): Effect.fn.Return<void, Failure, Services> {
          const fs = yield* FileSystem.FileSystem
          yield* fs.writeFileString(file, "#!/bin/sh\nexit 40\n")
          const believed = yield* ask({ hook: "bash", payload: quiet })
          const pushed = yield* ask({ hook: "bash", payload: push })
          const created = yield* ask({ hook: "bash", payload: create })
          expect(believed).toEqual(answered)
          expect([pushed.code, created.code]).toEqual([2, 2])
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "is built again by a refresh, dirties no checkout and records which build answered",
    () =>
      inClone(
        Effect.fnUntraced(function* ({ ask, file, shared }: Clone): Effect.fn.Return<void, Failure, Services> {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const old = yield* fs.stat(file)
          const first = yield* ask({ hook: "bash", payload: quiet })
          const status = yield* repo.run("git", ["-C", shared, "status", "--porcelain"])
          expect(status.stdout).toBe("")
          const source = yield* repo.text(repo.join(repo.root, rules))
          yield* repo.write(repo.join(repo.root, rules), Str.replace("/gh[", "/zz-new-rule|gh[")(source))
          yield* committed("a new rule")
          yield* repo.run("git", ["branch", "-f", "main", "HEAD"])
          yield* shareHooks({ once: true })
          const renewed = yield* fs.stat(file)
          // Another inode: the new file was renamed into place, and a hook reading the old one still has all of it.
          expect(renewed.ino).not.toEqual(old.ino)
          const kept = yield* ask({ hook: "bash", payload: quiet })
          const caught = yield* ask({ hook: "bash", payload: bash("echo zz-new-rule") })
          expect([first, kept]).toEqual([answered, answered])
          expect(caught.full).toBe(true)
          const text = yield* repo.text(Str.replace(/js$/, "ndjson")(file))
          const lines = yield* Effect.forEach(
            Str.split("\n")(Str.trim(text)),
            (line) => QuickRecord.FromJson.decodeEffect(line),
            { concurrency: 1 }
          )
          expect(A.map(lines, ({ hook, outcome }) => [hook, outcome])).toEqual([
            ["bash", "NothingToDo"],
            ["bash", "NothingToDo"],
            ["bash", "HandedOver"]
          ])
          expect(A.dedupe(A.map(lines, ({ build }) => build))).toHaveLength(2)
          const left = yield* repo.run("ls", ["-A", repo.dirname(file)])
          expect(Str.split("\n")(Str.trim(left.stdout))).toEqual(["hook-quick.js", "hook-quick.ndjson"])
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "is built by the timed refresh only when that moved the checkout and the file no longer matches",
    () =>
      inClone(
        Effect.fnUntraced(function* ({ ask, file, shared }: Clone): Effect.fn.Return<void, Failure, Services> {
          const repo = yield* Repo
          const bundlings: Array<string> = []
          const counted = repoRunLayer((tool, args, options) => {
            if (A.contains(args, "build")) bundlings.push(tool)
            return repo.run(tool, args, options)
          })
          const timed = pulled(shared).pipe(Effect.andThen(buildSharedQuick({ moved: true }).pipe(given(counted))))
          const first = yield* repo.text(file)

          const idle = yield* timed
          expect(idle).toContain("moved nothing")

          yield* landed("docs/page.ts")
          const matching = yield* timed
          expect(matching).toContain("matches its sources")
          expect(bundlings).toEqual([])
          const kept = yield* repo.text(file)
          expect(kept).toBe(first)

          yield* landed(rules)
          const built = yield* timed
          expect(built).toContain("Built")
          expect(bundlings).toHaveLength(2)
          const answer = yield* ask({ hook: "bash", payload: quiet })
          expect(answer).toEqual(answered)

          // Out of date with nothing moved: the next move or install mends it, and no timer tries again and again.
          yield* repo.write(file, first)
          const still = yield* timed
          expect(still).toContain("moved nothing")
          expect(bundlings).toHaveLength(2)

          yield* repo.run("rm", [file])
          yield* landed("docs/page.ts")
          const missing = yield* timed
          expect(missing).toContain("Built")
          expect(bundlings).toHaveLength(4)
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "restarts the type server once for a source or a compiler that changed, whoever moved the checkout",
    () =>
      inClone(
        Effect.fnUntraced(function* ({ shared }: Clone): Effect.fn.Return<void, Failure, Services> {
          const repo = yield* Repo
          // A compiler of the test's own, nearer to the shared sources than the one this checkout installed.
          const modules = repo.join(shared, "node_modules")
          const native = repo.join(modules, "@tsrs/native/package.json")
          yield* repo.write(repo.join(modules, "tsrs/package.json"), json({ name: "tsrs", version: "1.0.0" }))
          yield* repo.write(repo.join(modules, "tsrs/async.js"), "export const API = 1, DiagnosticCategory = 2\n")
          yield* repo.write(native, json({ version: "1.0.0" }))
          const refresh = yield* refreshing(shared)
          const count = Effect.map(refresh(running(shared)), ({ restarts }) => restarts)
          const unknown = yield* count
          const idle = yield* count
          yield* landed(typeServer)
          const byTimer = yield* count
          const again = yield* count
          yield* landed(typeServer)
          yield* shareHooks({ once: true })
          const byInstall = yield* count
          yield* repo.write(native, json({ version: "1.0.1" }))
          const compiler = yield* count
          const last = yield* count
          expect([unknown, idle, byTimer, again, byInstall, compiler, last]).toEqual([1, 1, 2, 2, 3, 4, 4])
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "leaves the type server running for a move that changes nothing it loads",
    () =>
      inClone(
        Effect.fnUntraced(function* ({ shared }: Clone): Effect.fn.Return<void, Failure, Services> {
          const refresh = yield* refreshing(shared)
          const first = yield* refresh(running(shared))
          yield* landed(rules)
          const moved = yield* refresh(running(shared))
          expect(moved.said).toContain("Built")
          expect([first.restarts, moved.restarts]).toEqual([1, 1])
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "refreshes without a type server, beside another clone's, and past a restart that fails",
    () =>
      inClone(
        Effect.fnUntraced(function* ({ shared }: Clone): Effect.fn.Return<void, Failure, Services> {
          const refresh = yield* refreshing(shared)
          const refreshed = Effect.fnUntraced(function* (
            manager: Manager
          ): Effect.fn.Return<number, Failure, Services> {
            yield* landed(rules)
            const { restarts, said } = yield* refresh(manager)
            expect(said).toContain("Built")
            return restarts
          })
          const absent = yield* refreshed({ shows: "ActiveState=inactive\nWorkingDirectory=\n", code: 5 })
          const elsewhere = yield* refreshed(running("/another/clone"))
          const failed = yield* refreshed({ ...running(shared), code: 1 })
          const retried = yield* refreshed(running(shared))
          const done = yield* refreshed(running(shared))
          expect([absent, elsewhere, failed, retried, done]).toEqual([0, 0, 1, 2, 2])
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "holds no source of another command, whose every change would leave it out of date",
    () =>
      inClone(
        Effect.fnUntraced(function* ({ file, shared }: Clone): Effect.fn.Return<void, Failure, Services> {
          const repo = yield* Repo
          const built = yield* repo.text(file)
          const last = Str.replace("//! ", "")(A.lastNonEmpty(Str.split("\n")(built)))
          const { inputs } = yield* QuickStamp.FromJson.decodeEffect(last)
          const commands = `${repo.join(shared, cli, "src/commands")}/`
          const held = A.map(A.filter(inputs, Str.startsWith(commands)), Str.slice(commands.length))
          expect(held).toContain("Hook/Hook.rules.ts")
          expect(A.filter(held, (name) => !Str.startsWith("Hook/")(name))).toEqual([])
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "keeps the file it had when a source changes while it is bundled",
    () =>
      inClone(
        Effect.fnUntraced(function* ({
          file,
          shared
        }: Clone): Effect.fn.Return<void, Failure | O.Option<string>, Services> {
          const repo = yield* Repo
          const before = yield* repo.text(file)
          const sharedRules = repo.join(shared, rules)
          const source = yield* repo.text(sharedRules)
          // Each bundling is followed by one more change, as when a refresh lands between two steps of the build.
          const changed = repo.text(sharedRules).pipe(Effect.flatMap((text) => repo.write(sharedRules, `${text}//\n`)))
          const racing = repoRunLayer((tool, args, options) =>
            repo.run(tool, args, options).pipe(Effect.tap(() => (A.contains(args, "build") ? changed : Effect.void)))
          )
          const refused = yield* buildQuick(repo.join(shared, cli, "src")).pipe(given(racing), Effect.flip)
          expect(refused.message).toContain("changed while they were bundled")
          const after = yield* repo.text(file)
          expect(after).toBe(before)
          yield* repo.write(sharedRules, source)
          const again = yield* buildQuick(repo.join(shared, cli, "src"))
          assertSome(again, file)
        })
      ),
    { timeout: 60_000 }
  )
})
