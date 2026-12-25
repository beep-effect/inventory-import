/**
 * Resolve a session or secret against shared evidence, journal the erase, and publish a clean Witness generation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Sha256 } from "@beep/agent-record-model/Common"
import { EraseBatch, EraseEdit } from "@beep/agent-record-model/EraseApi"
import { Erased } from "@beep/agent-record-model/Evidence"
import { ErasedSecret, ErasedSession, EvidenceSender, Manifest } from "@beep/agent-record-model/Evidence"
import { UnknownValue } from "@beep/schema/Wire"

import type { RefusalsStopped, TransferStopped } from "./AgentRecordTool.errors.ts"
import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import { example } from "./Door.data.ts"
import { selectSession } from "./Erase.rules.ts"
import type { EraseSnapshot } from "./EraseSnapshot.task.ts"
import { eraseSnapshot } from "./EraseSnapshot.task.ts"
import { Fingerprint, RollingChecksum } from "./Fingerprint.schema.ts"
import { scanChunks } from "./Fingerprint.task.ts"
import { fingerprintEdits } from "./FingerprintErase.task.ts"
import { keptEvidenceFolder, readerFolders } from "./KeptEvidence.task.ts"
import { refusalsAtHand } from "./RefusedSessions.task.ts"
import { publishSharedRebuild } from "./SharedRebuild.task.ts"
import { urlOf } from "./Transfer.command.ts"
import { remote } from "./Transfer.task.ts"

const stop = (reason: string) => RebuildStopped.make({ reason })
type Needs =
  | Digest.Digest
  | SecureRandom.SecureRandom
  | HttpClient.HttpClient
  | FileSystem.FileSystem
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner
  | Scope.Scope
type Failure =
  | Config.ConfigError
  | S.SchemaError
  | RebuildStopped
  | RefusalsStopped
  | PlatformError.PlatformError
  | TransferStopped

/** What an erase was asked for on the command line. */
interface EraseInput {
  readonly worker: O.Option<string>
  readonly session: O.Option<string>
  readonly harness: O.Option<"ClaudeCode" | "T3Code" | "Codex" | "Grok">
  readonly fingerprint: O.Option<string>
  readonly byteLength: O.Option<number>
  readonly checksum: O.Option<string>
  readonly person: O.Option<string>
  readonly machine: O.Option<string>
  readonly reason: string
}

/** What is erased, and the secret's fingerprint when a secret is. */
interface Target {
  readonly erased: Erased
  readonly fingerprint: Fingerprint | undefined
}

/** An erase as it is planned: what it removes and the files whose holes it passed. */
interface Planned {
  readonly erased: Erased
  readonly edits: ReadonlyArray<EraseEdit>
  readonly gaps: ReadonlyArray<string>
}

/** An erase that the Worker has journaled, with the files whose holes its plan passed. */
interface Started {
  readonly operation: Sha256
  readonly gaps: ReadonlyArray<string>
}

type Client = Effect.Success<ReturnType<typeof remote>>["erase"]

/** Each way the flags can be given wrongly, with what to say. */
const flagRules: ReadonlyArray<readonly [(input: EraseInput) => boolean, string]> = [
  [
    (input) => Str.isEmpty(Str.trim(input.reason)) || O.isSome(input.session) === O.isSome(input.fingerprint),
    "Give a reason and exactly one of --session or --fingerprint."
  ],
  [
    (input) =>
      O.isSome(input.person) !== O.isSome(input.machine) || (O.isSome(input.person) && O.isNone(input.session)),
    "Use --person and --machine together for a session erase."
  ],
  [
    (input) => O.isSome(input.fingerprint) !== O.isSome(input.byteLength),
    "A fingerprint erase requires its original UTF-8 --byte-length."
  ],
  [(input) => O.isSome(input.checksum) && O.isNone(input.fingerprint), "Use --checksum only with --fingerprint."],
  [(input) => O.isSome(input.harness) && O.isNone(input.session), "Use --harness only with --session."]
]

/** Refuse flags given wrongly, with the first rule they break. */
const checkFlags = (input: EraseInput): Effect.Effect<void, RebuildStopped> => {
  const broken = A.findFirst(flagRules, ([breaks]) => breaks(input))
  return O.isSome(broken) ? Effect.fail(stop(broken.value[1])) : Effect.void
}

/** Whether a session identifier is a bare name, no path. */
const isBareSession = (session: string): boolean => session !== "." && session !== ".." && /^[^/\\\s]+$/.test(session)

