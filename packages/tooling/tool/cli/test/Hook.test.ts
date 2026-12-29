/**
 * The hooks after an edit (`hook defaults`, `hook shapes`, `hook idioms`, `hook schema-idiom`): a payload in, the
 * words and whether they refuse out. The one thing not to break: a file in another checkout is judged by that
 * checkout's own program, and a payload, a file or a checkout the hook cannot read says nothing.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type { ConfigError } from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { ByFileLaw } from "../src/commands/Check/LawsByFile.schema.ts"
import { specsOf } from "../src/commands/Check/LawsByFile.task.ts"
import {
  lawHookSays,
  lawHooksAnswerOn,
  schemaIdiomHookSays,
  schemaIdiomState
} from "../src/commands/Hook/EditHook.task.ts"
import { bashMayRefuse, posixCksum } from "../src/commands/Hook/Hook.rules.ts"
import { within } from "../src/commands/Hook/Hook.task.ts"
import { hookEnvironment } from "../src/internal/hookCalls.ts"
import { claudeSettingsSource } from "./support/rootSources.ts"
import { json, onMain } from "./support/tree.ts"

const header = "/**\n * A module.\n *\n * @packageDocumentation\n */\n\n"

/** A tool run from a folder, as the repository runs it. */
const ran = (tool: {
  readonly root: string
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly stdin?: string
}) =>
  Effect.flatMap(Repo.use(Effect.succeed), (repo) =>
    repo.run(tool.command, tool.args, tool.stdin === undefined ? {} : { stdin: tool.stdin })
  ).pipe(within(Repo.layer({ cwd: tool.root })))

/** A checkout in a temporary folder: a root package.json, the files named, and git; its root, absolute. */
const checkout = Effect.fn("test.checkout")(function* (
  files: R.ReadonlyRecord<string, string>
): Effect.fn.Return<
  string,
  PlatformError.PlatformError | RepoError,
  FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "hook-" })
  const all = { "package.json": json({ name: "root", workspaces: ["packages/*"] }), ...files }
  yield* Effect.forEach(
    R.toEntries(all),
    ([file, content]) =>
      fs
        .makeDirectory(path.dirname(path.join(root, file)), { recursive: true })
        .pipe(Effect.andThen(fs.writeFileString(path.join(root, file), content))),
    { concurrency: 1, discard: true }
  )
  yield* ran({ root, command: "git", args: ["init", "-q", "-b", "main"] })
  // git answers with the folder as it resolves it; the hook compares that answer.
  const top = yield* ran({ root, command: "git", args: ["rev-parse", "--show-toplevel"] })
  return Str.trim(top.stdout)
})

/** A payload for an edit of `file`. */
const edit = (file: string) =>
  json({ session_id: "s1", tool_name: "Write", tool_input: { file_path: file, content: "x" } })

/** Runs a hook with the repository of `root` as the one it runs its tools from. */
const fromRoot =
  (root: string) =>
  <A, E, R>(self: Effect.Effect<A, E, R>) =>
    self.pipe(within(Repo.layer({ cwd: root })))

