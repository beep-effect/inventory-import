/**
 * What a capture gives each session that it takes: the repository it is kept under, and which of its files' copies.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { RepositoryName } from "@beep/agent-record-model/Common"
import { Cursor } from "@beep/agent-record-model/Evidence"

import { bytesCaptured } from "./CaptureFile.task.ts"
import type { LedgerEntry } from "./CaptureLedger.schema.ts"
import type { SessionSeen } from "./ClaudeThreads.task.ts"
import { EnrolledRepository } from "./LocalEnrollment.schema.ts"
import { remoteName } from "./ThreadSigns.rules.ts"

/**
 * Whether a file is a transcript, which is only ever added to. Every other file of a session is written whole.
 *
 * @category predicates
 */
export const isTranscript = Str.endsWith(".jsonl")

/** The `owner/name` of a remote on a host. One that is a folder on this machine names no repository. */
const remoteRepository = (address: string): O.Option<RepositoryName> =>
  remoteName(address).pipe(
    O.filter((name) => /^(?!file\/)[a-z0-9][^/]*\/.+\/.+$/.test(name)),
    O.map((name) => A.join(A.takeRight(Str.split(name, "/"), 2), "/")),
    O.flatMap(RepositoryName.decodeOption)
  )

/**
 * The repository that a session is kept under, from the folders it ran in.
 *
 * **Details**
 *
 * The first folder that has a name decides. The machine's enrollment names it before the list of owners does, and that
 * before the remotes of the repository it stands in.
 *
 * @category getters
 */
export const repositoryAmong = (known: {
  readonly enrolled: ReadonlyArray<EnrolledRepository>
  readonly listed: ReadonlyArray<EnrolledRepository>
}): ((ran: SessionSeen["ran"]) => O.Option<RepositoryName>) => {
  const enrolled = EnrolledRepository.holding(known.enrolled)
  const listed = EnrolledRepository.holding(known.listed)
  return A.findFirst(({ folder, remotes }) =>
    O.firstSomeOf([enrolled(folder), listed(folder), A.findFirst(remotes, remoteRepository)])
  )
}

/**
 * One file of a session, in one of the places that hold it
 *
 * @category models
 */
export interface StandingFile {
  /** The project folder it stands in. */
  readonly root: string
  /** Its path in that folder. */
  readonly file: string
  readonly size: number
  /** When it last changed, in milliseconds. */
  readonly changedAt: number
}

/** The file by its project folder's name, which is the same in every place that holds a copy. */
const nameOf = ({ root, file }: StandingFile): string => `${Str.replace(/^.*\//, "")(root)}/${file}`

/** Whether a capture of a copy that stood elsewhere holds all that this one does. */
const isHeldBy =
  (size: number) =>
  ({ cursor }: LedgerEntry): boolean =>
    Cursor.guards.Whole(cursor) || bytesCaptured(O.some(cursor)) >= size

/**
 * One copy of each file, of those that stand in several places.
 *
 * **Details**
 *
 * Of a transcript it is the largest one, since a copy made earlier holds a part of it. Of every other file it is the one
 * in the first place. Nothing is taken of a file when a capture holds as much of a copy that stood in another place, so a
 * file that was cleared away where it was read first is not captured again from its copy.
 *
 * @category filtering
 */
export const oneCopyOfEach = (input: {
  /** In the order of the places. */
  readonly files: ReadonlyArray<StandingFile>
  readonly places: ReadonlyArray<string>
  readonly captured: (file: { readonly root: string; readonly file: string }) => O.Option<LedgerEntry>
}): ReadonlyArray<StandingFile> => {
  const isHeld = (one: StandingFile): boolean => {
    const folder = Str.replace(/^.*\//, "")(one.root)
    const elsewhere = pipe(
      A.map(input.places, (place) => `${place}/${folder}`),
      A.filter((root) => root !== one.root),
      A.map((root) => input.captured({ root, file: one.file })),
      A.getSomes
    )
    return A.some(elsewhere, isHeldBy(one.size))
  }
  return pipe(
    A.groupBy(input.files, nameOf),
    R.values,
    A.map((copies) =>
      isTranscript(copies[0].file)
        ? A.reduce(A.tailNonEmpty(copies), copies[0], (largest, copy) => (copy.size > largest.size ? copy : largest))
        : copies[0]
    ),
    A.filter((one) => !isHeld(one)),
    A.sort(Order.mapInput(Str.Order, ({ root, file }: StandingFile) => `${root}/${file}`))
  )
}

/**
 * How many files there are, how large they are together and when the last of them changed.
 *
 * @category getters
 */
export const stampOf = (files: ReadonlyArray<StandingFile>) => ({
  files: files.length,
  size: Num.sumAll(A.map(files, ({ size }) => size)),
  changedAt: A.reduce(files, 0, (latest, { changedAt }) => Num.max(latest, changedAt))
})
