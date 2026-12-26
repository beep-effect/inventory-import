/**
 * Select evidence within one captured run. Multiple manifest entries can reference the same stored bytes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { Sha256 } from "@beep/agent-record-model/Common"
import { EraseEdit } from "@beep/agent-record-model/EraseApi"
import type { Segment } from "@beep/agent-record-model/Evidence"
import { ErasedSession, EvidenceSender, Manifest, ObjectKey, Tombstone } from "@beep/agent-record-model/Evidence"
import type { RunName } from "@beep/agent-record-model/Ingest"

import { namesSession } from "./RefusedSessions.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import { sessionOf } from "./SessionFile.rules.ts"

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
  const [removed, retained] = A.partition(input.segments, (segment) =>
    segment.source.harness === harness && O.contains(sessionOf({ harness, file: segment.file }), sessionId)
      ? Result.succeed(segment)
      : Result.fail(segment)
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
  const senders = A.dedupeWith(
    A.map(matching, ({ capture }) => capture.sender),
    EvidenceSender.equivalence
  )
  const sender = input.target.sender ?? (senders.length === 1 ? senders[0] : undefined)
  if (sender === undefined || !A.some(senders, (candidate) => EvidenceSender.equivalence(candidate, sender)))
    return Result.fail(senders)
  const updates = A.map(
    A.filter(matching, ({ capture }) => EvidenceSender.equivalence(capture.sender, sender)),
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

/** The person and machine as the flags and the messages write them. */
/**
 * A sender as a command prints it, "person/machine".
 *
 * @category formatting
 */
export const senderName = ({ person, machine }: EvidenceSender): string => `${person}/${machine}`

/** Tell whether a name is that of a sender, or of any when none is given. A GitHub login is the same in any case. */
const namesSender = (sender: EvidenceSender | undefined): ((name: string) => boolean) => {
  if (sender === undefined) return () => true
  const wanted = `${Str.toLowerCase(sender.person)}/${sender.machine}`
  return (name) => {
    const [person, machine = ""] = Str.split("/")(name)
    return `${Str.toLowerCase(person)}/${machine}` === wanted
  }
}

/**
 * The senders, as "person/machine", of the runs that have segments in the store and no manifest yet.
 *
 * **Details**
 *
 * A run's manifest arrives last. Until then nothing in the store says which session its segments belong to.
 *
 * @category getters
 */
export const partlyStored = (keys: Iterable<string>): ReadonlyArray<string> => {
  const parts = A.filter(A.map(A.fromIterable(keys), Str.split("/")), ([root]) => root === "evidence")
  const runOf = (key: ReadonlyArray<string>) => A.join(A.take(key, 4), "/")
  const whole = HashSet.fromIterable(
    A.map(
      A.filter(parts, (key) => key[4] === "manifest.json"),
      runOf
    )
  )
  const partly = A.filter(parts, (key) => key[4] === "segments" && !HashSet.has(whole, runOf(key)))
  return A.dedupe(A.map(partly, ([, person, machine]) => `${person}/${machine}`))
}

export type SessionPlan = Data.TaggedEnum<{
  readonly Ready: { readonly erased: ErasedSession; readonly edits: A.NonEmptyReadonlyArray<EraseEdit> }
  readonly Several: { readonly senders: ReadonlyArray<string> }
  readonly Partly: { readonly senders: ReadonlyArray<string>; readonly listed: boolean }
  readonly Gone: {}
  readonly Absent: {}
  readonly Unscanned: {}
}>

/**
 * What the store allows for one session that is to be erased.
 *
 * **Details**
 *
 * `Ready` has the edits, and the session with its sender. `Several` needs the sender chosen. `Partly` means that no
 * manifest names the session while a run of one of the `senders` is only partly stored, and `listed` tells whether the
 * session is on the list of erased sessions. `Gone` is on that list and not stored, and `Absent` is neither.
 * `Unscanned` means that the evidence read is not complete.
 *
 * @see {@link planSession} for what makes one
 * @category models
 */
export const SessionPlan = Data.taggedEnum<SessionPlan>()

type ScannedObjects = HashMap.HashMap<string, { readonly digest: Sha256 }>

/** The edits of a chosen session, each with the object as it was last scanned. */
const readyPlan = ({
  selected,
  objects
}: {
  readonly selected: Result.Result.Success<ReturnType<typeof selectSession>>
  readonly objects: ScannedObjects
}): SessionPlan => {
  const edits = O.all(
    A.flatMap(selected.updates, ({ manifestKey, retained, blobs }) => [
      objects.pipe(
        HashMap.get(manifestKey),
        O.map(({ digest }) =>
          EraseEdit.make({
            key: manifestKey,
            before: digest,
            ...O.match(retained, { onNone: () => ({}), onSome: (manifest) => ({ retained: manifest }) })
          })
        )
      ),
      ...A.map(blobs, (key) =>
        objects.pipe(
          HashMap.get(key),
          O.map(({ digest }) => EraseEdit.make({ key, before: digest }))
        )
      )
    ])
  )
  return edits.pipe(
    O.filter(A.isArrayNonEmpty),
    O.match({
      onNone: () => SessionPlan.Unscanned(),
      onSome: (found) => SessionPlan.Ready({ erased: selected.erased, edits: found })
    })
  )
}

/**
 * Plan the erase of one session from the evidence as it was read.
 *
 * **Details**
 *
 * A half-stored run comes before `Gone` and `Absent`, since it can hold the session. With a sender in the target only
 * that sender's runs count. A session stored from that machine under another spelling of the person's login is not gone:
 * the spelling has to be chosen, since the store keeps it as it was sent.
 *
 * @see {@link SessionPlan} for the answers
 * @category constructors
 */
export const planSession = (input: {
  readonly target: ErasedSession
  readonly captures: ReadonlyArray<StoredCapture>
  readonly objects: ScannedObjects
  readonly listed: Pick<RefusedSessions, "entries">
}): SessionPlan => {
  const { target, objects } = input
  const selected = selectSession(input)
  if (Result.isSuccess(selected)) return readyPlan({ selected: selected.success, objects })
  const senders = A.map(selected.failure, senderName)
  const isWanted = namesSender(target.sender)
  const alike = A.filter(senders, isWanted)
  if (A.isReadonlyArrayNonEmpty(alike)) return SessionPlan.Several({ senders: alike })
  const partly = objects.pipe(HashMap.keys, partlyStored, A.filter(isWanted))
  const listed = namesSession(input.listed)(target)
  if (A.isReadonlyArrayNonEmpty(partly)) return SessionPlan.Partly({ senders: partly, listed })
  if (listed) return SessionPlan.Gone()
  return A.isReadonlyArrayEmpty(senders) ? SessionPlan.Absent() : SessionPlan.Several({ senders })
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
