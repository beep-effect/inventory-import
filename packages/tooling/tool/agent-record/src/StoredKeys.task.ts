/**
 * Count the secrets that still stand in the stored evidence. The one thing not to break: only numbers leave this
 * module, and nothing here asks for a file system, so no stored text can reach a disk.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Segment } from "@beep/agent-record-model/Evidence"
import { Manifest, SecretKind } from "@beep/agent-record-model/Evidence"
import { Redactor } from "@beep/agent-record-model/Redactor"

import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import type { Client, Listed } from "./KeptEvidence.task.ts"
import { listEvidence } from "./KeptEvidence.task.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import { namesPrivateModel } from "./PrivateModels.rules.ts"
import { unpackSegment } from "./SegmentBytes.rules.ts"
import { sessionOf } from "./SessionFile.rules.ts"
import { countInvalidJsonLines } from "./WitnessText.task.ts"

/**
 * What stands in a store, as numbers only.
 *
 * @category models
 */
export interface StoredKeys {
  /** How many stored objects were read. */
  readonly read: number
  /** How many could not be fetched or opened. */
  readonly unread: number
  /** How many of the objects read hold at least one secret. */
  readonly holding: number
  /** How many secrets of each kind stand in them. */
  readonly kinds: HashMap.HashMap<SecretKind, number>
  /** How many lines the transcripts have. */
  readonly lines: number
  /** How many of those are no JSON. */
  readonly unreadableLines: number
  /** How many sessions were left out since a private model ran in them. */
  readonly leftOut: number
  /** How many segments were not read, since no manifest that could be read names them. */
  readonly unnamed: number
}

const nothing: StoredKeys = {
  read: 0,
  unread: 0,
  holding: 0,
  kinds: HashMap.empty(),
  lines: 0,
  unreadableLines: 0,
  leftOut: 0,
  unnamed: 0
}

const together = (counts: ReadonlyArray<StoredKeys>): StoredKeys =>
  A.reduce(counts, nothing, (sum, one) => ({
    read: sum.read + one.read,
    unread: sum.unread + one.unread,
    holding: sum.holding + one.holding,
    kinds: HashMap.reduce(one.kinds, sum.kinds, (kinds, count, kind) =>
      HashMap.modifyAt(kinds, kind, (before) => O.some(O.getOrElse(before, () => 0) + count))
    ),
    lines: sum.lines + one.lines,
    unreadableLines: sum.unreadableLines + one.unreadableLines,
    leftOut: sum.leftOut + one.leftOut,
    unnamed: sum.unnamed + one.unnamed
  }))

/** The refusal where the store gives no list. It names no place in it. */
const unlisted = () =>
  RebuildStopped.make({
    reason: "The store could not be listed, so nothing was counted. Run this again."
  })

/** One object of the store, with what its run's manifest says of it. */
interface Part {
  readonly listed: Listed
  readonly named: O.Option<Segment>
}

/** What one object holds, and whether its lines name a private model. */
interface Counted {
  readonly counts: StoredKeys
  readonly isPrivate: boolean
}

const linesIn = (text: string): Pick<StoredKeys, "lines" | "unreadableLines"> => ({
  lines: A.countBy(Str.split(text, "\n"), Str.isNonEmpty),
  unreadableLines: countInvalidJsonLines(text)
})

const isSegment = ({ file }: Listed): boolean => Str.endsWith(".seg")(file)

/** An object's bytes as they were captured. Only a segment is packed, and its manifest gives its size. */
const opened = ({ part, stored }: { readonly part: Part; readonly stored: Uint8Array }): O.Option<Uint8Array> =>
  O.match(part.named, {
    onNone: () => O.some(stored),
    onSome: ({ size }) => unpackSegment({ stored, size })
  })

const isTranscript = ({ named }: Part): boolean => O.exists(named, ({ file }) => Str.endsWith(".jsonl")(file))

/** Fetch one object into memory. One that does not come, or that an erase has taken since, is counted as unread. */
const fetched = Effect.fnUntraced(function* (input: {
  readonly client: Client
  readonly listed: Listed
}): Effect.fn.Return<O.Option<Uint8Array>> {
  const { person, machine, run, file } = input.listed
  return yield* input.client.read({ query: { person, machine, run, file } }).pipe(Effect.option)
})

/** Count what one object's text holds, and forget the text. */
const counted = Effect.fnUntraced(function* (input: {
  readonly part: Part
  readonly stored: O.Option<Uint8Array>
  readonly models: PrivateModelList
}): Effect.fn.Return<Counted, never, Redactor> {
  const { part, stored, models } = input
  const bytes = O.flatMap(stored, (stored) => opened({ part, stored }))
  if (O.isNone(bytes)) return { counts: { ...nothing, unread: 1 }, isPrivate: false }
  const text = new TextDecoder().decode(bytes.value)
  if (namesPrivateModel({ lines: text, models })) return { counts: nothing, isPrivate: true }
  const redactor = yield* Redactor
  const { redactions } = yield* redactor.redact(bytes.value)
  const counts: StoredKeys = {
    ...nothing,
    read: 1,
    holding: A.isReadonlyArrayEmpty(redactions) ? 0 : 1,
    kinds: HashMap.fromIterable(A.map(redactions, ({ kind, count }) => [kind, count] as const)),
    ...(isTranscript(part) ? linesIn(text) : {})
  }
  return { counts, isPrivate: false }
})