// A stand-in for another checkout's program: it says so on standard error and refuses.
const otherProgram = 'console.error("said by its own checkout")\nprocess.exit(2)\n'

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto))("the hooks after an edit", (it) => {
  it.effect(
    "reports each by-file law and its remedy on the written file, then accepts the repairs",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError.PlatformError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest
    > {
      const file = "packages/tooling/x/test/a.test.ts"
      const held = "packages/tooling/x/src/held.ts"
      const shard = "packages/tooling/x/ledgers/literal-aliases.json"
      const alias = 'type Choice = "One" | "Two"'
      const root = yield* checkout({
        "packages/tooling/x/package.json": json({ name: "x" }),
        [shard]: json({ [held]: 1 }),
        [held]: header + alias,
        [file]: header
      })
      yield* onMain().pipe(fromRoot(root))
      const fs = yield* FileSystem.FileSystem
      // The working ledger drops the old allowance and tries to grant the new one.
      yield* fs.writeFileString(`${root}/${shard}`, json({ [file]: 1 }))
      const answer = (relative: string) => {
        const target = `${root}/${relative}`
        return lawHooksAnswerOn({
          edited: { root, file: target },
          payload: edit(target),
          here: root,
          relay: false
        }).pipe(fromRoot(root))
      }
      const broken = [
        alias,
        "O.match(x, { onNone: () => 0, onSome: identity })",
        "interface Row { value: number }",
        "assertTrue(Result.isSuccess(x))",
        'it.effect("a", () => Effect.gen(function* () {}))',
        "/**",
        " * Adds one.",
        " *",
        " * **Example** (Add one)",
        " *",
        " * ```ts check",
        " * addOne(1) // => 2",
        " * ```",
        " */",
        "export const addOne = (n: number): number => n + 1"
      ]
      yield* fs.writeFileString(`${root}/${file}`, header + A.join(broken, "\n"))
      const refused = yield* answer(file)
      const names = O.match(refused, {
        onNone: () => A.empty<string>(),
        onSome: (reply) => A.map(reply.refused, (entry) => entry.law)
      })
      const words = refused.pipe(
        O.flatMap((reply) => reply.refusal),
        O.getOrElse(() => "")
      )
      for (const law of ByFileLaw.literals) {
        const [spec] = yield* specsOf[law]
        expect(names).toContain(law)
        expect(words).toContain(`${spec.check} FAIL`)
        expect(words).toContain(spec.instead)
      }
      yield* fs.writeFileString(`${root}/${file}`, header + "export const one = 1\n")
      const passed = yield* answer(file)
      passed.pipe(
        O.flatMap((reply) => reply.refusal),
        assertNone
      )
      const allowed = yield* answer(held)
      const message = allowed.pipe(
        O.flatMap((reply) => reply.refusal),
        O.getOrElse(() => "")
      )
      expect(message).not.toContain("literal-aliases:check")
      // Main holds the file to one place and the edit removes it: lowering the number is the whole run's to ask.
      yield* fs.writeFileString(`${root}/${held}`, header + "export const two = 2\n")
      const repaired = yield* answer(held)
      const after = repaired.pipe(
        O.flatMap((reply) => reply.refusal),
        O.getOrElse(() => "")
      )
      expect(after).not.toContain("literal-aliases:check")
    }, Effect.scoped),
    60_000
  )

  it.effect(
    "refuses a tag told apart by hand at its line with what to write, and leaves a vendored copy and the repair alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError.PlatformError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest
    > {
      const byHand = `${header}export const held = (x: O.Option<string>) => x._tag === "Some"\n`
      const root = yield* checkout({
        "packages/x/src/byHand.ts": byHand,
        "packages/x/src/given.ts": `${header}export const held = (x: O.Option<string>) => O.isSome(x)\n`,
        "packages/kit/vendor.json": "{}",
        "packages/kit/src/byHand.ts": byHand
      })
      yield* onMain().pipe(fromRoot(root))
      const answer = (file: string) =>
        lawHooksAnswerOn({
          edited: { root, file: `${root}/${file}` },
          payload: edit(`${root}/${file}`),
          here: root,
          relay: false
        }).pipe(fromRoot(root))
      const refused = yield* answer("packages/x/src/byHand.ts")
      const reply = O.getOrThrow(refused)
      expect(reply.refused).toEqual([expect.objectContaining({ law: "tags", lines: 2, useful: true })])
      const line = A.length(Str.split("\n")(header))
      expect(O.getOrThrow(reply.refusal)).toContain(`packages/x/src/byHand.ts:${line}  `)
      expect(O.getOrThrow(reply.refusal)).toContain("O.isSome or O.match")
      for (const file of ["packages/x/src/given.ts", "packages/kit/src/byHand.ts"]) {
        const passed = yield* answer(file)
        passed.pipe(
          O.flatMap((said) => said.refusal),
          assertNone
        )
      }
    }, Effect.scoped),
    60_000
  )

  it.effect(
    "run the laws of this checkout on the file, and say the words of each law that refuses",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError.PlatformError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest
    > {
      const root = yield* checkout({
        "packages/x/src/bare.ts": "export const empty = (xs: ReadonlyArray<number>) => xs.length === 0\n",
        "packages/x/src/good.ts": `${header}export const one = 1\n`,
        "packages/x/src/data.json": json({ value: "S.is(Row)" }),
        "packages/x/src/notes.md": "# notes\n"
      })
      const says = (file: string) =>
        lawHookSays({ hook: "idioms", payload: edit(`${root}/${file}`), here: root }).pipe(fromRoot(root))
      const bare = yield* says("packages/x/src/bare.ts")
      const words = O.getOrElse(bare, () => "")
      expect(Str.startsWith("empty-checks:check FAIL")(words)).toBe(true)
      expect(Str.includes("module-headers:check FAIL")(words)).toBe(true)
      expect(Str.includes("packages/x/src/bare.ts:1")(words)).toBe(true)
      const quiet = yield* Effect.all(
        [
          says("packages/x/src/good.ts"),
          says("packages/x/src/data.json"),
          says("packages/x/src/notes.md"),
          says("packages/x/src/missing.ts"),
          lawHookSays({ hook: "idioms", payload: "not json", here: root }).pipe(fromRoot(root)),
          lawHookSays({ hook: "shapes", payload: edit(`${root}/packages/x/src/notes.md`), here: root }).pipe(
            fromRoot(root)
          )
        ],
        { concurrency: 1 }
      )
      expect(A.filter(quiet, O.isSome)).toEqual([])
    }, Effect.scoped),
    60_000
  )

  it.effect(
    "ask another checkout's own program, and say nothing for one that does not make the command",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError.PlatformError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest
    > {
      const here = yield* checkout({})
      const commands = "packages/tooling/tool/cli/src/commands/Hook/Hook.command.ts"
      const other = yield* checkout({
        "packages/x/src/a.ts": "export const a = 1\n",
        [commands]: 'Command.make("defaults", {}, () => run)\n',
        "packages/tooling/tool/cli/src/bin.main.ts": otherProgram
      })
      const older = yield* checkout({
        "packages/x/src/a.ts": "export const a = 1\n",
        [commands]: 'Command.make("bash"\n'
      })
      const said = yield* lawHookSays({ hook: "defaults", payload: edit(`${other}/packages/x/src/a.ts`), here }).pipe(
        fromRoot(here)
      )
      expect(said).toEqual(O.some("said by its own checkout\n"))
      const notMade = yield* lawHookSays({
        hook: "shapes",
        payload: edit(`${other}/packages/x/src/a.ts`),
        here
      }).pipe(fromRoot(here))
      const tooOld = yield* lawHookSays({
        hook: "defaults",
        payload: edit(`${older}/packages/x/src/a.ts`),
        here
      }).pipe(fromRoot(here))
      assertNone(notMade)
      assertNone(tooOld)
    }, Effect.scoped),
    60_000
  )

  it.effect(
    "keep the hints' state in an owner-only folder, named by cksum, and refuse a symbolic link",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | ConfigError | PlatformError.PlatformError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* checkout({})
      const runtime = yield* fs.makeTempDirectoryScoped({ prefix: "runtime-" })
      const env = (vars: R.ReadonlyRecord<string, string>) =>
        schemaIdiomState(root).pipe(
          fromRoot(root),
          Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(vars))
        )
      const id = yield* ran({ root, command: "id", args: ["-u"] })
      const uid = Str.trim(id.stdout)
      const folder = path.join(runtime, `beep-schema-idiom-${uid}`)
      const named = yield* env({ XDG_RUNTIME_DIR: runtime })
      expect(named).toEqual(O.some(path.join(folder, `${posixCksum(new TextEncoder().encode(root))}.json`)))
      const info = yield* fs.stat(folder)
      expect((info.mode & 0o777).toString(8)).toBe("700")
      const target = path.join(runtime, "target.json")
      yield* fs.writeFileString(target, "{}")
      yield* fs.symlink(target, path.join(runtime, "link.json"))
      const throughLink = yield* env({
        XDG_RUNTIME_DIR: runtime,
        BEEP_SCHEMA_IDIOM_STATE: path.join(runtime, "link.json")
      })
      const own = yield* env({ XDG_RUNTIME_DIR: runtime, BEEP_SCHEMA_IDIOM_STATE: path.join(runtime, "own.json") })
      assertNone(throughLink)
      expect(own).toEqual(O.some(path.join(runtime, "own.json")))
      const linked = yield* fs.makeTempDirectoryScoped({ prefix: "linked-" })
      yield* fs.makeDirectory(path.join(linked, "real"))
      yield* fs.symlink(path.join(linked, "real"), path.join(linked, `beep-schema-idiom-${uid}`))
      const underLink = yield* env({ XDG_RUNTIME_DIR: linked })
      assertNone(underLink)
    }, Effect.scoped),
    60_000
  )

  it.effect(
    "hint a schema field once a session, and say nothing for a file it does not read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError.PlatformError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const root = yield* checkout({
        "packages/x/src/a.ts": `${header}import * as S from "effect/Schema"\n\nexport class A extends S.Class<A>("A")({ timeoutMs: S.Number }) {}\n`
      })
      const runtime = yield* fs.makeTempDirectoryScoped({ prefix: "runtime-" })
      const says = (file: string) =>
        schemaIdiomHookSays({ payload: edit(`${root}/${file}`), here: root }).pipe(
          fromRoot(root),
          Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ XDG_RUNTIME_DIR: runtime }))
        )
      const first = yield* says("packages/x/src/a.ts")
      expect(Str.includes("timeoutMs")(O.getOrElse(first, () => ""))).toBe(true)
      expect(Str.endsWith("\n")(O.getOrElse(first, () => ""))).toBe(true)
      const again = yield* says("packages/x/src/a.ts")
      const markdown = yield* says("packages/x/src/a.md")
      assertNone(again)
      assertNone(markdown)
    }, Effect.scoped),
    60_000
  )
})

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto))("what the hooks decide before they read", (it) => {
  it.effect("the Bash guard is loaded only for a payload naming gh and pr, or git and push", () =>
    Effect.sync(() => {
      expect(
        A.map(["gh pr create", "git push", "git  --no-pager  push", "ls -la", "git status"], bashMayRefuse)
      ).toEqual([true, true, true, false, false])
    })
  )

  it.effect(
    "the state file's name is POSIX cksum of the checkout's path",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError,
      ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const texts = ["", "a", "/home/someone/checkout", "/tmp/a checkout/with spaces"]
      const theirs = yield* Effect.forEach(
        texts,
        (text) =>
          Effect.map(ran({ root: ".", command: "cksum", args: [], stdin: text }), (answer) =>
            Number(A.headNonEmpty(Str.split(" ")(answer.stdout)))
          ),
        { concurrency: 1 }
      )
      expect(A.map(texts, (text) => posixCksum(new TextEncoder().encode(text)))).toEqual(theirs)
    })
  )
})

