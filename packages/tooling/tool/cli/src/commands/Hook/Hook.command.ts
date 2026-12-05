/**
 * `hook`: the checks Claude Code's hooks run around an agent's tool calls, as commands. `.claude/settings.json` calls
 * each straight from the repository CLI (`bun packages/tooling/tool/cli/src/bin.main.ts hook <name>`); each reads
 * Claude Code's payload on standard input, says nothing and exits 0 when it has nothing to say or cannot read it, and
 * hands a refusal back to the agent on standard error with exit 2.
 *
 * **Details**
 *
 * - `hook bash`, before Bash: a pull request body written past the provenance footer, a push CLAUDE.md keeps for
 *   Benjamin, or a root script that has left `package.json`, answered with the command to run instead.
 * - `hook defaults`, `hook shapes`, `hook idioms`, after an edit: the defaults law, the dual and shape-rules laws with
 *   `unions:check`, and the idiom and failure laws, on the file edited, in its own checkout (`EditHook.task.ts`). The idioms hook also
 * suggests match APIs when the edit contains a switch statement.
 * - `hook schema-idiom`, after an edit: hints only, and always exits 0.
 *
 * The one thing not to break: `hook bash` runs before every Bash call, so a payload that names neither `gh` and `pr`,
 * `git` and `push`, nor `bun run` and a script name (`bashMayRefuse`) is let through before the guard is loaded, and every hook loads its laws only when it runs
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
import { example } from "../../Door.data.ts"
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

/**
 * `hook bash`.
 *
 * @category programs
 */
export const hookBashCommand = Command.make("bash", {}, () => bashHook()).pipe(
  Command.withShortDescription(
    "Before Bash: read Claude Code's payload on standard input and refuse, with exit 2, a pull request body without the footer, a push kept for Benjamin, or a root script that has left package.json, with the command to run instead. Says nothing otherwise"
  ),
  Command.withDescription(
    'Before Bash: read a Claude Code PreToolUse payload for Bash on standard input and print the refusal for its command, if it has one: a pull request body without the footer (`gh pr create`, `gh pr edit` with a body) or a push kept for Benjamin (a force push, a push of every branch or tag, a push to `main`, a `release/*` branch or a tag, and a push that names no destination when the branch it would send is `main` or cannot be named). At the root it also answers a root script that has left `package.json` (`bun run docs:check`) with the command to run instead (`bun run beep docs check`); the script of a package, run from its folder, passes. It prints the refusal on standard error and exits 2, and prints nothing otherwise. `.claude/settings.json` calls it before every Bash call; it loads the guard only for a payload that names `gh` and `pr`, `git` and `push`, or `bun run` and a script name (DECISIONS, "the push guard")'
  ),
  example({
    words: "< payload.json",
    does: "Refuses with exit 2 a saved payload's pull request body without its footer, or a push kept for Benjamin"
  })
)

/**
 * `hook defaults`.
 *
 * @category programs
 */
export const hookDefaultsCommand = Command.make("defaults", {}, () => lawHook("defaults")()).pipe(
  Command.withShortDescription(
    "After an edit: run the defaults law on the .ts or .tsx file Claude Code's payload names, in its own checkout, and refuse with exit 2 when it refuses"
  ),
  Command.withDescription(
    "After an edit: read a Claude Code PostToolUse payload for an edit on standard input and run the defaults law on the one .ts or .tsx file edited, in its own checkout, and refuse with exit 2 when it refuses. A refusal is printed on standard error with exit 2; a file of another kind, a payload it cannot read or a failure of the hook itself says nothing and exits 0. A file in another checkout is judged by that checkout's own program."
  ),
  example({ words: "< payload.json", does: "Runs the defaults law on the file a saved payload names" })
)

/**
 * `hook shapes`.
 *
 * @category programs
 */
export const hookShapesCommand = Command.make("shapes", {}, () => lawHook("shapes")()).pipe(
  Command.withShortDescription(
    "After an edit: run the dual and shape-rules laws, and unions:check for a new break, on the .ts or .tsx file Claude Code's payload names, in its own checkout, and refuse with exit 2 when one refuses"
  ),
  Command.withDescription(
    "After an edit: read a Claude Code PostToolUse payload for an edit on standard input and run the dual and shape-rules laws, and `unions:check` for a new break, on the one .ts or .tsx file edited, in its own checkout, and refuse with exit 2 when one refuses. A refusal is printed on standard error with exit 2; a file of another kind, a payload it cannot read or a failure of the hook itself says nothing and exits 0. A file in another checkout is judged by that checkout's own program."
  ),
  example({ words: "< payload.json", does: "Runs the dual and shape-rules laws on the file a saved payload names" })
)

/**
 * `hook idioms`.
 *
 * @category programs
 */
export const hookIdiomsCommand = Command.make("idioms", {}, () => lawHook("idioms")()).pipe(
  Command.withShortDescription(
    "After an edit: run the idiom and failure laws on the code file Claude Code's payload names, in its own checkout, and refuse with exit 2 when one refuses"
  ),
  Command.withDescription(
    "After an edit: read a Claude Code PostToolUse payload for an edit on standard input and run the idiom and failure laws on the one code file edited, in its own checkout, and refuse with exit 2 when one refuses. A refusal is printed on standard error with exit 2; a file of another kind, a payload it cannot read or a failure of the hook itself says nothing and exits 0. A file in another checkout is judged by that checkout's own program. On a successful check, standard output can suggest match APIs for switch statements and filter APIs for collection readers, ordered parsers or file selection."
  ),
  example({ words: "< payload.json", does: "Runs the idiom and failure laws on the file a saved payload names" })
)

/**
 * `hook schema-idiom`.
 *
 * @category programs
 */
export const hookSchemaIdiomCommand = Command.make("schema-idiom", {}, () => schemaIdiomHook()).pipe(
  Command.withShortDescription(
    "After an edit: hint, once a session, a schema field whose name reads as a richer value than its schema decodes to. Always exits 0"
  ),
  Command.withDescription(
    "The advisory hook after an edit: name a schema field just written whose name reads as a richer value than its schema decodes to, once for a field in a session. It never refuses, and always exits 0"
  ),
  example({
    words: "< payload.json",
    does: "Hints at the schema fields of the file a saved payload names, and always exits 0"
  })
)

/**
 * The `hook` group.
 *
 * @category programs
 */
export const hookCommand = Command.make("hook").pipe(
  Command.withDescription("The checks Claude Code's hooks run around a tool call, as commands"),
  example({ words: "--help", does: "Lists the hooks" }),
  Command.withSubcommands(
    A.make(hookBashCommand, hookDefaultsCommand, hookShapesCommand, hookIdiomsCommand, hookSchemaIdiomCommand)
  )
)