/** A session to erase, from the sender the flags name when they name one. */
const sessionTarget = Effect.fnUntraced(function* ({
  input,
  session
}: {
  readonly input: EraseInput
  readonly session: string
}): Effect.fn.Return<Target, S.SchemaError | RebuildStopped> {
  if (!isBareSession(session)) return yield* stop("Give a session identifier without a path.")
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
}): Effect.fn.Return<Target, S.SchemaError | RebuildStopped, Digest.Digest> {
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

/** What the flags ask to erase: a session or a secret. */
const targetOf = (input: EraseInput): Effect.Effect<Target, S.SchemaError | RebuildStopped, Digest.Digest> => {
  if (O.isSome(input.session)) return sessionTarget({ input, session: input.session.value })
  if (O.isSome(input.fingerprint) && O.isSome(input.byteLength))
    return secretTarget({
      reason: input.reason,
      fingerprint: input.fingerprint.value,
      byteLength: input.byteLength.value,
      checksum: input.checksum
    })
  return Effect.fail(stop("Give a positive UTF-8 byte length."))
}

/** The edits that erase a session: its sender chosen from the captures, and each object it touches as last scanned. */
const sessionEdits = Effect.fnUntraced(function* ({
  snapshot,
  erased
}: {
  readonly snapshot: EraseSnapshot
  readonly erased: Erased
}): Effect.fn.Return<{ readonly erased: Erased; readonly edits: ReadonlyArray<EraseEdit> }, RebuildStopped> {
  if (!Erased.guards.Session(erased)) return yield* stop("A session target is required.")
  const selected = yield* Effect.fromResult(
    selectSession({ captures: snapshot.captures, target: ErasedSession.make(erased) })
  ).pipe(
    Effect.mapError((senders) =>
      stop(
        A.isReadonlyArrayEmpty(senders)
          ? "No matching session in the captured manifests."
          : `Choose --person and --machine from ${A.join(
              A.map(senders, (s) => `${s.person}/${s.machine}`),
              ", "
            )}. No objects changed.`
      )
    )
  )
  const changes = Result.all(
    Iterable.flatMap(selected.updates, (update) =>
      Iterable.map([update.manifestKey, ...update.blobs], (key) => {
        const old = HashMap.get(snapshot.objects, key)
        if (O.isNone(old)) return Result.fail(stop("A selected object was not scanned. No erase started."))
        const retained =
          key === update.manifestKey && O.isSome(update.retained)
            ? { retained: Manifest.make(update.retained.value) }
            : {}
        return Result.succeed(EraseEdit.make({ key, before: old.value.digest, ...retained }))
      })
    )
  )
  return { erased: selected.erased, edits: yield* Effect.fromResult(changes) }
})

/** The edits that erase what was asked for, with the files whose holes the search for a secret passed. */
const editsOf = ({
  snapshot,
  target
}: {
  readonly snapshot: EraseSnapshot
  readonly target: Target
}): Effect.Effect<Planned, RebuildStopped | PlatformError.PlatformError, Digest.Digest | FileSystem.FileSystem> =>
  target.fingerprint === undefined
    ? sessionEdits({ snapshot, erased: target.erased }).pipe(Effect.map((plan) => ({ ...plan, gaps: A.empty() })))
    : fingerprintEdits({ snapshot, target: target.fingerprint }).pipe(
        Effect.map((plan) => ({ ...plan, erased: target.erased }))
      )

/** What to say of the holes a search passed, or nothing when there were none. */
const holesPassed = (gaps: ReadonlyArray<string>): string =>
  A.match(gaps, {
    onEmpty: () => "",
    onNonEmpty: (files) =>
      ` Passed ${files.length} ${files.length === 1 ? "hole" : "holes"} in captured files, where no earlier range is ` +
      "stored for that machine and file. A part of the value at the edge of a hole cannot be found. The files: " +
      `${A.join(A.dedupe(files), ", ")}.`
  })

/** What to say of evidence that a search for a secret could not see, or nothing for a session. */
const notYetSent = (target: Target): string =>
  target.fingerprint === undefined
    ? ""
    : " This covers only what is stored now. A run captured but not yet sent can still bring the value back: run " +
      "`bun run beep agents send` on each capturing machine, then run this erase again."

/** What to say of the copies no erase reaches, which stay on the machines that captured what is gone. */
const stillOnMachines =
  " Each capturing machine still keeps what it sent under `sent/` in its data folder, and nothing removes that copy: " +
  "a rebuild with `--data` over that folder reads it again."

/** What to say when nothing matched. A wrong fingerprint looks the same as a value that is not stored. */
const nothingFound = ({ target, gaps }: { readonly target: Target; readonly gaps: ReadonlyArray<string> }): string =>
  target.fingerprint === undefined
    ? "No matching evidence objects. No erase started."
    : `No matching evidence objects. No erase started. A mistyped hash, length or checksum also finds nothing.${holesPassed(gaps)}${notYetSent(target)}`

/** Journal a new erase on the Worker, from the evidence as it is now, and give its operation. */
const startErase = Effect.fnUntraced(function* ({
  client,
  url,
  kept,
  revision,
  request,
  target,
  reason
}: {
  readonly client: Client
  readonly url: string
  readonly kept: string
  readonly revision: EraseBatch["revision"] | undefined
  readonly request: Sha256
  readonly target: Target
  readonly reason: string
}): Effect.fn.Return<Started, Failure, Needs> {
  if (revision === undefined) return yield* stop("The Worker did not supply an evidence revision. No erase started.")
  if (target.fingerprint !== undefined && O.isNone(target.fingerprint.checksum))
    return yield* stop("Give --checksum. `bun run beep agents fingerprint` prints it with the hash and the length.")
  const snapshot = yield* eraseSnapshot({ url, kept })
  const { erased, edits, gaps } = yield* editsOf({ snapshot, target })
  if (!A.isReadonlyArrayNonEmpty(edits)) return yield* stop(nothingFound({ target, gaps }))
  const digest = yield* Digest.Digest
  const nonce = yield* SecureRandom.SecureRandom.use((r) => r.uuidV4())
  const id = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(nonce))
  const operation = Sha256.make(id)
  const batch = EraseBatch.make({ operation, request, revision, erased, reason, edits })
  yield* client
    .start({ payload: batch })
    .pipe(
      Effect.mapError(() => stop("Could not confirm the erase journal. Rerun the same command to check its state."))
    )
  return { operation, gaps }
})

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

