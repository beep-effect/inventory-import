/**
 * Runs the defaults, shapes and idioms checks on the edited file when its extension matches. The schema-idiom
 * hook offers suggestions. Each hook reads the edited path from the tool payload.
 *
 * **Details**
 *
 * The file’s Git checkout supplies its laws and ledgers. An edit in the invoking checkout runs in process.
 * For another checkout, the hook passes the payload to that checkout’s CLI and relays its findings. The invoking
 * CLI renders advisory idiom hints itself. If the target checkout lacks the hook, it supplies no refusal.
 *
 * A law violation exits with status 2. An unreadable payload, an unsupported file or an unavailable checker
 * lets the edit proceed with status 0.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { HookRefused, RepoError } from "../../Cli.errors.ts"
import type { ToolAnswer } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import type { Report } from "../../Report.schema.ts"
import { render } from "../../Report.schema.ts"
import { IdiomHookOutput } from "../IdiomHook/IdiomHook.schema.ts"
import { collections, collectionsSentence } from "../Laws/Collections.check.ts"
import { DefaultsFinding, defaults, exemptions } from "../Laws/Defaults.check.ts"
import {
  causeString,
  causeStringSentence,
  die,
  dieSentence,
  reporting,
  reportingSentence,
  runs,
  runsSentence,
  squash,
  squashSentence,
  swallow,
  swallowSentence
} from "../Laws/Failures.check.ts"
import { FormatHookInput } from "../Laws/FormatHook.task.ts"
import {
  emptyChecks,
  emptyChecksSentence,
  moduleHeaders,
  moduleHeadersSentence,
  nativeArrays,
  nativeArraysSentence
} from "../Laws/IdiomRules.check.ts"
import { schemaOperationHints } from "../Laws/SchemaOperations.check.ts"
import { checkoutOf } from "../Laws/Scripts.check.ts"
import { SweepFinding, sweepFiles } from "../Laws/Sweep.check.ts"
import { SwitchFinding, readSwitches, readsSwitches } from "../Laws/Switch.check.ts"
import { UnionsFinding, unionsFiles } from "../Laws/Unions.check.ts"
import { LawRead } from "../Laws/internal/budget.ts"
import { SCHEMA_IDIOM_STATE_ENV, schemaIdiomHookOutput } from "../SchemaIdioms/SchemaIdiomsHook.task.ts"
import { filterIdiomHints } from "./FilterIdioms.rules.ts"
import { codeFile, posixCksum, schemaFile, typeScriptFile } from "./Hook.rules.ts"
import type { EditHook, LawHook } from "./Hook.schema.ts"
import { hereRepo, refuse, within } from "./Hook.task.ts"
import { temporalIdiomHints } from "./TemporalIdioms.rules.ts"

/** What a hook needs of the platform: files, paths, processes and a digest. */
type Platform = FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest

/** One law of an edit hook: its report on one file, read from the file's checkout. */
type EditLaw = (file: string) => Effect.Effect<Report, RepoError | S.SchemaError, Repo>

/** What an edit hook reads, and its laws in the order their words are said. */
interface LawHookSpec {
  readonly endings: RegExp
  readonly laws: ReadonlyArray<EditLaw>
}

/**
 * The laws of each hook that refuses, as the shell hooks ran them: `laws defaults <file>`, `laws shapes <file>` and
 * then `unions:check` on the file for newly introduced violations, and for `idioms` the seven idiom
 * and failure laws in the order the shell hook looped over them, now in one process.
 */
const lawHooks: { readonly [hook in LawHook]: LawHookSpec } = {
  defaults: {
    endings: typeScriptFile,
    laws: [
      (file) =>
        Effect.map(defaults([file], { write: false, exempt: exemptions }), render(DefaultsFinding.defaultsSentence))
    ]
  },
  shapes: {
    endings: typeScriptFile,
    laws: [
      (file) => Effect.map(sweepFiles([file]), render(SweepFinding.sweepSentence)),
      (file) => Effect.map(unionsFiles([file]), render(UnionsFinding.unionsSentence))
    ]
  },
  idioms: {
    endings: codeFile,
    laws: [
      (file) => Effect.map(emptyChecks([file]), render(emptyChecksSentence)),
      (file) => Effect.map(moduleHeaders([file]), render(moduleHeadersSentence)),
      (file) => Effect.map(nativeArrays([file]), render(nativeArraysSentence)),
      (file) => Effect.map(collections([file]), render(collectionsSentence)),
      (file) => Effect.map(squash([file]), render(squashSentence)),
      (file) => Effect.map(causeString([file]), render(causeStringSentence)),
      (file) => Effect.map(swallow([file]), render(swallowSentence)),
      (file) => Effect.map(reporting([file]), render(reportingSentence)),
      (file) => Effect.map(die([file]), render(dieSentence)),
      (file) => Effect.map(runs([file]), render(runsSentence))
    ]
  }
}

