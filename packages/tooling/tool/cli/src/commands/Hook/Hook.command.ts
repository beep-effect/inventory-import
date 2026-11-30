/**
 * `hook`: the checks Claude Code's hooks run around an agent's tool calls, as commands. `.claude/settings.json` calls
 * each straight from the repository CLI (`bun packages/tooling/tool/cli/src/bin.main.ts hook <name>`); each reads
 * Claude Code's payload on standard input, says nothing and exits 0 when it has nothing to say or cannot read it, and
 * hands a refusal back to the agent on standard error with exit 2.
 *
 * - `hook bash`, before Bash: a pull request body written past the provenance footer, or a push CLAUDE.md keeps for
 *   Benjamin (DECISIONS, 2026-11-29, "the push guard").
 * - `hook defaults`, `hook shapes`, `hook idioms`, after an edit: the defaults law, the dual and shape-rules laws, and
 *   the seven idiom and failure laws, on the file edited, in its own checkout (`EditHook.task.ts`).
 * - `hook schema-idiom`, after an edit: hints only, and always exits 0.
 *
 * The one thing not to break: `hook bash` runs before every Bash call, so a payload that names neither `gh` and `pr`
 * nor `git` and `push` is let through before the guard is loaded, and every hook loads its laws only when it runs
 * (`bin.main.ts` loads only this group for `hook`). Another checkout's program is asked for a command by
 * `Command.make("<name>"` in this file, so each is made with its name written so.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { HookRefused } from "../../Cli.errors.ts"
import { bashMayRefuse } from "./Hook.rules.ts"
import type { LawHook } from "./Hook.schema.ts"
import { hereRepo, hookPayload, refuse, within } from "./Hook.task.ts"

/** What a hook needs: standard input and output, files, paths, processes and a digest. */
type HookServices =
  | Stdio.Stdio
  | FileSystem.FileSystem
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner
  | Digest.Digest

/** `hook bash`'s program: the guard is loaded only for a payload that may hold what it refuses. */
const bashHook = Effect.fn("Hook.bash")(function* (): Effect.fn.Return<void, HookRefused, HookServices> {
  const payload = yield* hookPayload
  if (!bashMayRefuse(payload)) return
  const said = yield* Effect.all(
    [Effect.promise(() => import("../Pr/PrHook.task.ts")), Effect.promise(() => import("../Pr/CheckedOut.service.ts"))],
    { concurrency: 1 }
  ).pipe(
    Effect.flatMap(([guard, checkedOut]) =>
      guard.prHookSays(payload).pipe(within(checkedOut.CheckedOutLive.pipe(Layer.provide(hereRepo))))
    ),
    Effect.catchCause((cause) =>
      Effect.logDebug("The Bash guard could not start; a hook never stops a command", cause).pipe(
        Effect.as(O.none<string>())
      )
    )
  )
  if (O.isSome(said)) return yield* refuse(said.value)
})

/** A hook after an edit that runs laws: they are loaded when it runs. */
const lawHook = (hook: LawHook) =>
  Effect.fn("Hook.law")(function* (): Effect.fn.Return<void, HookRefused, HookServices> {
    const payload = yield* hookPayload
    const edit = yield* Effect.promise(() => import("./EditHook.task.ts"))
    yield* edit.lawHookMain({ hook, payload })
  })

/** `hook schema-idiom`'s program: the scanner is loaded when it runs. */
const schemaIdiomHook = Effect.fn("Hook.schemaIdiom")(function* (): Effect.fn.Return<void, never, HookServices> {
  const payload = yield* hookPayload
  const edit = yield* Effect.promise(() => import("./EditHook.task.ts"))
  yield* edit.schemaIdiomHookSaid(payload)
})

/** `hook bash`. */
export const hookBashCommand = Command.make("bash", {}, () => bashHook()).pipe(
  Command.withDescription(
    "Before Bash: read Claude Code's payload on standard input and refuse, with exit 2, a pull request body without the footer or a push kept for Benjamin. Says nothing otherwise"
  )
)

/** `hook defaults`. */
export const hookDefaultsCommand = Command.make("defaults", {}, () => lawHook("defaults")()).pipe(
  Command.withDescription(
    "After an edit: run the defaults law on the .ts or .tsx file Claude Code's payload names, in its own checkout, and refuse with exit 2 when it refuses"
  )
)

/** `hook shapes`. */
export const hookShapesCommand = Command.make("shapes", {}, () => lawHook("shapes")()).pipe(
  Command.withDescription(
    "After an edit: run the dual and shape-rules laws on the .ts or .tsx file Claude Code's payload names, in its own checkout, and refuse with exit 2 when one refuses"
  )
)

/** `hook idioms`. */
export const hookIdiomsCommand = Command.make("idioms", {}, () => lawHook("idioms")()).pipe(
  Command.withDescription(
    "After an edit: run the seven idiom and failure laws on the code file Claude Code's payload names, in its own checkout, and refuse with exit 2 when one refuses"
  )
)

/** `hook schema-idiom`. */
export const hookSchemaIdiomCommand = Command.make("schema-idiom", {}, () => schemaIdiomHook()).pipe(
  Command.withDescription(
    "After an edit: hint, once a session, a schema field whose name reads as a richer value than its schema decodes to. Always exits 0"
  )
)

/** The `hook` group. */
export const hookCommand = Command.make("hook").pipe(
  Command.withDescription("The checks Claude Code's hooks run around a tool call, as commands"),
  Command.withSubcommands(
    A.make(hookBashCommand, hookDefaultsCommand, hookShapesCommand, hookIdiomsCommand, hookSchemaIdiomCommand)
  )
)