const SETTINGS = new URL(`../../../../../${claudeSettingsSource}`, import.meta.url).pathname

/** The commands of the project's Claude Code settings that run after a tool. */
const decodeSettings = S.decodeUnknownEffect(
  S.fromJsonString(
    S.Struct({
      hooks: S.Struct({
        PostToolUse: S.Array(S.Struct({ matcher: S.String, hooks: S.Array(S.Struct({ command: S.String })) }))
      })
    })
  )
)

layer(NodeServices.layer)("the project's settings", (it) => {
  it("recognises the configured agent and Git commands without redirecting edit relays or ordinary commands", () => {
    for (const args of [
      ["hook", "bash"],
      ["hook", "ask"],
      ["hook", "schema-idiom"],
      ["hook", "redact"],
      ["hook", "defaults"],
      ["hook", "shapes"],
      ["hook", "idioms"],
      ["laws", "format-hook"],
      ["laws", "scripts-hook"]
    ])
      assertSome(hookEnvironment(args), "CLAUDE_PROJECT_DIR")
    for (const args of [
      ["lint", "fix", "--staged"],
      ["deps", "lockfile", "--staged"],
      ["commits", "prepare", "a file", "message"],
      ["conflicts", "regenerate"],
      ["conflicts", "regenerate", "--automatic"],
      ["leftovers", "folders", "--hook", "--remove"],
      ["lint", "boundaries", "sync"]
    ])
      assertSome(hookEnvironment(args), "GIT_EXEC_PATH")
    assertSome(hookEnvironment(["ci", "pre-push", "--", "origin", "url"]), "BEEP_GIT_PRE_PUSH")
    for (const args of [
      ["hook", "edit"],
      ["hook", "ask", "--help"],
      ["commits", "prepare", "--help"],
      ["commits", "prepare", "message", "--help"],
      ["conflicts", "regenerate", "--help"],
      ["lint", "fix", "--staged", "--help"],
      ["ci", "preflight", "HEAD"],
      ["lint", "fix"],
      ["deps", "lockfile"],
      ["leftovers", "folders", "--remove"],
      ["conflicts", "merge"],
      ["laws", "scripts"]
    ])
      assertNone(hookEnvironment(args))
  })

  it.effect(
    "call the edit, schema-hint and redaction hooks straight from the repository CLI, with no script between",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem
    > {
      const fs = yield* FileSystem.FileSystem
      const settings = yield* Effect.flatMap(fs.readFileString(SETTINGS), decodeSettings)
      const commands = A.flatMap(settings.hooks.PostToolUse, (entry) => A.map(entry.hooks, (hook) => hook.command))
      const cli =
        'PATH="$HOME/.local/share/mise/shims:$PATH" bun "$CLAUDE_PROJECT_DIR"/packages/tooling/tool/cli/src/bin.main.ts'
      const edit =
        'if [ -n "$GROK_HOOK_EVENT" ] || [ -n "$CURSOR_PROJECT_DIR" ]; then exit 0; fi; PATH="$HOME/.local/share/mise/shims:$PATH" BEEP_EDIT_HARNESS=claude-code bun "$CLAUDE_PROJECT_DIR"/packages/tooling/tool/cli/src/bin.main.ts hook edit'
      expect(A.filter(commands, Str.includes("bin.main.ts hook "))).toEqual([
        edit,
        `${cli} hook schema-idiom`,
        // The prebuilt file comes first, and only its exit 40 stops the full command (HookQuick.test.ts).
        `payload=$(cat); { printf %s "$payload" | timeout 1 "$(git -C "$CLAUDE_PROJECT_DIR" config --local --get beep.editHookRoot)/../../../.git/beep/hook-quick.js" redact; } >/dev/null 2>&1; [ $? -eq 40 ] && exit 0; printf %s "$payload" | ${cli} hook redact`
      ])
      expect(A.filter(commands, Str.includes(" laws format-hook"))).toEqual([])
      expect(A.filter(commands, Str.includes(".sh"))).toEqual([])
    })
  )
})