/** The repository CLI's entry, from a checkout's root. */
const entry = "packages/tooling/tool/cli/src/bin.main.ts"

/** The file that makes the `hook` commands, from a checkout's root. */
const hookCommands = "packages/tooling/tool/cli/src/commands/Hook/Hook.command.ts"

/**
 * The file an edit wrote, absolute, and the checkout it is in.
 *
 * @category models
 */
export interface Edited {
  readonly file: string
  readonly root: string
}

/**
 * The file a payload names, when it ends as `endings` asks, is there and is in a checkout; none otherwise.
 *
 * @category programs
 */
export const editedIn = Effect.fn("EditHook.editedIn")(function* (input: {
  readonly payload: string
  readonly endings: RegExp
}): Effect.fn.Return<O.Option<Edited>, RepoError, Repo | Path.Path> {
  const decoded = FormatHookInput.FromJson.decodeUnknownOption(input.payload)
  if (O.isNone(decoded)) return O.none()
  const path = yield* Path.Path
  const repo = yield* Repo
  const file = path.resolve(decoded.value.tool_input.file_path)
  if (O.isNone(Str.match(input.endings)(file)) || !(yield* repo.exists(file))) return O.none()
  const root = yield* checkoutOf(path.dirname(file))
  return O.map(root, (root): Edited => ({ file, root }))
})

/**
 * The answer of the file's own checkout's program to the same payload: `hook <name>` started there, or none when
 * that checkout does not make the command.
 *
 * @category programs
 */
export const askItsCheckout = Effect.fn("EditHook.askItsCheckout")(function* (input: {
  readonly hook: EditHook
  readonly root: string
  readonly payload: string
}): Effect.fn.Return<O.Option<ToolAnswer>, RepoError, Repo> {
  const repo = yield* Repo
  const commands = repo.join(input.root, hookCommands)
  if (!(yield* repo.exists(commands))) return O.none()
  const text = yield* repo.text(commands)
  if (!Str.includes(`Command.make("${input.hook}"`)(text)) return O.none()
  const answer = yield* repo.run("bun", [repo.join(input.root, entry), "hook", input.hook], {
    cwd: input.root,
    stdin: input.payload
  })
  return O.some(answer)
})

/** Each law's words on the file, for the laws that refuse it, run in the file's checkout; a law that fails says nothing. */
const lawWords = Effect.fn("EditHook.lawWords")(function* (input: {
  readonly spec: LawHookSpec
  readonly edited: Edited
}): Effect.fn.Return<ReadonlyArray<string>, RepoError | PlatformError.BadArgument, Platform> {
  const said = yield* Effect.forEach(
    input.spec.laws,
    (law) =>
      law(input.edited.file).pipe(
        Effect.map((report) => (report.failed ? A.map(report.lines, (line) => line.text) : A.empty<string>())),
        Effect.catchCause((cause) =>
          Effect.logDebug("A law of an edit hook failed; it says nothing", cause).pipe(Effect.as(A.empty<string>()))
        )
      ),
    { concurrency: 1 }
  ).pipe(within(Repo.layer({ cwd: input.edited.root })))
  return A.flatten(said)
})

/**
 * The idiom suggestions for the edited file, one a line, as plain text; empty when there are none.
 *
 * **Details**
 *
 * The syntax-based hints come first, then the schema-ownership hints read from the file's own checkout; ownership
 * hints that cannot be read say nothing.
 *
 * @category programs
 */
