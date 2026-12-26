/**
 * Erase sessions or a secret from the shared evidence, one journal at a time, and publish a clean Witness generation
 * after each.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Digest from "effect/crypto/Digest"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Sha256 } from "@beep/agent-record-model/Common"
import { ErasedSecret, ErasedSession, EvidenceSender } from "@beep/agent-record-model/Evidence"
import { UnknownValue } from "@beep/schema/Wire"

import type { RefusalsStopped, TransferStopped } from "./AgentRecordTool.errors.ts"
import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import { example } from "./Door.data.ts"
import type { EraseHold } from "./EraseHold.task.ts"
import { askToWait, heldByUs, holdIfPossible, liftHold, sayListed, sayStillHeld } from "./EraseHold.task.ts"
import type { EraseJob, EraseTarget, FinishedErase, LastReading, ListedJobs } from "./EraseWords.rules.ts"
import { lastWords, nameOfJob, sessionOfJob } from "./EraseWords.rules.ts"
import { Fingerprint, RollingChecksum } from "./Fingerprint.schema.ts"
import { scanChunks } from "./Fingerprint.task.ts"
import { keptEvidenceFolder, readerFolders } from "./KeptEvidence.task.ts"
import { forgetMessages, messagesFolder } from "./Messages.task.ts"
import { longestReading } from "./OnePassword.task.ts"
import { BareSessionId } from "./RefusedSessions.schema.ts"
import { publishSharedRebuild } from "./SharedRebuild.task.ts"
import type { EraseRun, StartedErase } from "./StartErase.task.ts"
import { eraseState, startNext } from "./StartErase.task.ts"
import { listKeptFor, urlOf } from "./Transfer.command.ts"
import { remote } from "./Transfer.task.ts"

const stop = (reason: string) => RebuildStopped.make({ reason })
type Needs =
  | Digest.Digest
  | SecureRandom.SecureRandom
  | HttpClient.HttpClient
  | FileSystem.FileSystem
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner
type Failure =
  | Config.ConfigError
  | S.SchemaError
  | RebuildStopped
  | RefusalsStopped
  | PlatformError.PlatformError
  | TransferStopped

/**
 * How long another machine can go by the list as it was before the hold: a reading that has just begun, then the time that
 * a sending keeps it, and a little for clocks and the network.
 */
const longestStale = A.reduce([longestReading, listKeptFor], Duration.seconds(10), Duration.sum)

/** What an erase was asked for on the command line. */
interface EraseInput {
  readonly worker: O.Option<string>
  readonly session: ReadonlyArray<string>
  readonly harness: O.Option<"ClaudeCode" | "T3Code" | "Codex" | "Grok">
  readonly fingerprint: O.Option<string>
  readonly byteLength: O.Option<number>
  readonly checksum: O.Option<string>
  readonly person: O.Option<string>
  readonly machine: O.Option<string>
  readonly reason: string
}

type Client = Effect.Success<ReturnType<typeof remote>>["erase"]

const namesSessions = (input: Pick<EraseInput, "session">): boolean => A.isReadonlyArrayNonEmpty(input.session)

/** Each way the flags can be given wrongly, with what to say. */
const flagRules: ReadonlyArray<readonly [(input: EraseInput) => boolean, string]> = [
  [
    (input) => Str.isEmpty(Str.trim(input.reason)) || namesSessions(input) === O.isSome(input.fingerprint),
    "Give a reason and either --session, once for each session, or --fingerprint."
  ],
  [
    (input) => O.isSome(input.person) !== O.isSome(input.machine) || (O.isSome(input.person) && !namesSessions(input)),
    "Use --person and --machine together for a session erase."
  ],
  [
    (input) => O.isSome(input.fingerprint) !== O.isSome(input.byteLength),
    "A fingerprint erase requires its original UTF-8 --byte-length."
  ],
  [(input) => O.isSome(input.checksum) && O.isNone(input.fingerprint), "Use --checksum only with --fingerprint."],
  [(input) => O.isSome(input.harness) && !namesSessions(input), "Use --harness only with --session."]
]

/** Refuse flags given wrongly, with the first rule they break. */
const checkFlags = (input: EraseInput): Effect.Effect<void, RebuildStopped> => {
  const broken = A.findFirst(flagRules, ([breaks]) => breaks(input))
  return O.isSome(broken) ? Effect.fail(stop(broken.value[1])) : Effect.void
}

