/**
 * The `hook` group run through the command line, as Claude Code starts it (`Command.runWith`, standard error read
 * through `TestConsole`, standard input and output through a stand-in `Stdio`): what each hook says, on which stream,
 * and how it ends, for each case the old-against-new proof compared when the hooks became
 * commands. A refusal is `HookRefused`, which the CLI's ending turns into exit 2; anything else ends well, with exit
 * 0. A file an edit hook judges is planted under this checkout's git-ignored `.scratch/` (one oxfmt must leave alone
 * under `.scratch/dist/`, which `.oxfmtrc.json` ignores), so the laws run here, in this process, as they do for an edit
 * in the checkout the program is in; it is removed when the case ends.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Runtime from "effect/Runtime"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import type * as Terminal from "effect/Terminal"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { vi } from "vitest"

import * as Utf8 from "@beep/text/Utf8"

import type { RepoError } from "../src/Cli.errors.ts"
import { HookRefused } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { relayHarness } from "../src/commands/Hook/EditHook.task.ts"
import { EditRecord } from "../src/commands/Hook/EditOnce.schema.ts"
import { CursorEditReply, cursorContextLimit } from "../src/commands/Hook/EditPayload.schema.ts"
import { EditRecords } from "../src/commands/Hook/EditRecords.service.ts"
import { hookCommand } from "../src/commands/Hook/Hook.command.ts"
import { within } from "../src/commands/Hook/Hook.task.ts"
import { IdiomHookOutput } from "../src/commands/IdiomHook/IdiomHook.schema.ts"
import { dualPlainSpec } from "../src/commands/Laws/ShapeRules.check.ts"
import { prHookOutput } from "../src/commands/Pr/PrHook.task.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import { HookIO } from "./support/hookIO.ts"
import { json } from "./support/tree.ts"

const beep = Command.runWith(Command.make("beep").pipe(Command.withSubcommands(A.make(hookCommand))), {
  version: "0.0.0"
})

/** What a hook runs with, the stand-in standard streams and settings among them. */
type Services =
  | HookIO
  | Stdio.Stdio
  | FileSystem.FileSystem
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner
  | Terminal.Terminal
  | Digest.Digest

/** What one run of `beep hook <name>` did: how it ended, what it wrote on standard output, its lines on standard error. */
interface Hooked {
  readonly ended: Result.Result<void, Effect.Error<ReturnType<typeof beep>>>
  readonly out: string
  readonly err: ReadonlyArray<string>
}

/** Runs `beep hook <name>` with `stdin` as Claude Code's payload and `env` as the environment. */
const hooked = Effect.fn("HookCommandTest.hooked")(function* (input: {
  readonly hook: string
  readonly stdin: string
  readonly env?: R.ReadonlyRecord<string, string>
}): Effect.fn.Return<Hooked, never, Services> {
  const io = yield* HookIO
  yield* io.reset({ stdin: input.stdin, env: O.getOrElse(O.fromUndefinedOr(input.env), () => ({})) })
  const mark = yield* consoleMark
  const ended = yield* beep(["hook", input.hook]).pipe(Effect.result)
  const [, errors] = yield* linesSince(mark)
  const out = yield* io.output
  return { ended, out, err: A.map(errors, String) }
})

/** A Bash call's payload, as Claude Code writes it. */
const bash = (command: string) =>
  json({ tool_name: "Bash", tool_input: { command }, cwd: "/work/repo", session_id: "s" })

/** An edit's payload, as Claude Code writes it. */
const edit = (file: string) =>
  json({ session_id: "s1", tool_name: "Write", tool_input: { file_path: file, content: "x" } })

/** Said nothing and ended well: exit 0. */
const silent = (ran: Hooked) => {
  expect(Result.isSuccess(ran.ended)).toBe(true)
  expect([ran.out, ran.err]).toEqual(["", []])
}

/** This checkout's root: the folder the program under test is in. */
const checkout = new URL("../../../../../", import.meta.url).pathname

/** A folder of its own under a folder of this checkout, removed when the case ends. */
const plantedIn = (under: string) =>
  Effect.fn("HookCommandTest.planted")(function* (
    files: R.ReadonlyRecord<string, string>
  ): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const scratch = path.join(checkout, under)
    yield* fs.makeDirectory(scratch, { recursive: true })
    const folder = yield* fs.makeTempDirectoryScoped({ directory: scratch, prefix: "hook-command-" })
    yield* Effect.forEach(R.toEntries(files), ([name, text]) => fs.writeFileString(path.join(folder, name), text), {
      concurrency: 1,
      discard: true
    })
    return folder
  })

/** A folder of its own under this checkout's git-ignored `.scratch/`, removed when the case ends. */
const planted = plantedIn(".scratch")

/**
 * A folder of its own under this checkout's git-ignored `.scratch/dist/`, which `.oxfmtrc.json` ignores (its pattern
 * for every `dist` folder), removed when the case ends.
 */
const plantedUnformatted = plantedIn(".scratch/dist")

const header = "/**\n * A module.\n *\n * @packageDocumentation\n */\n\n"

/**
 * What every case runs with. The edit hook's record is none: no case writes the clone's record, and a case about the
 * record gives the hook a file in its own folder (`recordedAt`).
 */
const services = Layer.mergeAll(NodeServices.layer, HookIO.layer, EditRecords.layerNone).pipe(
  Layer.provideMerge(Digest.layerWebCrypto)
)