export const idiomHints = Effect.fn("EditHook.idiomHints")(function* (
  edited: Edited
): Effect.fn.Return<string, RepoError, Repo | Platform> {
  const repo = yield* Repo
  const file = repo.relative(edited.file, edited.root)
  if (!readsSwitches(file)) return ""
  const source = yield* repo.text(edited.file)
  const read = readSwitches({ file, source })
  const syntaxHints = LawRead.$match(read, {
    Stopped: () => A.empty<string>(),
    Read: ({ found }) =>
      A.appendAll(
        A.map(
          found,
          ({ line, inExample }) =>
            SwitchFinding.switchFindingSentence(SwitchFinding.cases.At.make({ place: `Line ${line}`, inExample })).text
        ),
        schemaFile.test(file) ? filterIdiomHints({ file, source }) : []
      )
  })
  const ownership = schemaOperationHints({ root: edited.root, file })
  const inCheckout: Effect.Effect<ReadonlyArray<string>, RepoError, Repo | Platform> = repo.root === edited.root
    ? ownership
    : ownership.pipe(within(Repo.layer({ cwd: edited.root })))
  const ownershipHints = yield* inCheckout.pipe(Effect.catchCause(() => Effect.succeed(A.empty<string>())))
  return A.join(A.appendAll(A.appendAll(syntaxHints, temporalIdiomHints({ file, source })), ownershipHints), "\n")
})

/**
 * A law hook's refusal from the edited file's checkout and any advisory hint from the invoking hook, as plain text.
 *
 * @category models
 */
export interface LawHookAnswer {
  readonly refusal: O.Option<string>
  readonly hint: string
}

/** A law hook's refusal on a file, from the file's own checkout: this process, or that checkout's program. */
const refusalOn = Effect.fn("EditHook.refusalOn")(function* (input: {
  readonly hook: LawHook
  readonly edited: Edited
  readonly payload: string
  readonly here: string
}): Effect.fn.Return<O.Option<string>, RepoError | PlatformError.BadArgument, Repo | Platform> {
  if (input.edited.root === input.here) {
    const lines = yield* lawWords({ spec: lawHooks[input.hook], edited: input.edited })
    return A.match(lines, { onEmpty: O.none, onNonEmpty: (said) => O.some(A.join(said, "\n")) })
  }
  const asked = yield* askItsCheckout({ hook: input.hook, root: input.edited.root, payload: input.payload })
  return O.flatMap(asked, ({ code, stderr }) => (code === 2 && Str.isNonEmpty(stderr) ? O.some(stderr) : O.none()))
})

/**
 * One law hook's answer on a file already found: none when the hook does not read its ending. The file's own
 * checkout judges it, and `hook idioms` adds its hint when nothing refuses. `hook edit` asks the three hooks through
 * it, so it and they say the same words.
 */
const lawHookAnswerOn = Effect.fn("EditHook.lawHookAnswerOn")(
  function* (input: {
    readonly hook: LawHook
    readonly edited: Edited
    readonly payload: string
    readonly here: string
  }): Effect.fn.Return<O.Option<LawHookAnswer>, RepoError | PlatformError.BadArgument, Repo | Platform> {
    if (O.isNone(Str.match(lawHooks[input.hook].endings)(input.edited.file))) return O.none()
    const refusal = yield* refusalOn(input)
    if (O.isSome(refusal)) return O.some({ refusal, hint: "" })
    if (input.hook !== "idioms") return O.none()
    const hint = yield* idiomHints(input.edited).pipe(Effect.orElseSucceed(() => ""))
    return O.some({ refusal, hint })
  },
  Effect.catchCause((cause) => Effect.logDebug("An edit hook failed", cause).pipe(Effect.as(O.none<LawHookAnswer>())))
)

/** The three law hooks in the order `hook edit` says their words. */
const lawHookOrder = A.make<[LawHook, LawHook, LawHook]>("defaults", "shapes", "idioms")

/**
 * The answers said as one: every refusal, as `refuse` prints each alone, in order, and the idioms hint, which only
 * `hook idioms` gives and only when it did not refuse itself; none when nothing is said.
 */
const saidAsOne = (answers: ReadonlyArray<LawHookAnswer>): O.Option<LawHookAnswer> => {
  const refusals = A.filterMap(
    answers,
    Filter.fromPredicateOption(({ refusal }: LawHookAnswer) => O.map(refusal, Str.replace(/\n+$/, "")))
  )
  const hint = A.join(
    A.map(answers, ({ hint }) => hint),
    ""
  )
  if (A.isReadonlyArrayEmpty(refusals) && Str.isEmpty(hint)) return O.none()
  const refusal = A.match(refusals, { onEmpty: O.none, onNonEmpty: (said) => O.some(A.join(said, "\n")) })
  return O.some({ refusal, hint })
}

/**
 * The three law hooks' answers on one file, said as one: every refusal, in the order defaults, shapes, idioms, each
 * as `refuse` would print it alone, so standard error holds what the three hooks wrote one after another, and the
 * idioms hint, when `hook idioms` gave one. Each hook is asked as it would be alone, and one that fails says nothing.
 *
 * @category programs
 */