/** A session to erase, from the sender the flags name when they name one. */
const sessionTarget = Effect.fnUntraced(function* ({
  input,
  session
}: {
  readonly input: EraseInput
  readonly session: string
}): Effect.fn.Return<EraseTarget, S.SchemaError | RebuildStopped> {
  if (!BareSessionId.is(session)) return yield* stop("Give a session identifier without a path or a file ending.")
  const sender =
    O.isSome(input.person) && O.isSome(input.machine)
      ? yield* EvidenceSender.decodeEffect({ person: input.person.value, machine: input.machine.value })
      : undefined
  const erased = ErasedSession.make({
    harness: O.getOrElse(input.harness, () => "ClaudeCode"),
    sessionId: session,
    ...(sender !== undefined ? { sender } : {})
  })
  return { erased, fingerprint: undefined }
})

/** The reason with the escapes of a transcript undone, when it reads as the inside of a JSON string. */
const unescaped = (reason: string): O.Option<string> => {
  // A quote typed as it is would end the string, so it gets the backslash that a transcript gives it.
  const inside = Str.replaceAll(/(?<=(?<!\\)(?:\\\\)*)"/g, '\\"')(reason)
  return O.filter(UnknownValue.FromJson.decodeOption(`"${inside}"`), Str.isString)
}

/** A secret to erase by its fingerprint, refused when the reason itself holds it. */
const secretTarget = Effect.fnUntraced(function* ({
  reason,
  fingerprint,
  byteLength,
  checksum
}: {
  readonly reason: string
  readonly fingerprint: string
  readonly byteLength: number
  readonly checksum: O.Option<string>
}): Effect.fn.Return<EraseTarget, S.SchemaError | RebuildStopped, Digest.Digest> {
  if (!Number.isSafeInteger(byteLength) || byteLength <= 0) return yield* stop("Give a positive UTF-8 byte length.")
  const value = yield* Sha256.decodeEffect(fingerprint)
  const given = yield* checksum.pipe(
    O.map((hex) => RollingChecksum.decodeEffect(hex)),
    Effect.transposeOption
  )
  const target = Fingerprint.make({ fingerprint: value, byteLength, checksum: given })
  // As typed, as a transcript writes it and as it reads there: the fingerprint and the reason may each be escaped.
  const quoted = yield* UnknownValue.FromJson.encodeEffect(reason)
  const matches = yield* Effect.forEach(
    [reason, quoted, ...O.toArray(unescaped(reason))],
    (text) =>
      // Hashed at every offset, so that a mistyped checksum cannot let the value through.
      scanChunks({
        target: Fingerprint.make({ fingerprint: value, byteLength, checksum: O.none() }),
        chunks: [{ key: "reason", bytes: new TextEncoder().encode(text) }]
      }),
    { concurrency: 1 }
  )
  if (A.some(matches, (found) => HashSet.size(found) > 0))
    return yield* stop("The reason contains the value selected for erasure. Give a reason without the secret.")
  return { erased: ErasedSecret.make({ fingerprint: value }), fingerprint: target }
})

/** What the flags ask to erase: each session once, or a secret. */
const targetsOf = (
  input: EraseInput
): Effect.Effect<ReadonlyArray<EraseTarget>, S.SchemaError | RebuildStopped, Digest.Digest> => {
  if (O.isSome(input.fingerprint) && O.isSome(input.byteLength))
    return secretTarget({
      reason: input.reason,
      fingerprint: input.fingerprint.value,
      byteLength: input.byteLength.value,
      checksum: input.checksum
    }).pipe(Effect.map(A.of))
  return Effect.forEach(A.dedupe(input.session), (session) => sessionTarget({ input, session }), { concurrency: 1 })
}

/** The jobs of a command, each with the request that an earlier run of the same flags has journaled. */
const jobsOf = Effect.fnUntraced(function* (
  input: EraseInput
): Effect.fn.Return<
  ReadonlyArray<EraseJob>,
  S.SchemaError | RebuildStopped | PlatformError.PlatformError,
  Digest.Digest
> {
  const digest = yield* Digest.Digest
  const targets = yield* targetsOf(input)
  return yield* Effect.forEach(
    targets,
    Effect.fnUntraced(function* (target): Effect.fn.Return<EraseJob, S.SchemaError | PlatformError.PlatformError> {
      const { erased, fingerprint } = target
      const signature = yield* UnknownValue.FromJson.encodeEffect([erased, input.reason, fingerprint?.byteLength ?? 0])
      const identifier = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(signature))
      const session = sessionOfJob({ target })
      const named = O.map(session, ({ sessionId }) => sessionId)
      return { target, request: Sha256.make(identifier), named: targets.length > 1 ? named : O.none() }
    }),
    { concurrency: 1 }
  )
})

/** A secret can be found again without its rolling checksum only by an erase that is already journaled. */
const lacksChecksum = ({ target }: EraseJob): boolean =>
  target.fingerprint !== undefined && O.isNone(target.fingerprint.checksum)