layer(services, { timeout: "60 seconds" })("hook bash, run as Claude Code runs it", (it) => {
  it.effect(
    "refuses gh pr create and gh pr edit --body with the line to write, on standard error, with exit 2",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Services> {
      const create = yield* hooked({ hook: "bash", stdin: bash("gh pr create --fill") })
      const body = yield* hooked({ hook: "bash", stdin: bash("gh pr edit 12 --body x") })
      assertFailure(create.ended, HookRefused.make({}))
      assertFailure(body.ended, HookRefused.make({}))
      expect(HookRefused.make({})[Runtime.errorExitCode]).toBe(2)
      expect(create.err).toEqual([O.getOrThrow(prHookOutput(bash("gh pr create --fill")))])
      expect(body.err).toEqual([O.getOrThrow(prHookOutput(bash("gh pr edit 12 --body x")))])
      expect([create.out, body.out]).toEqual(["", ""])
      expect(
        Str.includes("bun run beep pr open --title '<title>' --body-file <file.md>")(A.join(create.err, "\n"))
      ).toBe(true)
      expect(Str.includes("bun run beep pr body 12 --body-file")(A.join(body.err, "\n"))).toBe(true)
    })
  )

  it.effect(
    "refuses the pushes kept for Benjamin, a force, main and a tag, with exit 2",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Services> {
      const runs = yield* Effect.forEach(
        ["git push --force", "git push origin main", "git push origin v0.7.0"],
        (command) => hooked({ hook: "bash", stdin: bash(command), env: R.singleton("HOME", "/home/someone") }),
        { concurrency: 1 }
      )
      A.forEach(runs, (ran) => {
        assertFailure(ran.ended, HookRefused.make({}))
        expect(ran.out).toBe("")
      })
      const rule =
        'CLAUDE.md: never push to `main` or a `release/*` branch, force-push or push a tag unless Benjamin asks in that message, and then he runs that push himself.\nPush the branch you work on instead: `git push -u origin <branch>`, then `bun run beep pr open` (CLAUDE.md, "Finished work becomes a pull request").'
      expect(A.map(runs, (ran) => ran.err)).toEqual([
        [`Refused: a force push (\`--force\`). ${rule}`],
        [`Refused: a push to \`main\`. ${rule}`],
        [`Refused: a push to the tag \`v0.7.0\`. ${rule}`]
      ])
    })
  )

  it.effect(
    "says nothing and exits 0 for a Bash call that names neither, a pull request it lets through and a payload that is not JSON",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Services> {
      const runs = yield* Effect.forEach(
        [bash("ls -la"), bash("gh pr view 12"), "gh pr create, not json"],
        (stdin) => hooked({ hook: "bash", stdin }),
        { concurrency: 1 }
      )
      A.forEach(runs, silent)
    })
  )
})

/** What the law hooks are given to judge: a file each refuses, a file none refuses, and one no law reads. */
const editedFiles = {
  "fallbacks.ts": `${header}export const a = (x?: number, y?: number) => (x ?? 0) + (y ?? 0)\n`,
  "good.ts": `${header}export const one = 1\n`,
  "notes.md": "# notes\n"
}

/** A checkout of its own with a stand-in program for `hook <name>`. */
const otherCheckout = Effect.fn("HookCommandTest.otherCheckout")(function* (
  program = 'console.error("said by its own checkout")\nprocess.exit(2)\n'
): Effect.fn.Return<
  string,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "hook-command-other-" })
  const files = {
    "packages/x/src/a.ts": "export const a = 1\n",
    "packages/tooling/tool/cli/src/commands/Hook/Hook.command.ts":
      'Command.make("defaults", {}, () => run)\nCommand.make("idioms", {}, () => run)\n',
    "packages/tooling/tool/cli/src/bin.main.ts": program
  }
  yield* Effect.forEach(
    R.toEntries(files),
    ([name, text]) =>
      fs
        .makeDirectory(path.dirname(path.join(root, name)), { recursive: true })
        .pipe(Effect.andThen(fs.writeFileString(path.join(root, name), text))),
    { concurrency: 1, discard: true }
  )
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  yield* spawner.exitCode(ChildProcess.make("git", ["init", "-q", "-b", "main"], { cwd: root }))
  return root
})