export const lawHooksAnswerOn = Effect.fn("EditHook.lawHooksAnswerOn")(function* (input: {
  readonly edited: Edited
  readonly payload: string
  readonly here: string
}): Effect.fn.Return<O.Option<LawHookAnswer>, never, Repo | Platform> {
  const answers = yield* Effect.forEach(lawHookOrder, (hook) => lawHookAnswerOn({ ...input, hook }), {
    concurrency: 1
  })
  return saidAsOne(A.getSomes(answers))
})

const lawHookAnswer = Effect.fn("EditHook.lawHookAnswer")(
  function* (input: {
    readonly hook: LawHook
    readonly payload: string
    readonly here: string
  }): Effect.fn.Return<O.Option<LawHookAnswer>, RepoError, Repo | Platform> {
    const edited = yield* editedIn({ payload: input.payload, endings: lawHooks[input.hook].endings })
    if (O.isNone(edited)) return O.none()
    return yield* lawHookAnswerOn({ ...input, edited: edited.value })
  },
  Effect.catchCause((cause) => Effect.logDebug("An edit hook failed", cause).pipe(Effect.as(O.none<LawHookAnswer>())))
)

/**
 * The refusal text an edit hook returns for a payload, if any.
 *
 * @category programs
 */
export const lawHookSays = (input: Parameters<typeof lawHookAnswer>[0]) =>
  Effect.map(
    lawHookAnswer(input),
    O.flatMap(({ refusal }) => refusal)
  )

/** The checkout this program is in: git's answer for the folder `hereRepo` starts in. */
const hereCheckout = Effect.fn("EditHook.hereCheckout")(function* (): Effect.fn.Return<
  O.Option<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  return yield* checkoutOf(repo.cwd)
})

/**
 * Runs `says` from the checkout this program is in; none when it cannot tell which that is, or anything fails.
 *
 * @category programs
 */
export const fromHere = <Value, E>(
  says: (here: string) => Effect.Effect<O.Option<Value>, E, Repo | Platform>
): Effect.Effect<O.Option<Value>, never, Platform> =>
  Effect.flatMap(hereCheckout(), O.match({ onNone: () => Effect.succeedNone, onSome: says })).pipe(
    within(hereRepo),
    Effect.catchCause((cause) =>
      Effect.logDebug("An edit hook could not start; a hook never stops an edit", cause).pipe(
        Effect.as(O.none<Value>())
      )
    )
  )

/**
 * Says a law hook's answer. A refusal goes on standard error with exit 2, and the idioms hint after it, past a blank
 * line, because on exit 2 Claude Code gives the agent standard error only. With no refusal, the hint goes on standard
 * output as the JSON whose `additionalContext` reaches the agent, with exit 0. Otherwise nothing is said.
 *
 * @category programs
 */
export const sayAnswer = Effect.fn("EditHook.sayAnswer")(function* (
  answer: O.Option<LawHookAnswer>
): Effect.fn.Return<void, HookRefused, Stdio.Stdio> {
  if (O.isNone(answer)) return
  const { refusal, hint } = answer.value
  if (O.isSome(refusal)) {
    const words = Str.isEmpty(hint) ? refusal.value : `${Str.replace(/\n+$/, "")(refusal.value)}\n\n${hint}`
    return yield* refuse(words)
  }
  if (Str.isEmpty(hint)) return
  const line = yield* Effect.option(
    IdiomHookOutput.FromJson.encodeEffect(
      IdiomHookOutput.make({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: hint } })
    )
  )
  if (O.isNone(line)) return
  const stdio = yield* Stdio.Stdio
  yield* Stream.run(Stream.make(`${line.value}\n`), stdio.stdout()).pipe(
    Effect.catchCause((cause) => Effect.logDebug("The idioms hint could not be printed", cause))
  )
})

/**
 * A hook emits a refusal on standard error with exit 2, an advisory on standard output, or nothing.
 *
 * @category programs
 */
export const lawHookMain = Effect.fn("EditHook.lawHookMain")(function* (input: {
  readonly hook: LawHook
  readonly payload: string
}): Effect.fn.Return<void, HookRefused, Platform | Stdio.Stdio> {
  const answer = yield* fromHere((here) => lawHookAnswer({ ...input, here }))
  yield* sayAnswer(answer)
})

