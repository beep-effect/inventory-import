/**
 * Select evidence within one captured run. Multiple manifest entries can reference the same stored bytes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { Harness } from "@beep/agent-record-model/Common"
import type { Segment } from "@beep/agent-record-model/Evidence"
import { ErasedSession, EvidenceSender, Manifest, ObjectKey, Tombstone } from "@beep/agent-record-model/Evidence"
import type { RunName } from "@beep/agent-record-model/Ingest"

import { CodexThreadId, codexThreadOf } from "./CodexCapture.schema.ts"
import { GrokSessionId } from "./GrokCapture.schema.ts"
import { T3ThreadId, t3ThreadOf } from "./T3Capture.schema.ts"

/**
 * Partition a manifest by the selected session’s source paths.
 *
 * @category constructors
 */
export const sessionErasePlan = (input: {
  readonly target: ErasedSession
  readonly segments: ReadonlyArray<Segment>
}) => {
  const { sessionId, harness } = input.target
  const matchesPath = Harness.matchOrElse(
    harness,
    {
      ClaudeCode: () => (file: string) =>
        !Str.includes(sessionId, "/") &&
        sessionId !== "." &&
        sessionId !== ".." &&
        (file === `${sessionId}.jsonl` || Str.startsWith(file, `${sessionId}/`)),
      T3Code: () => (file: string) =>
        S.is(T3ThreadId)(sessionId) && t3ThreadOf(file) === sessionId && Str.endsWith(".json")(file),
      Codex: () => (file: string) =>
        S.is(CodexThreadId)(sessionId) && file !== sessionId && codexThreadOf(file) === sessionId,
      Grok: () => (file: string) => S.is(GrokSessionId)(sessionId) && Str.startsWith(`${sessionId}/`)(file)
    },
    () => () => false
  )
  const [removed, retained] = A.partition(input.segments, (segment) =>
    segment.source.harness === harness && matchesPath(segment.file) ? Result.succeed(segment) : Result.fail(segment)
  )
  const shared = HashSet.fromIterable(A.map(retained, (segment) => segment.sha256))
  const hashes = A.dedupe(A.map(removed, (segment) => segment.sha256))
  return { retained, removed, unreferenced: A.filter(hashes, (hash) => !HashSet.has(shared, hash)) }
}

/**
 * The sender comes from the authenticated storage prefix. The writer in the manifest is untrusted.
 *
 * @category models
 */
export interface StoredCapture {
  readonly sender: EvidenceSender
  readonly run: RunName
  readonly manifest: Manifest
}

/**
 * Produce one change set for a store transaction, after resolving all matching senders.
 *
 * @category constructors
 */
export const selectSession = (input: {
  readonly target: ErasedSession
  readonly captures: ReadonlyArray<StoredCapture>
}) => {
  const matching = A.flatMap(input.captures, (capture) => {
    const plan = sessionErasePlan({ target: input.target, segments: capture.manifest.segments })
    return A.isReadonlyArrayNonEmpty(plan.removed) ? [{ capture, plan }] : []
  })
  const sameSender = S.toEquivalence(EvidenceSender)
  const senders = A.dedupeWith(
    A.map(matching, ({ capture }) => capture.sender),
    sameSender
  )
  const sender = input.target.sender ?? (senders.length === 1 ? senders[0] : undefined)
  if (sender === undefined || !A.some(senders, (candidate) => sameSender(candidate, sender)))
    return Result.fail(senders)
  const updates = A.map(
    A.filter(matching, ({ capture }) => sameSender(capture.sender, sender)),
    ({ capture, plan }) => {
      const prefix = `evidence/${sender.person}/${sender.machine}/${capture.run}/`
      const manifestKey = ObjectKey.make(`${prefix}manifest.json`)
      const blobs = A.map(plan.unreferenced, (hash) => ObjectKey.make(`${prefix}segments/${hash}.seg`))
      const retained = A.isReadonlyArrayNonEmpty(plan.retained)
        ? O.some(Manifest.make(Struct.assign(capture.manifest, { segments: plan.retained })))
        : O.none()
      return { manifestKey, retained, blobs }
    }
  )
  return Result.succeed({
    updates,
    erased: ErasedSession.make(Struct.assign(input.target, { sender })),
    objects: A.reduce(updates, 0, (count, update) => count + update.blobs.length + (O.isNone(update.retained) ? 1 : 0))
  })
}

const prepareSessionErase = (
  input: Parameters<typeof selectSession>[0] & {
    readonly by: Segment["writer"]
    readonly reason: string
    readonly erasedAt: DateTime.Utc
  }
) =>
  Result.map(selectSession(input), ({ updates, erased, objects }) => ({
    updates,
    tombstone: Tombstone.make({ erased, objects, by: input.by, reason: input.reason, erasedAt: input.erasedAt })
  }))

/**
 * The storage transaction receives only keys and replacement manifests belonging to the resolved sender.
 *
 * @category models
 */
export type SessionEraseChanges = Result.Result.Success<ReturnType<typeof prepareSessionErase>>

/**
 * Resolve the target before admitting any write to the evidence store.
 *
 * @category programs
 */
export const eraseSession = <E, R>(
  input: Parameters<typeof prepareSessionErase>[0] & {
    readonly commit: (changes: SessionEraseChanges) => Effect.Effect<void, E, R>
  }
) => prepareSessionErase(input).pipe(Effect.fromResult, Effect.flatMap(input.commit))