/** What to say of the folders that other runs left, or nothing when there are none. */
const othersLeft = ({ kept, others }: { readonly kept: string; readonly others: ReadonlyArray<string> }): string =>
  A.match(others, {
    onEmpty: () => "",
    onNonEmpty: (names) =>
      ` Other runs' folders are still in ${kept} and may hold copies of what was erased: ${A.join(names, ", ")}. ` +
      "Delete each one by hand once no run is working in it."
  })

const runErase = Effect.fn("agents.erase")(function* (input: EraseInput): Effect.fn.Return<string, Failure, Needs> {
  yield* checkFlags(input)
  const target = yield* targetOf(input)
  const origin = O.isSome(input.worker) ? input.worker.value : yield* Config.String("AGENT_RECORD_WORKER")
  const url = yield* urlOf(origin)
  const credential = yield* Config.Redacted("AGENT_RECORD_ERASE")
  const client = (yield* remote({ url, credential })).erase
  const digest = yield* Digest.Digest
  const signature = yield* UnknownValue.FromJson.encodeEffect([
    target.erased,
    input.reason,
    target.fingerprint?.byteLength ?? 0
  ])
  const identifier = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(signature))
  const request = Sha256.make(identifier)
  const state = yield* client
    .status()
    .pipe(
      Effect.mapError(() =>
        stop("Could not authorize erase. Check the dedicated erase credential and its operator binding.")
      )
    )
  if (state.operation !== undefined && state.request !== request)
    return yield* stop("Another erase is unfinished. Resume its original command first.")
  const kept = yield* keptEvidenceFolder(url)
  // Read before anything is removed, so a list that cannot be read never leaves an erase half done.
  const refused = yield* refusalsAtHand(url)
  // The plan's copies of the evidence go with this scope, before the rebuild takes its own.
  const { operation, gaps } =
    state.operation === undefined
      ? yield* startErase({ client, url, kept, revision: state.revision, request, target, reason: input.reason }).pipe(
          Effect.scoped
        )
      : { operation: state.operation, gaps: A.empty<string>() }
  yield* applyAll({ client, operation })
  const published = yield* publishSharedRebuild({ url, kept, refused, erase: true }).pipe(Effect.scoped)
  // This erase's own folders are gone by now, so any that is left belongs to another run.
  const others = yield* readerFolders(kept)
  yield* client
    .finish({ params: { operation }, query: { generation: published.generation } })
    .pipe(Effect.mapError(() => stop("Could not confirm Witness cleanup. Rerun this erase to resume.")))
  const notes = A.join([holesPassed(gaps), notYetSent(target), stillOnMachines, othersLeft({ kept, others })], "")
  return `Erase complete. Tombstone ${operation}. ${published.summary}${notes}`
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
    session: optionalText({ name: "session", description: "Native session identifier" }),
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
  (args) => runErase(args).pipe(Effect.scoped, Effect.flatMap(Console.log))
).pipe(
  Command.withDescription(
    "Erase shared evidence by session or secret fingerprint, record a tombstone and rebuild Witness"
  ),
  example({
    words: '--session sample --person example --machine studio --reason "requested removal"',
    does: "Erases the selected sender's session and rebuilds the shared tables"
  })
)