/** A variable of the environment, when it is set and not empty. */
const variable = (name: string) => Config.option(Config.String(name)).pipe(Config.map(O.filter(Str.isNonEmpty)))

// The user's id as `id -u` prints it: a whole number, the line's white space around it.
const Uid = S.Trim.pipe(
  S.decodeTo(S.FiniteFromString.check(S.isInt(), S.isGreaterThanOrEqualTo(0))),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

/**
 * The file that remembers the schema idiom hints a session saw, for a checkout, as the shell hook made it: in an
 * owner-only folder `beep-schema-idiom-<uid>` under `$XDG_RUNTIME_DIR` (else `$TMPDIR`, else `/tmp`), named by POSIX
 * `cksum` of the checkout's path, unless `BEEP_SCHEMA_IDIOM_STATE` names one. None when the folder cannot be made,
 * is a symbolic link or is not the user's own, and when the file is a symbolic link: its target is never written.
 *
 * @category programs
 */
export const schemaIdiomState = Effect.fn("EditHook.schemaIdiomState")(function* (
  root: string
): Effect.fn.Return<O.Option<string>, RepoError | PlatformError.PlatformError | Config.ConfigError, Repo | Platform> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const repo = yield* Repo
  const runtime = yield* variable("XDG_RUNTIME_DIR")
  const tmp = yield* variable("TMPDIR")
  const under = runtime.pipe(
    O.orElse(() => tmp),
    O.getOrElse(() => "/tmp")
  )
  const id = yield* repo.run("id", ["-u"])
  const read = yield* Uid.decodeEffect(id.stdout).pipe(Effect.option)
  if (id.code !== 0 || O.isNone(read)) return O.none()
  const uid = read.value
  const folder = path.join(under, `beep-schema-idiom-${uid}`)
  yield* fs.makeDirectory(folder, { recursive: true, mode: 0o700 })
  const info = yield* fs.lstat(folder)
  if (info.type !== "Directory" || !O.contains(info.uid, uid)) return O.none()
  yield* fs.chmod(folder, 0o700)
  const named = yield* variable(SCHEMA_IDIOM_STATE_ENV)
  const file = O.getOrElse(named, () => path.join(folder, `${posixCksum(new TextEncoder().encode(root))}.json`))
  const linked = yield* fs.lstat(file).pipe(
    Effect.map((info) => info.type === "SymbolicLink"),
    Effect.orElseSucceed(() => false)
  )
  return linked ? O.none() : O.some(file)
})

/**
 * What `hook schema-idiom` prints for one payload, judged from `here`: the hint line for Claude Code, or none. It
 * never fails.
 *
 * @category programs
 */
export const schemaIdiomHookSays = Effect.fn("EditHook.schemaIdiomHookSays")(
  function* (input: {
    readonly payload: string
    readonly here: string
  }): Effect.fn.Return<
    O.Option<string>,
    RepoError | PlatformError.PlatformError | Config.ConfigError,
    Repo | Platform
  > {
    const edited = yield* editedIn({ payload: input.payload, endings: schemaFile })
    if (O.isNone(edited)) return O.none()
    if (edited.value.root !== input.here) {
      const answer = yield* askItsCheckout({ hook: "schema-idiom", root: edited.value.root, payload: input.payload })
      return answer.pipe(
        O.map((answer) => answer.stdout),
        O.filter(Str.isNonEmpty)
      )
    }
    const state = yield* schemaIdiomState(edited.value.root)
    if (O.isNone(state)) return O.none()
    const line = yield* schemaIdiomHookOutput(input.payload, state)
    return O.map(line, (line) => `${line}\n`)
  },
  Effect.catchCause((cause) =>
    Effect.logDebug("The schema idiom hook failed; it only hints", cause).pipe(Effect.as(O.none<string>()))
  )
)

/**
 * The program of `hook schema-idiom`: the hint line on standard output, or nothing. It always ends with exit 0.
 *
 * @category programs
 */
export const schemaIdiomHookSaid = Effect.fn("EditHook.schemaIdiomHookSaid")(function* (
  payload: string
): Effect.fn.Return<void, never, Platform | Stdio.Stdio> {
  const said = yield* fromHere((here) => schemaIdiomHookSays({ payload, here }))
  if (O.isNone(said)) return
  const stdio = yield* Stdio.Stdio
  yield* Stream.run(Stream.make(said.value), stdio.stdout()).pipe(
    Effect.catchCause((cause) => Effect.logDebug("The schema idiom hint could not be printed", cause))
  )
})