/** Apply a journaled erase's edits until the Worker says they all hold. */
const applyAll = Effect.fnUntraced(function* ({
  client,
  operation
}: {
  readonly client: Client
  readonly operation: Sha256
}): Effect.fn.Return<void, RebuildStopped> {
  let applied = false
  while (!applied) {
    applied = yield* client
      .apply({ params: { operation } })
      .pipe(Effect.mapError(() => stop("Could not confirm the evidence edits. Rerun this erase to resume.")))
  }
})

/** Another build may have published first, and kept the messages that it had read before the edits. */
const forgetAfterStop = (messages: string) =>
  forgetMessages(messages).pipe(
    Effect.catch(() =>
      Effect.logWarning(
        `Could not remove the messages kept on this machine, which may hold what this erase removes: ${messages}.`
      )
    )
  )

/** Finish an erase that is journaled: apply its edits, publish a build without what it removed, and clean up. */
const finishErase = Effect.fnUntraced(
  function* ({
    run,
    started
  }: {
    readonly run: EraseRun
    readonly started: StartedErase
  }): Effect.fn.Return<FinishedErase, Failure, Needs> {
    const { client, kept, messages, hold } = run
    const { operation } = started
    // A build that read the evidence before this erase loses what it gathered, so it cannot put erased words back.
    yield* forgetMessages(messages)
    yield* applyAll({ client, operation })
    // One that read the evidence before the edits may have gathered it only now.
    yield* forgetMessages(messages)
    const list = yield* holdIfPossible({ hold, jobs: [started.job] })
    const { entries } = O.getOrElse(list, () => ({ entries: [] }))
    // The list may lack this session: this machine may have no list, and a resumed erase may not know the sender.
    const refused = O.some({ entries: [...entries, ...O.toArray(sessionOfJob(started.job))] })
    const published = yield* publishSharedRebuild({ url: hold.url, kept, messages, refused, erase: true }).pipe(
      Effect.scoped
    )
    // This erase's own folders are gone by now, so any that is left belongs to another run.
    const others = yield* readerFolders(kept)
    yield* client
      .finish({ params: { operation }, query: { generation: published.generation } })
      .pipe(Effect.mapError(() => stop("Could not confirm Witness cleanup. Rerun this erase to resume.")))
    return { ...started, summary: published.summary, partly: published.partly, others }
  },
  (effect, { run, started }) =>
    Effect.tapError(effect, () =>
      Effect.logWarning(
        `The erase of ${nameOfJob(started.job)} has begun and may not be finished. Running the same command again finishes what is left of it.`
      ).pipe(Effect.andThen(forgetAfterStop(run.messages)), Effect.andThen(sayStillHeld(run.hold)))
    )
)

/** Say which sessions are gone already when a command of several stops midway. */
const sayErased = (done: ReadonlyArray<FinishedErase>): Effect.Effect<void> =>
  A.match(
    A.filterMap(
      done,
      Filter.fromPredicateOption(({ job }) => sessionOfJob(job))
    ),
    {
      onEmpty: () => Effect.void,
      onNonEmpty: (sessions) =>
        Effect.logWarning(
          `Erased before this command stopped: ${A.join(
            A.map(sessions, ({ sessionId }) => sessionId),
            ", "
          )}. Running the same command again goes on with the rest.`
        )
    }
  )

/** Finish the erase that an earlier run left, then start and finish each other job in turn. */
const eraseEach = Effect.fnUntraced(function* (input: {
  readonly run: EraseRun
  readonly resumed: ReadonlyArray<StartedErase>
  readonly starting: ReadonlyArray<EraseJob>
}): Effect.fn.Return<
  { readonly done: ReadonlyArray<FinishedErase>; readonly gone: ReadonlyArray<EraseJob> },
  Failure,
  Needs
> {
  const { run, resumed, starting } = input
  let done: ReadonlyArray<FinishedErase> = yield* Effect.forEach(resumed, (started) => finishErase({ run, started }), {
    concurrency: 1
  })
  let gone = A.empty<EraseJob>()
  let left = starting
  // Only the first plan waits for runs that are still arriving. The later ones follow within the same hold.
  let patient = true
  while (A.isReadonlyArrayNonEmpty(left)) {
    const next = yield* startNext({ run, jobs: left, patient, begun: A.isReadonlyArrayNonEmpty(done) }).pipe(
      Effect.tapError(() => sayErased(done))
    )
    patient = false
    gone = A.appendAll(gone, next.gone)
    left = next.left
    if (O.isSome(next.started)) {
      const finished = yield* finishErase({ run, started: next.started.value }).pipe(
        Effect.tapError(() => sayErased(done))
      )
      done = A.append(done, finished)
    }
  }
  return { done, gone }
})

/** Lift the hold and read the list a last time. A failure says how long machines may still wait. */
const lastReading = Effect.fnUntraced(function* (input: {
  readonly hold: EraseHold
  readonly jobs: ReadonlyArray<EraseJob>
}): Effect.fn.Return<LastReading, never, Needs> {
  const lifted = yield* liftHold(input).pipe(Effect.result)
  if (Result.isSuccess(lifted)) return Result.succeed(lifted.success)
  const until = yield* heldByUs(input.hold)
  return Result.fail(until)
})

