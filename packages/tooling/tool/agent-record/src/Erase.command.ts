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

import { Sha256 } from "@beep/agent-record-model/Common"
import { EraseBatch, EraseEdit } from "@beep/agent-record-model/EraseApi"
import { Erased } from "@beep/agent-record-model/Evidence"
import { ErasedSecret, ErasedSession, EvidenceSender, Manifest } from "@beep/agent-record-model/Evidence"
import { UnknownValue } from "@beep/schema/Wire"

import type { TransferStopped } from "./AgentRecordTool.errors.ts"
import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import { example } from "./Door.data.ts"
import { selectSession } from "./Erase.rules.ts"
import { eraseSnapshot } from "./EraseSnapshot.task.ts"
import type { Fingerprint } from "./Fingerprint.task.ts"
import { scanChunks } from "./Fingerprint.task.ts"
import { fingerprintEdits } from "./FingerprintErase.task.ts"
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
  | Scope.Scope
type Failure = Config.ConfigError | S.SchemaError | RebuildStopped | PlatformError.PlatformError | TransferStopped

const runErase = Effect.fn("agents.erase")(function* (input: {
  readonly worker: O.Option<string>
  readonly session: O.Option<string>
  readonly harness: O.Option<"ClaudeCode" | "T3Code" | "Codex" | "Grok">
  readonly fingerprint: O.Option<string>
  readonly byteLength: O.Option<number>
  readonly person: O.Option<string>
  readonly machine: O.Option<string>
  readonly reason: string
}): Effect.fn.Return<string, Failure, Needs> {
  if (Str.isEmpty(Str.trim(input.reason)) || O.isSome(input.session) === O.isSome(input.fingerprint))
    return yield* stop("Give a reason and exactly one of --session or --fingerprint.")
  if (O.isSome(input.person) !== O.isSome(input.machine) || (O.isSome(input.person) && O.isNone(input.session)))
    return yield* stop("Use --person and --machine together for a session erase.")
  if (O.isSome(input.fingerprint) !== O.isSome(input.byteLength))
    return yield* stop("A fingerprint erase requires its original UTF-8 --byte-length.")
  if (O.isSome(input.harness) && O.isNone(input.session)) return yield* stop("Use --harness only with --session.")
  let erased: Erased
  let fingerprint: Fingerprint | undefined
  if (O.isSome(input.session)) {
    if (input.session.value === "." || input.session.value === ".." || !/^[^/\\\s]+$/.test(input.session.value))
      return yield* stop("Give a session identifier without a path.")
    const sender =
      O.isSome(input.person) && O.isSome(input.machine)
        ? yield* EvidenceSender.decodeEffect({ person: input.person.value, machine: input.machine.value })
        : undefined
    erased = ErasedSession.make({
      harness: O.getOrElse(input.harness, () => "ClaudeCode"),
      sessionId: input.session.value,
      ...(sender !== undefined ? { sender } : {})
    })
  } else if (
    O.isSome(input.fingerprint) &&
    O.isSome(input.byteLength) &&
    Number.isSafeInteger(input.byteLength.value) &&
    input.byteLength.value > 0
  ) {
    const value = yield* Sha256.decodeEffect(input.fingerprint.value)
    fingerprint = { fingerprint: value, byteLength: input.byteLength.value }
    erased = ErasedSecret.make({ fingerprint: value })
    const matches = yield* scanChunks({
      target: fingerprint,
      chunks: [{ key: "reason", bytes: new TextEncoder().encode(input.reason) }]
    })
    if (HashSet.size(matches) > 0)
      return yield* stop("The reason contains the value selected for erasure. Give a reason without the secret.")
  } else return yield* stop("Give a positive UTF-8 byte length.")
  const origin = O.isSome(input.worker) ? input.worker.value : yield* Config.String("AGENT_RECORD_WORKER")
  const url = yield* urlOf(origin)
  const credential = yield* Config.Redacted("AGENT_RECORD_ERASE")
  const client = (yield* remote({ url, credential })).erase
  const digest = yield* Digest.Digest
  const signature = yield* UnknownValue.FromJson.encodeEffect([erased, input.reason, fingerprint?.byteLength ?? 0])
  const identifier = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(signature))
  const request = Sha256.make(identifier)
  const state = yield* client
    .status()
    .pipe(
      Effect.mapError(() =>
        stop("Could not authorize erase. Check the dedicated erase credential and its operator binding.")
      )
    )
  let operation = state.operation
  if (operation !== undefined && state.request !== request)
    return yield* stop("Another erase is unfinished. Resume its original command first.")
  if (operation === undefined) {
    if (state.revision === undefined)
      return yield* stop("The Worker did not supply an evidence revision. No erase started.")
    const snapshot = yield* eraseSnapshot(url)
    let edits: ReadonlyArray<EraseEdit>
    if (fingerprint !== undefined) edits = yield* fingerprintEdits({ snapshot, target: fingerprint })
    else {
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
      erased = selected.erased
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
      edits = yield* Effect.fromResult(changes)
    }
    if (!A.isReadonlyArrayNonEmpty(edits)) return yield* stop("No matching evidence objects. No erase started.")
    const nonce = yield* SecureRandom.SecureRandom.use((r) => r.uuidV4())
    const id = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(nonce))
    operation = Sha256.make(id)
    const batch = EraseBatch.make({ operation, request, revision: state.revision, erased, reason: input.reason, edits })
    yield* client
      .start({ payload: batch })
      .pipe(
        Effect.mapError(() => stop("Could not confirm the erase journal. Rerun the same command to check its state."))
      )
  }
  let applied = false
  while (!applied) {
    applied = yield* client
      .apply({ params: { operation } })
      .pipe(Effect.mapError(() => stop("Could not confirm the evidence edits. Rerun this erase to resume.")))
  }
  const published = yield* publishSharedRebuild({ url, erase: true })
  yield* client
    .finish({ params: { operation }, query: { generation: published.generation } })
    .pipe(Effect.mapError(() => stop("Could not confirm Witness cleanup. Rerun this erase to resume.")))
  return `Erase complete. Tombstone ${operation}. ${published.summary}`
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