layer(services, { timeout: "120 seconds" })("the hooks after an edit, run as Claude Code runs them", (it) => {
  it.effect(
    "hook shapes says its laws' words on standard error for a file of this checkout they refuse, with exit 2",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const folder = yield* planted(editedFiles)
      const ran = yield* hooked({ hook: "shapes", stdin: edit(path.join(folder, "fallbacks.ts")) })
      const file = path.relative(checkout, path.join(folder, "fallbacks.ts"))
      assertFailure(ran.ended, HookRefused.make({}))
      expect(ran.out).toBe("")
      expect(ran.err).toEqual([
        `${file}  dual:check: 1 places where 0 are allowed, at lines 7; write ${dualPlainSpec.instead}\n1 new breaks in 1 files`
      ])
    }, Effect.scoped)
  )

  it.effect(
    "hook idioms suggests match APIs on stdout and exits successfully",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const folder = yield* planted({
        "select.ts": `${header}export function select(value: number) { switch (value) { case 1: return true; default: return false } }\n`
      })
      const file = path.join(folder, "select.ts")
      const ran = yield* hooked({ hook: "idioms", stdin: edit(file) })
      assertSuccess(ran.ended, undefined)
      expect(ran.err).toEqual([])
      expect(ran.out).toContain("additionalContext")
      expect(ran.out).toContain("a switch statement")
      expect(ran.out).toContain("effect/Match")
    }, Effect.scoped)
  )

  it.effect(
    "hook idioms advises on collection, parsing and path policies while simple operations stay quiet",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const imports =
        'import * as A from "effect/Array"\nimport * as O from "effect/Option"\nimport * as Str from "effect/String"\n'
      const folder = yield* planted({
        "policies.ts":
          header +
          imports +
          A.join(
            [
              "const found = A.getSomes(A.map(rows, readRow))",
              "function read(text: string) {",
              "  const one = primary(text); if (O.isSome(one)) return show(one.value)",
              "  const two = secondary(text); if (O.isSome(two)) return show(two.value)",
              "  return text",
              "}",
              'const kept = !Str.startsWith("qa/")(file) && !Str.startsWith("session/")(file)'
            ],
            "\n"
          ),
        "plain.ts":
          header +
          imports +
          A.join(
            [
              "const found = A.getSomes(options)",
              "const indexed = A.getSomes(A.map(rows, (row, index) => readAt(row, index)))",
              "function read(text: string) { const one = primary(text); if (O.isSome(one)) return one.value }",
              "function forwards(text: string) { const a = first(text); if (O.isSome(a)) return a; const b = next(text); if (O.isSome(b)) return b }",
              'const kept = Str.endsWith(".md")(file)',
              "// A.getSomes(A.map(rows, read))"
            ],
            "\n"
          )
      })
      const ran = yield* hooked({ hook: "idioms", stdin: edit(path.join(folder, "policies.ts")) })
      assertSuccess(ran.ended, undefined)
      expect(ran.out).toContain("Filter.fromPredicateOption")
      expect(ran.out).toContain("Match.whenFilter")
      expect(ran.out).toContain("PathFilter.select")
      const plain = yield* hooked({ hook: "idioms", stdin: edit(path.join(folder, "plain.ts")) })
      silent(plain)
    }, Effect.scoped)
  )

  it.effect(
    "hook idioms advises on native clock differences and arithmetic over imported time projections",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const folder = yield* planted({
        "age.ts": `${header}import * as Utc from "effect/DateTime"
import * as Span from "effect/Duration"
export const elapsed = (a: Utc.Utc, b: Utc.Utc) => Utc.toEpochMillis(b) - Utc.toEpochMillis(a)
export const timeout = (d: Span.Duration) => Span.toMillis(d) + 1000
`,
        "wall.ts": `${header}export const age = (since: number) => Date.now() - since
export const elapsed = () => { const first = globalThis.Date.now(); const last = new Date().getTime(); return last - first }
`
      })
      const age = yield* hooked({ hook: "idioms", stdin: edit(path.join(folder, "age.ts")) })
      const wall = yield* hooked({ hook: "idioms", stdin: edit(path.join(folder, "wall.ts")) })
      assertSuccess(age.ended, undefined)
      assertSuccess(wall.ended, undefined)
      expect(age.out).toContain("DateTime.distance")
      expect(age.out).toContain("Duration.Order")
      expect(wall.out).toContain("Line 7  Use DateTime.now")
      expect(wall.out).toContain("Line 8  Use DateTime.now")
      expect(wall.out).toContain("Clock.monotonicTimeNanos")
    }, Effect.scoped)
  )

  it.effect(
    "hook idioms respects local clock bindings and leaves conversions and nonnumeric uses alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const source = `${header}import * as Utc from "effect/DateTime"
import * as Span from "effect/Duration"
`
      const folder = yield* planted({
        "wire.ts": `${source}export const wire = (a: Utc.Utc) => ({ asOf: Utc.toEpochMillis(a), written: Date.now() })
export const format = (a: Utc.Utc, suffix: string) => Utc.toEpochMillis(a) + suffix
export const checked = (a: Utc.Utc) => Utc.toEpochMillis(a) === 0 || Date.now() != null || Span.toMillis(Span.zero) < null
export const text = "Date.now() - 1"
`,
        "scopes.ts": `${source}export const local = (Utc: { toEpochMillis(n: number): number }) => Utc.toEpochMillis(3) - 1
export const clock = ({ Date }: { Date: { now(): number } }) => Date.now() - 1
export const shadowed = () => { const Span = { toMillis: (n: number) => n }; return Span.toMillis(3) - 1 }
export const unshadowed = (a: Utc.Utc) => Utc.toEpochMillis(a) - 1
`
      })
      const wire = yield* hooked({ hook: "idioms", stdin: edit(path.join(folder, "wire.ts")) })
      const scopes = yield* hooked({ hook: "idioms", stdin: edit(path.join(folder, "scopes.ts")) })
      silent(wire)
      assertSuccess(scopes.ended, undefined)
      expect(scopes.out).toContain("Line 12  Use DateTime.distance")
      expect(scopes.out).not.toContain("Line 9  ")
      expect(scopes.out).not.toContain("Line 10  ")
      expect(scopes.out).not.toContain("Line 11  ")
    }, Effect.scoped)
  )

  it.effect(
    "hook idioms renders its own hint for an edit in another checkout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const externalContext = json({
        hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: "Message from the other checkout" }
      })
      const other = yield* otherCheckout(`console.log(${json(externalContext)})\n`)
      const clean = yield* hooked({ hook: "idioms", stdin: edit(path.join(other, "packages/x/src/a.ts")) })
      silent(clean)

      const changed = path.join(other, "packages/x/src/checkout-note\nextra.ts")
      yield* fs.writeFileString(changed, `${header}export function select(value: number) { switch (value) {} }\n`)
      const ran = yield* hooked({ hook: "idioms", stdin: edit(changed) })
      assertSuccess(ran.ended, undefined)
      expect(ran.err).toEqual([])
      expect(ran.out).toContain("Line 7  a switch statement")
      expect(ran.out).toContain("effect/Match")
      expect(ran.out).not.toContain("Message from the other checkout")
      expect(ran.out).not.toContain("checkout-note")
    }, Effect.scoped)
  )

  it.effect(
    "hook defaults and hook idioms say the words of the file's own checkout's program, with exit 2",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const other = yield* otherCheckout()
      const runs = yield* Effect.forEach(
        ["defaults", "idioms"],
        (hook) => hooked({ hook, stdin: edit(`${other}/packages/x/src/a.ts`) }),
        { concurrency: 1 }
      )
      A.forEach(runs, (ran) => {
        assertFailure(ran.ended, HookRefused.make({}))
        expect([ran.out, ran.err]).toEqual(["", ["said by its own checkout"]])
      })
    }, Effect.scoped)
  )

  it.effect(
    "each says nothing and exits 0 for an edit that passes, an ending no law reads, a file that is gone and a payload that is not JSON",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const folder = yield* planted(editedFiles)
      const payloads = [
        edit(path.join(folder, "good.ts")),
        edit(path.join(folder, "notes.md")),
        edit(path.join(folder, "gone.ts")),
        "not json"
      ]
      const runs = yield* Effect.forEach(
        A.flatMap(["defaults", "shapes", "idioms"], (hook) => A.map(payloads, (stdin) => ({ hook, stdin }))),
        hooked,
        { concurrency: 1 }
      )
      A.forEach(runs, silent)
    }, Effect.scoped)
  )
})

/** The three hooks `hook edit` replaces, in the order it says their words. */
const lawHookNames = A.make("defaults", "shapes", "idioms")

/** The hint text a hook printed on standard output as Claude Code's JSON; empty when it printed none. */
const hintOf = (out: string): string =>
  IdiomHookOutput.FromJson.decodeOption(Str.trim(out)).pipe(
    O.map((said) => said.hookSpecificOutput.additionalContext),
    O.getOrElse(() => "")
  )

/**
 * `hook edit` said what the three hooks say, one after another, on the file it wrote: the same exit; on a refusal,
 * their words on standard error with the idioms hint after a blank line; otherwise the same hint on standard output.
 */
const sameAsThree = (ran: { readonly once: Hooked; readonly three: ReadonlyArray<Hooked> }) => {
  const words = A.join(
    A.flatMap(ran.three, (three) => three.err),
    "\n"
  )
  const hint = A.join(
    A.map(ran.three, (three) => hintOf(three.out)),
    ""
  )
  if (A.some(ran.three, (three) => Result.isFailure(three.ended))) {
    assertFailure(ran.once.ended, HookRefused.make({}))
    expect(ran.once.out).toBe("")
    expect(A.join(ran.once.err, "\n")).toBe(Str.isEmpty(hint) ? words : `${words}\n\n${hint}`)
    return
  }
  assertSuccess(ran.once.ended, undefined)
  expect(ran.once.err).toEqual([])
  expect(ran.once.out).toBe(
    A.join(
      A.map(ran.three, (three) => three.out),
      ""
    )
  )
}

/** `hook edit` on a file, then the three hooks on the file it left: what each said, and the file's text after. */
const editedThenThree = Effect.fn("HookCommandTest.editedThenThree")(function* (
  file: string
): Effect.fn.Return<
  { readonly once: Hooked; readonly three: ReadonlyArray<Hooked>; readonly text: string },
  PlatformError.PlatformError,
  Services
> {
  const fs = yield* FileSystem.FileSystem
  const once = yield* hooked({ hook: "edit", stdin: edit(file) })
  const three = yield* Effect.forEach(lawHookNames, (hook) => hooked({ hook, stdin: edit(file) }), { concurrency: 1 })
  const text = yield* fs.readFileString(file)
  return { once, three, text }
})

/** What this checkout's oxfmt prints for `text` given on standard input under the file's path from the root. */
const oxfmtOf = Effect.fn("HookCommandTest.oxfmtOf")(
  function* (input: { readonly file: string; readonly text: string }): Effect.fn.Return<string, RepoError, Repo> {
    const repo = yield* Repo
    const answer = yield* repo.run(
      repo.join(checkout, "node_modules", ".bin", "oxfmt"),
      [`--stdin-filepath=${repo.relative(input.file, checkout)}`],
      { cwd: checkout, stdin: input.text }
    )
    return answer.stdout
  },
  within(Repo.layer({ cwd: checkout }))
)

/** The source of a file the idioms hint reads: one switch statement, on one line, which oxfmt spreads out. */
const switchSource = `${header}export function select(value: number) { switch (value) { case 1: return true; default: return false } }\n`

/** A function of two plain values, which the dual law refuses, spaced as oxfmt would not leave it. */
const spacedFallbacks = "export const a = (x?: number,   y?: number) => (x ?? 0) + (y ?? 0);\n"

/** The program of another checkout that makes every hook: it says so and exits 1 for `edit`, 2 for the others. */
const failingEdit = 'console.error("said by its own checkout")\nprocess.exit(process.argv[3] === "edit" ? 1 : 2)\n'

/** Another checkout whose `Hook.command.ts` makes `hook edit` beside `hook defaults` and `hook idioms`. */
const otherCheckoutWithEdit = Effect.fn("HookCommandTest.otherCheckoutWithEdit")(function* (
  program: string
): Effect.fn.Return<
  string,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* otherCheckout(program)
  yield* fs.writeFileString(
    path.join(root, "packages/tooling/tool/cli/src/commands/Hook/Hook.command.ts"),
    'Command.make("defaults", {}, () => run)\nCommand.make("idioms", {}, () => run)\nCommand.make("edit", {}, () => run)\n'
  )
  return root
})

layer(services, { timeout: "120 seconds" })("hook edit, run as Claude Code runs it", (it) => {
  it.effect.each([
    { fixture: "a file the dual law refuses", source: editedFiles["fallbacks.ts"], refused: true, hinted: false },
    { fixture: "a switch the idioms hint names", source: switchSource, refused: false, hinted: true },
    { fixture: "a file oxfmt changes", source: `${header}export const one   =  1;\n`, refused: false, hinted: false },
    { fixture: "a refused file oxfmt changes", source: `${header}${spacedFallbacks}`, refused: true, hinted: false },
    {
      fixture: "a refused file that holds a switch",
      source: `${header}${spacedFallbacks}export function select(value: number) { switch (value) { case 1: return true; default: return false } }\n`,
      refused: true,
      hinted: true
    }
  ])(
    "on $fixture, writes what oxfmt prints and says what the three hooks say on it, the hint after any refusal",
    Effect.fnUntraced(function* ({
      source,
      refused,
      hinted
    }): Effect.fn.Return<void, PlatformError.PlatformError | RepoError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const folder = yield* planted({ "edited.ts": source })
      const file = path.join(folder, "edited.ts")
      const expected = yield* oxfmtOf({ file, text: source })
      const ran = yield* editedThenThree(file)
      sameAsThree(ran)
      expect(ran.text).toBe(expected)
      expect(A.isReadonlyArrayNonEmpty(ran.once.err)).toBe(refused)
      expect(Str.includes("effect/Match")(`${A.join(ran.once.err, "\n")}${ran.once.out}`)).toBe(hinted)
    }, Effect.scoped)
  )

  it.effect(
    "lets the parent render advice on a pass and keeps the child's advice on a refusal",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
        vi.stubEnv("BEEP_EDIT_HARNESS", relayHarness)
        const path = yield* Path.Path
        const folder = yield* planted({ "pass.ts": switchSource, "refuse.ts": switchSource + spacedFallbacks })
        const passed = yield* hooked({ hook: "edit", stdin: edit(path.join(folder, "pass.ts")) })
        assertSuccess(passed.ended, undefined)
        expect(passed.out).toContain(relayHarness)
        expect(passed.out).not.toContain("effect/Match")
        const refused = yield* hooked({ hook: "edit", stdin: edit(path.join(folder, "refuse.ts")) })
        assertFailure(refused.ended, HookRefused.make({}))
        expect(A.join(refused.err, "\n")).toContain("effect/Match")
        expect(refused.out).toContain(relayHarness)
      },
      Effect.scoped,
      Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs()))
    )
  )

  it.effect(
    "leaves a file .oxfmtrc.json ignores as it was written, and still says what the three hooks say",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const written = `${header}export const one   =  1;\n`
      const folder = yield* plantedUnformatted({ "ignored.ts": written })
      const ran = yield* editedThenThree(path.join(folder, "ignored.ts"))
      sameAsThree(ran)
      expect(ran.text).toBe(written)
    }, Effect.scoped)
  )

  it.effect(
    "never fails: a payload that is not JSON, a file that is gone, outside a checkout, of another ending or that oxfmt cannot read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | RepoError,
      Services | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const broken = `${header}export const = ;\n`
      const folder = yield* planted({ "broken.ts": broken, "data.json": '{"a":1}', "notes.md": "#   notes\n" })
      const outside = yield* fs.makeTempDirectoryScoped({ prefix: "hook-command-outside-" })
      const loose = `${header}export const one   =  1;\n`
      yield* fs.writeFileString(path.join(outside, "loose.ts"), loose)
      const data = yield* oxfmtOf({ file: path.join(folder, "data.json"), text: '{"a":1}' })
      const quiet = yield* Effect.forEach(
        [
          "not json",
          json({ tool_name: "Write" }),
          edit(path.join(folder, "gone.ts")),
          edit(path.join(folder, "notes.md")),
          edit(path.join(folder, "data.json")),
          edit(path.join(outside, "loose.ts"))
        ],
        (stdin) => hooked({ hook: "edit", stdin }),
        { concurrency: 1 }
      )
      A.forEach(quiet, silent)
      const texts = yield* Effect.forEach(
        [path.join(folder, "data.json"), path.join(folder, "notes.md"), path.join(outside, "loose.ts")],
        (file) => fs.readFileString(file),
        { concurrency: 1 }
      )
      expect(texts).toEqual([data, "#   notes\n", loose])
      const unread = yield* editedThenThree(path.join(folder, "broken.ts"))
      sameAsThree(unread)
      expect(unread.text).toBe(broken)
    }, Effect.scoped)
  )

  it.effect(
    "hands a file in another checkout to that checkout's own hook edit, and renders the idioms hint here",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const refusing = yield* otherCheckoutWithEdit('console.error("said by its own checkout")\nprocess.exit(2)\n')
      const refused = yield* hooked({ hook: "edit", stdin: edit(path.join(refusing, "packages/x/src/a.ts")) })
      assertFailure(refused.ended, HookRefused.make({}))
      expect([refused.out, refused.err]).toEqual(["", ["said by its own checkout"]])
      const externalContext = json({
        hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: "Message from the other checkout" }
      })
      const passing = yield* otherCheckoutWithEdit(`console.log(${json(externalContext)})\n`)
      const clean = yield* hooked({ hook: "edit", stdin: edit(path.join(passing, "packages/x/src/a.ts")) })
      silent(clean)
      const switching = path.join(passing, "packages/x/src/select.ts")
      yield* fs.writeFileString(switching, switchSource)
      const hinted = yield* hooked({ hook: "edit", stdin: edit(switching) })
      assertSuccess(hinted.ended, undefined)
      expect(hinted.err).toEqual([])
      expect(hinted.out).toContain("effect/Match")
      expect(hinted.out).not.toContain("Message from the other checkout")
    }, Effect.scoped)
  )

  it.effect(
    "falls back to the three hooks of another checkout whose hook edit exits neither 0 nor 2, and says what they say",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const other = yield* otherCheckoutWithEdit(failingEdit)
      const ran = yield* editedThenThree(path.join(other, "packages/x/src/a.ts"))
      sameAsThree(ran)
      expect(ran.once.err).toEqual(["said by its own checkout\nsaid by its own checkout"])
    }, Effect.scoped)
  )

  it.effect(
    "falls back to the three hooks of another checkout that makes no hook edit, and says what they say",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const other = yield* otherCheckout()
      const ran = yield* editedThenThree(path.join(other, "packages/x/src/a.ts"))
      sameAsThree(ran)
      assertFailure(ran.once.ended, HookRefused.make({}))
      expect(ran.once.err).toEqual(["said by its own checkout\nsaid by its own checkout"])
      expect(ran.text).toBe("export const a = 1\n")
    }, Effect.scoped)
  )
})

const schemaSource = A.join(
  ['import * as S from "effect/Schema";', "export const Wire = S.Struct({", "  timeoutMs: S.Number,", "});", ""],
  "\n"
)

layer(services, { timeout: "60 seconds" })("hook schema-idiom, run as Claude Code runs it", (it) => {
  it.effect(
    "hints a schema field once on standard output, then says nothing; a state file that is a link is never followed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const folder = yield* planted({ "wire.ts": schemaSource })
      const runtime = yield* fs.makeTempDirectoryScoped({ prefix: "hook-command-runtime-" })
      const payload = json({
        session_id: "s1",
        tool_name: "Write",
        tool_input: { file_path: path.join(folder, "wire.ts"), content: schemaSource }
      })
      const first = yield* hooked({
        hook: "schema-idiom",
        stdin: payload,
        env: R.singleton("XDG_RUNTIME_DIR", runtime)
      })
      const again = yield* hooked({
        hook: "schema-idiom",
        stdin: payload,
        env: R.singleton("XDG_RUNTIME_DIR", runtime)
      })
      const target = path.join(runtime, "target.json")
      yield* fs.writeFileString(target, "{}")
      yield* fs.symlink(target, path.join(runtime, "link.json"))
      const linked = yield* hooked({
        hook: "schema-idiom",
        stdin: payload,
        env: { XDG_RUNTIME_DIR: runtime, BEEP_SCHEMA_IDIOM_STATE: path.join(runtime, "link.json") }
      })
      expect(Result.isSuccess(first.ended)).toBe(true)
      expect(first.err).toEqual([])
      expect(Str.includes("timeoutMs")(first.out)).toBe(true)
      expect(Str.endsWith("\n")(first.out)).toBe(true)
      silent(again)
      silent(linked)
      const untouched = yield* fs.readFileString(target)
      expect(untouched).toBe("{}")
    }, Effect.scoped)
  )

  it.effect(
    "says nothing and exits 0 for a file it does not read and a payload that is not JSON",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const folder = yield* planted({ "notes.md": "timeoutMs: S.Number\n" })
      const runs = yield* Effect.forEach(
        [edit(path.join(folder, "notes.md")), "not json"],
        (stdin) => hooked({ hook: "schema-idiom", stdin }),
        { concurrency: 1 }
      )
      A.forEach(runs, silent)
    }, Effect.scoped)
  )
})

/** A function whose comment the hazards law's fix lowers: `Hazard:` becomes `hazard:`. */
const hazardBody = "export const f = () => {\n  // Hazard: spelt with a capital.\n  return 1\n}\n"

/** What the agent is told when the hook wrote the hazards law's fix and oxfmt's formatting. */
const hazardNotice =
  "The hook changed this file after your edit: it applied the safe fixes of hazards (1 place) and formatted it. The file on disk now differs from what you wrote, so read it before your next edit."

/** The record's file and every line in it, each read back. */
const recordsIn = Effect.fn("HookCommandTest.recordsIn")(function* (
  file: string
): Effect.fn.Return<
  { readonly text: string; readonly lines: ReadonlyArray<EditRecord> },
  PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(file)
  const lines = yield* Effect.forEach(
    A.filter(Str.split("\n")(text), Str.isNonEmpty),
    (line) => EditRecord.FromJson.decodeEffect(line),
    {
      concurrency: 1
    }
  )
  return { text, lines }
})

/** A record file of its own for a case, in a folder removed when the case ends. */
const recordFile = Effect.fn("HookCommandTest.recordFile")(function* (): Effect.fn.Return<
  string,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const folder = yield* fs.makeTempDirectoryScoped({ prefix: "hook-command-record-" })
  return path.join(folder, "beep", "edit-hook.ndjson")
})

/** Runs a hook with its record in `file`, in place of the none every case has. */
const recordedAt = (file: string) => within(EditRecords.layerAt(file))

/** Each law of a record line, as the case compares it. */
const countsOf = (line: EditRecord) =>
  A.map(line.laws, ({ law, fixed, refusedLines }) => [law, fixed, refusedLines] as const)

layer(services, { timeout: "120 seconds" })("hook edit's fixes, notice and record", (it) => {
  it.effect(
    "delivers a refusal with unknown timing when a child returns an unreadable record",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Services | Scope.Scope
    > {
      const path = yield* Path.Path
      const other = yield* otherCheckoutWithEdit(
        `console.log("${relayHarness} invalid")\nconsole.error("refused in child")\nprocess.exit(2)\n`
      )
      const record = yield* recordFile()
      const reply = yield* hooked({ hook: "edit", stdin: edit(path.join(other, "packages/x/src/a.ts")) }).pipe(
        recordedAt(record)
      )
      assertFailure(reply.ended, HookRefused.make({}))
      expect([reply.err, reply.out]).toEqual([["refused in child"], ""])
      const { lines } = yield* recordsIn(record)
      expect(A.map(lines, (line) => [line.outcome, line.diagnostic, line.hookDigest])).toEqual([
        ["Refused", O.none(), O.none()]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "writes the hazards law's fix and the formatting once, tells the agent, and records the counts and no path",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | RepoError | S.SchemaError,
      Services | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const original = `${header}${hazardBody}export const one   =  1;\n`
      const folder = yield* planted({ "edited.ts": original })
      const file = path.join(folder, "edited.ts")
      const record = yield* recordFile()
      const ran = yield* hooked({ hook: "edit", stdin: edit(file) }).pipe(recordedAt(record))
      const expected = yield* oxfmtOf({
        file,
        text: `${header}${Str.replace("Hazard:", "hazard:")(hazardBody)}export const one = 1\n`
      })
      const text = yield* fs.readFileString(file)
      assertSuccess(ran.ended, undefined)
      expect([ran.err, hintOf(ran.out), text]).toEqual([[], hazardNotice, expected])
      const said = yield* recordsIn(record)
      const size = Utf8.size(original)
      expect(A.map(said.lines, (line) => line.fileBytes)).toEqual([O.some(size)])
      const measured = A.map(said.lines, (line) => O.isSome(line.peak))
      expect(A.map(said.lines, (line) => O.isSome(line.startRss))).toEqual(measured)
      expect(A.getSomes(A.map(said.lines, (line) => line.hookDigest))).toHaveLength(1)
      expect(A.map(said.lines, (line) => [line.outcome, line.fixEnd, line.ending, countsOf(line)])).toEqual([
        ["Passed", "Settled", O.some("ts"), [["hazards", 1, 0]]]
      ])
      expect(
        A.filter([path.basename(folder), "edited", "Hazard", "hazard:"], (word) => Str.includes(word)(said.text))
      ).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "with a refusal too, says the refusals, then the notice, then the idioms hint, with exit 2",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Services | Scope.Scope
    > {
      const path = yield* Path.Path
      const switching =
        "export function select(value: number) { switch (value) { case 1: return true; default: return false } }\n"
      const folder = yield* planted({ "edited.ts": `${header}${spacedFallbacks}${hazardBody}${switching}` })
      const record = yield* recordFile()
      const ran = yield* hooked({
        hook: "edit",
        stdin: edit(path.join(folder, "edited.ts"))
      }).pipe(recordedAt(record))
      assertFailure(ran.ended, HookRefused.make({}))
      expect(ran.out).toBe("")
      const said = A.join(ran.err, "\n")
      const at = A.map(["dual:check", "The hook changed this file", "effect/Match"], (words) =>
        O.getOrElse(Str.indexOf(words)(said), () => -1)
      )
      expect(A.every(at, (index) => index >= 0)).toBe(true)
      expect(at).toEqual(A.sort(at, Order.Number))
      const { lines } = yield* recordsIn(record)
      expect(A.map(lines, (line) => line.outcome)).toEqual(["Refused"])
      expect(A.flatMap(lines, (line) => A.take(countsOf(line), 1))).toEqual([["hazards", 1, 0]])
      expect(A.some(A.flatMap(lines, countsOf), ([, , refusedLines]) => refusedLines > 0)).toBe(true)
      const diagnostics = A.getSomes(A.map(lines, (entry) => entry.diagnostic))
      const first = Str.includes("and may hold ")(said) ? "defaults" : "shapes"
      expect(A.map(diagnostics, (entry) => entry.first)).toEqual([O.some(first)])
    }, Effect.scoped)
  )

  it.effect(
    "returns each local file's ownership advice once in patch order beside a refusal",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Cause.NoSuchElementError,
        Services | Scope.Scope
      > {
        vi.stubEnv("BEEP_EDIT_HARNESS", "cursor")
        const path = yield* Path.Path
        const source = `${header}import * as S from "effect/Schema"

class Wire extends S.Class<Wire>("Wire")({ value: S.String }) {}
export const read = S.decodeEffect(Wire)
`
        const folder = yield* plantedIn(".data")({
          "second.ts": source,
          "bad.ts": `${header}${spacedFallbacks}`,
          "first.ts": source,
          "clean.ts": `${header}export const count = 1\n`
        })
        const files = A.map(
          ["second.ts", "bad.ts", "first.ts", "clean.ts"],
          (name) => `*** Update File: ${path.join(folder, name)}`
        )
        const record = yield* recordFile()
        const stdin = json({ tool_input: { patch: A.join(files, "\n") } })
        const ran = yield* hooked({ hook: "edit", stdin }).pipe(recordedAt(record))
        assertSuccess(ran.ended, undefined)
        const context = CursorEditReply.FromJson.decodeOption(ran.out)
        const reply = yield* Effect.fromOption(context)
        expect(reply.additional_context).toMatch(
          /second\.ts:\d+  Use Wire\.decodeEffect[\s\S]*dual:check[\s\S]*first\.ts:\d+  Use Wire\.decodeEffect/
        )
        expect(Str.split("Use Wire.decodeEffect")(reply.additional_context)).toHaveLength(3)
        const { lines } = yield* recordsIn(record)
        expect(A.map(lines, (line) => line.outcome)).toEqual(["Passed", "Refused", "Passed", "Passed"])
        expect(A.map(lines, (line) => line.programBuilt)).toEqual([
          O.some(true),
          O.some(false),
          O.some(true),
          O.some(false)
        ])
        expect(A.map(lines, ({ ms }) => O.isSome(ms.advice))).toEqual([true, false, true, false])
        expect(A.every(lines, ({ ms }) => O.isSome(ms.format) && O.isSome(ms.laws) && O.isSome(ms.types))).toBe(true)
      },
      Effect.scoped,
      Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs()))
    )
  )

  it.effect(
    "prints the advice of a patch's files as one JSON object, in file order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const lower = Str.replace(header, `${header}export const one = 1\n\n`)(switchSource)
      const folder = yield* planted({
        "second.ts": lower,
        "clean.ts": editedFiles["good.ts"],
        "first.ts": switchSource
      })
      const files = A.map(["second.ts", "clean.ts", "first.ts"], (name) => path.join(folder, name))
      const patch = A.join(
        A.map(files, (file) => `*** Update File: ${file}`),
        "\n"
      )
      const ran = yield* hooked({ hook: "edit", stdin: json({ tool_input: { patch } }) })
      assertSuccess(ran.ended, undefined)
      expect(ran.err).toEqual([])
      const alone = yield* Effect.forEach(files, (file) => hooked({ hook: "edit", stdin: edit(file) }), {
        concurrency: 1
      })
      const hints = A.filter(
        A.map(alone, (one) => hintOf(one.out)),
        Str.isNonEmpty
      )
      expect(hints).toHaveLength(2)
      expect(A.dedupe(hints)).toHaveLength(2)
      expect(hintOf(ran.out)).toBe(A.join(hints, "\n\n"))
    }, Effect.scoped)
  )

  it.effect(
    "says a passing file's advice on standard error beside another file's refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services | Scope.Scope> {
      const path = yield* Path.Path
      const folder = yield* planted({ "advice.ts": switchSource, "refuse.ts": `${header}${spacedFallbacks}` })
      const files = A.map(["advice.ts", "refuse.ts"], (name) => `*** Update File: ${path.join(folder, name)}`)
      const ran = yield* hooked({ hook: "edit", stdin: json({ tool_input: { patch: A.join(files, "\n") } }) })
      assertFailure(ran.ended, HookRefused.make({}))
      expect(ran.out).toBe("")
      expect(A.join(ran.err, "\n")).toMatch(/effect\/Match[\s\S]*dual:check/)
    }, Effect.scoped)
  )

  it.effect(
    "advises on one file after its laws, with the program's time apart from theirs",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Services | Scope.Scope
    > {
      const path = yield* Path.Path
      const folder = yield* plantedIn(".data")({
        "one.ts": `${header}import * as S from "effect/Schema"

class Wire extends S.Class<Wire>("Wire")({ value: S.String }) {}
export const read = S.decodeEffect(Wire)
`
      })
      const record = yield* recordFile()
      const ran = yield* hooked({ hook: "edit", stdin: edit(path.join(folder, "one.ts")) }).pipe(recordedAt(record))
      assertSuccess(ran.ended, undefined)
      expect(ran.out).toContain("Use Wire.decodeEffect for this schema operation.")
      const { lines } = yield* recordsIn(record)
      expect(A.map(lines, (line) => [line.programBuilt, O.isSome(line.ms.advice)])).toEqual([[O.some(true), true]])
    }, Effect.scoped)
  )

  it.effect(
    "keeps a refusal past Cursor's cut in the counts with delivery unknown",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, PlatformError.PlatformError | S.SchemaError, Services | Scope.Scope> {
        vi.stubEnv("BEEP_EDIT_HARNESS", "cursor")
        const path = yield* Path.Path
        const hints = A.makeBy(60, (i) => Str.replace("select(", `select${i}(`)(switchSource))
        const source = `${header}${spacedFallbacks}`
        const folder = yield* planted({ "first.ts": source, "hints.ts": A.join(hints, "\n"), "last.ts": source })
        const files = A.map(
          ["first.ts", "hints.ts", "last.ts"],
          (name) => `*** Update File: ${path.join(folder, name)}`
        )
        const record = yield* recordFile()
        const stdin = json({ tool_input: { patch: A.join(files, "\n") } })
        const ran = yield* hooked({ hook: "edit", stdin }).pipe(recordedAt(record))
        assertSuccess(ran.ended, undefined)
        const context = CursorEditReply.FromJson.decodeOption(ran.out)
        expect(O.map(context, (reply) => Str.length(reply.additional_context))).toEqual(O.some(cursorContextLimit))
        const { lines } = yield* recordsIn(record)
        const sizes = A.map([source, A.join(hints, "\n"), source], (text) => O.some(Utf8.size(text)))
        expect(A.map(lines, (line) => line.fileBytes)).toEqual(sizes)
        expect(A.dedupe(A.map(lines, (line) => line.startRss))).toHaveLength(1)
        expect(A.map(lines, (line) => [line.outcome, O.isSome(line.diagnostic)])).toEqual([
          ["Refused", true],
          ["Passed", false],
          ["Refused", false]
        ])
      },
      Effect.scoped,
      Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs()))
    )
  )

  it.effect(
    "records why an edit was skipped without recording its path or shell token",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Services | Scope.Scope
    > {
      const path = yield* Path.Path
      const folder = yield* planted({ "invalid.yml": "key: [\n" })
      const record = yield* recordFile()
      const shellBatch = "1234567890abcdef1234567890abcdef"
      const calls = [
        "not json",
        edit(path.join(folder, "other.txt")),
        edit(path.join(folder, "missing.ts")),
        json({ shellBatch, tool_input: { file_path: path.join(folder, "invalid.yml") } })
      ]
      const results = yield* Effect.forEach(
        calls,
        (stdin) => hooked({ hook: "edit", stdin }).pipe(recordedAt(record)),
        { concurrency: 1 }
      )
      const refused = yield* Effect.fromOption(A.last(results)).pipe(Effect.orDie)
      assertFailure(refused.ended, HookRefused.make({}))
      const { text, lines } = yield* recordsIn(record)
      expect(text).not.toContain(shellBatch)
      expect(text).not.toContain(folder)
      expect(A.map(lines, (line) => line.skipReason)).toEqual([
        O.some("InvalidPayload"),
        O.some("UnsupportedEnding"),
        O.some("MissingFile"),
        O.none()
      ])
      const hashes = A.getSomes(A.map(lines, (line) => line.observationHash))
      expect(hashes).toHaveLength(1)
      expect(hashes).not.toContain(shellBatch)
    }, Effect.scoped)
  )

  it.effect(
    "checks Python syntax without executing the edited program or formatting it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Services | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const source = "raise   RuntimeError('must never execute')\n"
      const folder = yield* planted({ "valid.py": source, "broken.py": "def broken(:\n" })
      const record = yield* recordFile()
      const valid = path.join(folder, "valid.py")
      const passed = yield* hooked({ hook: "edit", stdin: edit(valid) }).pipe(recordedAt(record))
      silent(passed)
      const text = yield* fs.readFileString(valid)
      expect(text).toBe(source)
      const refused = yield* hooked({ hook: "edit", stdin: edit(path.join(folder, "broken.py")) }).pipe(
        recordedAt(record)
      )
      assertFailure(refused.ended, HookRefused.make({}))
      expect(A.join(refused.err, "\n")).toContain("broken.py:1:")
      const { lines } = yield* recordsIn(record)
      expect(A.map(lines, (line) => [line.outcome, line.fixEnd, line.ending, countsOf(line)])).toEqual([
        ["Passed", "NotRun", O.some("py"), []],
        ["Refused", "NotRun", O.some("py"), [["python-edit", 0, 1]]]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "checks Markdown without formatting the file or running source fixes",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Services | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const folder = yield* planted({ "notes.md": "#   notes\n" })
      const record = yield* recordFile()
      const ran = yield* hooked({
        hook: "edit",
        stdin: edit(path.join(folder, "notes.md"))
      }).pipe(recordedAt(record))
      silent(ran)
      const text = yield* fs.readFileString(path.join(folder, "notes.md"))
      expect(text).toBe("#   notes\n")
      const { lines } = yield* recordsIn(record)
      expect(A.map(lines, (line) => [line.outcome, line.fixEnd, line.ending, countsOf(line)])).toEqual([
        ["Passed", "NotRun", O.some("md"), []]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "appends one line a call, and ends as before when its record cannot be written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Services | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const folder = yield* planted({
        "good.ts": `${header}export const one = 1\n`,
        "fixed.ts": `${header}${hazardBody}`
      })
      const record = yield* recordFile()
      const twice = yield* Effect.forEach(
        ["good.ts", "good.ts"],
        (name) => hooked({ hook: "edit", stdin: edit(path.join(folder, name)) }).pipe(recordedAt(record)),
        { concurrency: 1 }
      )
      A.forEach(twice, silent)
      const { lines } = yield* recordsIn(record)
      expect(A.map(lines, (line) => line.outcome)).toEqual(["Passed", "Passed"])
      const unwritable = yield* hooked({
        hook: "edit",
        stdin: edit(path.join(folder, "fixed.ts"))
      }).pipe(recordedAt(folder))
      assertSuccess(unwritable.ended, undefined)
      expect([unwritable.err, Str.startsWith("The hook changed this file")(hintOf(unwritable.out))]).toEqual([[], true])
      const fixed = yield* fs.readFileString(path.join(folder, "fixed.ts"))
      expect(Str.includes("// hazard:")(fixed)).toBe(true)
    }, Effect.scoped)
  )
})
