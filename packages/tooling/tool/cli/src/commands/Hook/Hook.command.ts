/**
 * Provides the commands Claude Code invokes before shell calls and after edits. Each reads a tool payload from
 * standard input. A refused action produces an explanation on standard error and exits with status 2.
 *
 * **Details**
 *
 * The Bash hook checks pull request provenance, reserved pushes and obsolete root scripts. It loads the guard
 * only for commands that could match. The ask hook refuses a question whose first option is not the one
 * marked "(Recommended)". The edit hook formats the edited file once and checks defaults, shapes, unions, idioms
 * and failures against the edited file’s checkout; the three older edit hooks stay for checkouts that still call
 * them. Match suggestions and schema-idiom hints are advisory.
 *
 * Each hook loads its laws on demand. A missing or unreadable payload exits successfully without output.
 * Hook command names appear as literals so an invocation from another checkout can discover them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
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

/** `hook ask`'s program: the rule is loaded when it runs. */
const askHook = Effect.fn("Hook.ask")(function* (): Effect.fn.Return<void, HookRefused, Stdio.Stdio> {
  const payload = yield* hookPayload
  const { askRefusal } = yield* Effect.promise(() => import("./AskHook.rules.ts"))
  const said = askRefusal(payload)
  if (O.isSome(said)) return yield* refuse(said.value)
})

/** A hook after an edit that runs laws: they are loaded when it runs. */
const lawHook = (hook: LawHook) =>
  Effect.fn("Hook.law")(function* (): Effect.fn.Return<void, HookRefused, HookServices> {
    const payload = yield* hookPayload
    const edit = yield* Effect.promise(() => import("./EditHook.task.ts"))
    yield* edit.lawHookMain({ hook, payload })
  })

/** `hook edit`'s program: the formatter and the laws are loaded when it runs. */
const editHook = Effect.fn("Hook.edit")(function* (): Effect.fn.Return<void, HookRefused, HookServices> {
  const payload = yield* hookPayload
  const { latestEdit } = yield* Effect.promise(() => import("./LatestEdit.task.ts"))
  const shared = yield* latestEdit().pipe(
    within(hereRepo),
    Effect.catchCause((cause) =>
      Effect.logDebug("The shared edit program is unavailable. Using this checkout", cause).pipe(
        Effect.andThen(Effect.succeedNone)
      )
    )
  )
  if (O.isSome(shared)) return yield* shared.value({ payload, shared: true })
  const edit = yield* Effect.promise(() => import("./EditOnce.task.ts"))
  yield* edit.editHookMain({ payload, shared: false })
})

/** `hook schema-idiom`'s program: the scanner is loaded when it runs. */
const schemaIdiomHook = Effect.fn("Hook.schemaIdiom")(function* (): Effect.fn.Return<void, never, HookServices> {
  const payload = yield* hookPayload
  const edit = yield* Effect.promise(() => import("./EditHook.task.ts"))
  yield* edit.schemaIdiomHookSaid(payload)
})