/** The session that an object is a part of. A file of no session stands for itself. */
const togetherWith = ({ listed, named }: Part): string =>
  O.match(named, {
    onNone: () => listed.key,
    onSome: ({ file, source: { harness, root } }) =>
      A.join(
        [
          listed.person,
          listed.machine,
          harness,
          ...O.match(sessionOf({ harness, file }), {
            onNone: () => [root, file],
            onSome: (session) => [session]
          })
        ],
        "\n"
      )
  })

/** One session's objects, one after the other. When one of them names a private model, no count of any is kept. */
const sessionCounted = Effect.fnUntraced(function* (input: {
  readonly client: Client
  readonly parts: ReadonlyArray<Part>
  readonly models: PrivateModelList
}): Effect.fn.Return<StoredKeys, never, Redactor> {
  const { client, parts, models } = input
  const all = yield* Effect.forEach(
    parts,
    Effect.fnUntraced(function* (part): Effect.fn.Return<Counted, never, Redactor> {
      const stored = yield* fetched({ client, listed: part.listed })
      return yield* counted({ part, stored, models })
    }),
    { concurrency: 1 }
  )
  return A.some(all, ({ isPrivate }) => isPrivate)
    ? { ...nothing, leftOut: 1 }
    : together(A.map(all, ({ counts }) => counts))
})

/** One run's manifest: what it holds itself, and the segments it names, by their keys. */
const manifestRead = Effect.fnUntraced(function* (input: {
  readonly client: Client
  readonly listed: Listed
  readonly models: PrivateModelList
}): Effect.fn.Return<
  { readonly counts: StoredKeys; readonly named: ReadonlyArray<readonly [string, Segment]> },
  never,
  Redactor
> {
  const { client, listed, models } = input
  const stored = yield* fetched({ client, listed })
  const { counts } = yield* counted({ part: { listed, named: O.none() }, stored, models })
  const manifest = yield* Effect.fromOption(stored).pipe(
    Effect.flatMap((bytes) => Manifest.FromJson.decodeEffect(new TextDecoder().decode(bytes))),
    Effect.option
  )
  const prefix = `evidence/${listed.person}/${listed.machine}/${listed.run}/segments`
  const named = A.flatMap(O.toArray(manifest), ({ segments }) =>
    A.map(segments, (segment) => [`${prefix}/${segment.sha256}.seg`, segment] as const)
  )
  return { counts, named }
})

/**
 * Read every object of a store once, and count the secrets that the redactor of today still finds in it.
 *
 * **Details**
 *
 * Each object is in memory while it is counted and nowhere else. A segment is opened to the size its manifest gives, as
 * a rebuild opens it. A session with a private model in any of its stored files is left out of every count but its own.
 * A segment that no manifest names is not read, since nothing says which session it belongs to.
 *
 * **Gotchas**
 *
 * A range that was captured twice is stored twice and counted twice. `MachineSecret` counts the secrets of the
 * environment that the redactor was made with, not those of the machine that captured. Nothing says which object could
 * not be read, since a key names a person, a machine and a run.
 *
 * @see {@link storedKeysLines} for the report
 * @category programs
 */
export const countStoredKeys = Effect.fn("agents.countStoredKeys")(function* (input: {
  readonly client: Client
  readonly models: PrivateModelList
}): Effect.fn.Return<StoredKeys, RebuildStopped, Redactor> {
  const { client, models } = input
  const listed = yield* listEvidence({ client, stopped: unlisted })
  const [manifests, others] = A.partition(listed, (one) =>
    one.file === "manifest.json" ? Result.succeed(one) : Result.fail(one)
  )
  const read = yield* Effect.forEach(manifests, (one) => manifestRead({ client, listed: one, models }), {
    concurrency: 6
  })
  const named = HashMap.fromIterable(A.flatMap(read, ({ named }) => named))
  const all = A.map(others, (one): Part => ({ listed: one, named: HashMap.get(named, one.key) }))
  const [parts, unnamed] = A.partition(all, (one) =>
    isSegment(one.listed) && O.isNone(one.named) ? Result.fail(one) : Result.succeed(one)
  )
  const sessions = yield* Effect.forEach(
    R.values(A.groupBy(parts, togetherWith)),
    (parts) => sessionCounted({ client, parts, models }),
    { concurrency: 6 }
  )
  return together([...A.map(read, ({ counts }) => counts), ...sessions, { ...nothing, unnamed: unnamed.length }])
})

/**
 * The report of a count: numbers and the names of the kinds.
 *
 * @see {@link countStoredKeys} for what each number leaves out
 * @category formatting
 */
export const storedKeysLines = (stored: StoredKeys): ReadonlyArray<string> => [
  `Stored objects read: ${stored.read}. Could not be read: ${stored.unread}.`,
  `Objects with something that looks like a key: ${stored.holding}.`,
  ...A.map(
    SecretKind.literals,
    (kind) =>
      `  ${kind}: ${stored.kinds.pipe(
        HashMap.get(kind),
        O.getOrElse(() => 0)
      )}`
  ),
  `Lines of transcripts: ${stored.lines}. Lines that are not whole: ${stored.unreadableLines}.`,
  `Sessions left out since a private model ran in them: ${stored.leftOut}.`,
  `Segments not read since no manifest names them: ${stored.unnamed}.`,
  "HighEntropy is text that only looks random. MachineSecret knows the secrets of this command's environment alone.",
  "Nothing was written."
]