/** One name for the whole command, whatever the order of its sessions. */
const holdName = Effect.fnUntraced(function* (
  requests: ReadonlyArray<Sha256>
): Effect.fn.Return<string, PlatformError.PlatformError, Digest.Digest> {
  const digest = yield* Digest.Digest
  return yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(A.join(A.sort(requests, Order.String), " ")))
})

const runErase = Effect.fn("agents.erase")(function* (input: EraseInput): Effect.fn.Return<string, Failure, Needs> {
  yield* checkFlags(input)
  const jobs = yield* jobsOf(input)
  const requests = A.map(jobs, ({ request }) => request)
  const origin = O.isSome(input.worker) ? input.worker.value : yield* Config.String("AGENT_RECORD_WORKER")
  const url = yield* urlOf(origin)
  const credential = yield* Config.Redacted("AGENT_RECORD_ERASE")
  const pause = yield* Config.Duration("AGENT_RECORD_ERASE_PAUSE").pipe(Config.withDefault(longestStale))
  const client = (yield* remote({ url, credential })).erase
  const { request, operation } = yield* eraseState({ client, requests })
  const [resumed, starting] = A.partition(jobs, (job) =>
    operation !== undefined && job.request === request
      ? Result.succeed({ job, operation, gaps: A.empty<string>() })
      : Result.fail(job)
  )
  if (A.some(starting, lacksChecksum))
    return yield* stop("Give --checksum. `bun run beep agents fingerprint` prints it with the hash and the length.")
  const kept = yield* keptEvidenceFolder(url)
  const messages = yield* messagesFolder(url)
  const id = yield* holdName(requests)
  const listed = yield* Ref.make<ListedJobs>({ sure: [], unsure: [] })
  const hold = { id, url, pause, listed }
  // The list is read before anything is removed, so one that cannot be read never leaves an erase half done.
  yield* askToWait({ hold, resumed: A.map(resumed, ({ job }) => job), starting })
  const { done, gone } = yield* eraseEach({
    run: { client, kept, messages, reason: input.reason, hold },
    resumed,
    starting
  }).pipe(Effect.tapError(() => sayListed(hold)))
  const last = yield* lastReading({ hold, jobs: A.map(done, ({ job }) => job) })
  // Another machine may have erased them. An erase that this command finished has gathered the messages again already.
  // This comes last, so a table that cannot be removed leaves no sender waiting.
  if (A.isReadonlyArrayEmpty(done)) yield* forgetMessages(messages)
  return lastWords({ kept, done, gone, last })
})

const optionalText = (input: { readonly name: string; readonly description: string }) =>
  Flag.String(input.name).pipe(Flag.withDescription(input.description), Flag.optional)

/**
 * Erase uses the dedicated Worker token and the existing rebuild token.
 *
 * @category programs
 */
export const eraseCommand = Command.make(
  "erase",
  {
    worker: optionalText({ name: "worker", description: "Shared Worker origin (default AGENT_RECORD_WORKER)" }),
    session: Flag.String("session").pipe(
      Flag.atLeast(0),
      Flag.withDescription("Native session identifier. May be repeated, and the other flags then apply to each")
    ),
    harness: Flag.ChoiceWithValue("harness", [
      ["claude-code", "ClaudeCode"],
      ["t3-code", "T3Code"],
      ["codex", "Codex"],
      ["grok", "Grok"]
    ]).pipe(Flag.withDescription("Harness that owns the session (default claude-code)"), Flag.optional),
    person: optionalText({ name: "person", description: "Stamped GitHub login when choosing a sender" }),
    machine: optionalText({ name: "machine", description: "Stamped machine when choosing a sender" }),
    fingerprint: optionalText({ name: "fingerprint", description: "SHA-256 of the original UTF-8 secret" }),
    byteLength: Flag.Int("byte-length").pipe(
      Flag.withDescription("Original secret length in UTF-8 bytes"),
      Flag.optional
    ),
    checksum: optionalText({
      name: "checksum",
      description: "Rolling checksum of the secret, printed by `agents fingerprint` (needed to start, not to resume)"
    }),
    reason: Flag.String("reason").pipe(
      Flag.withDescription("Reason to record on the tombstone, without sensitive values")
    )
  },
  (args) => runErase(args).pipe(Effect.flatMap(Console.log))
).pipe(
  Command.withDescription(
    "Erase shared evidence by session or secret fingerprint, record a tombstone and rebuild Witness"
  ),
  example({
    words: '--session sample --person example --machine studio --reason "requested removal"',
    does: "Erases the selected sender's session and rebuilds the shared tables"
  })
)