/** `hook redact`'s program: the patterns are loaded when it runs, and it never fails a tool call. */
const redactHook = Effect.fn("Hook.redact")(function* (): Effect.fn.Return<void, never, Stdio.Stdio> {
  const payload = yield* hookPayload
  const { redactedAnswer } = yield* Effect.promise(() => import("./Redact.rules.ts"))
  const answer = yield* redactedAnswer(payload)
  if (O.isSome(answer)) yield* Console.log(answer.value)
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
 * `hook edit`.
 *
 * @category programs
 */
export const hookEditCommand = Command.make("edit", {}, () => editHook()).pipe(
  Command.withShortDescription(
    "After an edit: apply the safe fixes and the Effect-import repair to the file Claude Code's payload names, format it with its checkout's oxfmt, write it once, then run the defaults, shapes and idioms laws on it and refuse with exit 2 when one refuses"
  ),
  Command.withDescription(
    "After an edit: read a Claude Code PostToolUse payload for an edit on standard input and read the file once. For a code file, apply the safe fixes of every law that has one and then the imports law's Effect-import repair (never its path repair) to the text, within 5 seconds; a fix that stops, fixing that does not settle, text that no longer parses, the bound passing and any failure of the fixing keep the text read, and a law's fix leaves a file that law's ledger holds places for. Format the text with its checkout's oxfmt on standard input, and write it only when it changed and the file still holds, byte for byte, what was read. Then run the laws of `hook defaults`, `hook shapes` and `hook idioms` on the file as written, in that order, within what is left of 15 seconds from the read, and say what those three say: their refusals on standard error with exit 2, then, when the write held more than formatting, a notice that the file on disk differs, then the idioms hint, each past a blank line; with no refusal, the notice and the idioms hint on standard output, as one JSON object for all the files of the call. Every call appends one line of counts, with no path and no code, to `beep/edit-hook.ndjson` in the git common dir. The line names the harness (`BEEP_EDIT_HARNESS`, or claude-code when that is unset; absent for an empty or unknown name) and the original file size in bytes when read. It records resident memory at hook entry and peak memory when `/proc/self/status` gives one. The payload may name one file as Claude or Junie do (`tool_input.file_path`), as a Codex patch in `tool_input.command` or a Junie patch in `tool_input.patch` or as `tool_input` itself (`*** Update File` and `*** Add File`; a deleted file is skipped), as Grok does (`toolInput` under `file_path`, `filePath` or `path`, or the same patch keys), or as Cursor does (`file_path` or `filePath` at the top). Several files are judged one at a time, and the call refuses at the end when any of them refused, with the words of every file on standard error. With `BEEP_EDIT_HARNESS=cursor` it says the same words as one JSON `{\"additional_context\": ...}` on standard output, cut to 10,000 characters, and exits 0, because Cursor gives the agent nothing of standard error. A payload it cannot read, a file that is gone, outside a checkout or of an ending oxfmt does not format, a file that changed under it, an oxfmt that fails, laws past the deadline and a failure of the hook itself say nothing but the notice and exit 0. A file in another checkout is judged by that checkout's own `hook edit`, or, where it has none or it exits with neither 0 nor 2, by its oxfmt and its three hooks; this checkout's fixes never run on it. `.claude/settings.json` calls it after every Edit, Write and MultiEdit, in place of `laws format-hook` and the three hooks, which ran at once, the formatter writing the file while the laws read it."
  ),
  example({
    words: "< payload.json",
    does: "Fixes and formats the file a saved payload names and runs the defaults, shapes and idioms laws on it"
  })
)

/**
 * `hook ask`.
 *
 * @category programs
 */
export const hookAskCommand = Command.make("ask", {}, () => askHook()).pipe(
  Command.withShortDescription(
    'Before AskUserQuestion: refuse, with exit 2, a question whose first option is not the only one whose label ends "(Recommended)". Says nothing otherwise'
  ),
  Command.withDescription(
    'Before AskUserQuestion: read a Claude Code PreToolUse payload for AskUserQuestion on standard input and refuse it, with the questions at fault on standard error and exit 2, when a question has no option whose label ends "(Recommended)", more than one, or that option is not the first (CLAUDE.md, "Decisions by dialog"). A payload it cannot read says nothing and exits 0. `.claude/settings.json` calls it before every AskUserQuestion call'
  ),
  example({
    words: "< payload.json",
    does: "Refuses with exit 2 a saved payload's question whose recommended option is missing or not first"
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
 * `hook redact`.
 *
 * @category programs
 */
export const hookRedactCommand = Command.make("redact", {}, () => redactHook()).pipe(
  Command.withShortDescription(
    "After any tool: replace secret-shaped values in Claude Code's tool output before the model reads it. Says nothing when there are none"
  ),
  Command.withDescription(
    "After any tool: read a Claude Code PostToolUse payload on standard input and, when its tool output holds a value of a known secret shape (a private key block, a GitHub, 1Password, OpenAI or Anthropic, Stripe, AWS, Slack or Google token, a JWT or an otpauth enrollment URI), print an answer whose updatedToolOutput is the same output with each such value replaced by [redacted <shape>]. A receipt's reference, length, prefix and hash pass unchanged. It prints nothing when nothing matches or the payload cannot be read, and always exits 0. A failed tool call is not covered: Claude Code sends it to PostToolUseFailure, whose answer cannot replace output, so a command that exits non-zero shows its output unredacted. A hygiene backstop, not a boundary"
  ),
  example({
    words: "< payload.json",
    does: "Prints the redacted output of a saved payload whose tool output holds a token, and nothing otherwise"
  })
)

const sessionsCommand = Command.make("sessions", {}, () =>
  Effect.promise(() => import("./HookSessions.task.ts")).pipe(
    Effect.flatMap(({ hookSessions }) => hookSessions),
    within(hereRepo),
    Effect.flatMap(Console.log)
  )
).pipe(
  Command.withDescription("Show the last edit hook revision, route and successful check for each observed session"),
  example({ words: "", does: "Shows retained session hashes and counts unattributed edits separately" })
)

/** Refresh merged programs on demand, independently of dependency installation. */
const shareCommand = Command.make(
  "share",
  {
    once: Flag.Boolean("once").pipe(
      Flag.withDescription("Fetch and select merged hooks once, leaving timers unchanged"),
      Flag.withDefault(false)
    )
  },
  ({ once }) =>
    Effect.promise(() => import("./ShareHooks.task.ts")).pipe(
      Effect.flatMap(({ shareHooks }) => shareHooks({ once })),
      within(hereRepo),
      Effect.flatMap(Console.log)
    )
).pipe(
  Command.withDescription(
    "Share merged hooks across this clone's worktrees and refresh them every five minutes with a systemd user timer. Use --once for a single refresh without systemd"
  ),
  example({ words: "--once", does: "Refreshes the detached hook checkout without installing a timer" })
)

/** Build the prebuilt file on demand; `hook share`, each dependency install and the timed refresh do it too. */
const buildCommand = Command.make(
  "build",
  {
    moved: Flag.Boolean("moved").pipe(
      Flag.withDescription(
        "As the refresh timer does: restart the shared type server when what it loads changed, and build only when the last refresh moved the shared checkout and the file no longer matches its sources"
      ),
      Flag.withDefault(false)
    )
  },
  ({ moved }) =>
    Effect.promise(() => import("./BuildQuick.task.ts")).pipe(
      Effect.flatMap(({ buildSharedQuick }) => buildSharedQuick({ moved })),
      within(hereRepo),
      Effect.flatMap(Console.log)
    )
).pipe(
  Command.withDescription(
    "Build the one file `hook bash` and `hook redact` start from, out of the clone's shared hook checkout, into `beep/hook-quick.js` in the git common dir. The file can only answer that there is nothing to do; a payload that may be refused or redacted, and a file that is missing, older than its sources, cut short or failing, run the full command. `hook share` and each dependency install build it as well, and the refresh timer does with --moved, which also restarts the running `inventory-type-check` user service when a source or package that loads changed. Each answer appends one line to `beep/hook-quick.ndjson` beside it, with the digest of the sources that answered and the time it took, and no word of the payload"
  ),
  example({ words: "", does: "Builds the file again after the shared hook sources changed" })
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
    A.make(
      hookBashCommand,
      hookAskCommand,
      hookEditCommand,
      hookDefaultsCommand,
      hookShapesCommand,
      hookIdiomsCommand,
      hookSchemaIdiomCommand,
      hookRedactCommand,
      sessionsCommand,
      shareCommand,
      buildCommand
    )
  )
)
