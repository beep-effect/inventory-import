/**
 * What a capture gives each session that it takes: the repository it is kept under, and which of its files' copies.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { RepositoryName } from "@beep/agent-record-model/Common"

import { bytesCaptured } from "./CaptureFile.task.ts"
import type { CaptureLedger, LedgerEntry } from "./CaptureLedger.schema.ts"
import type { SessionSeen } from "./ClaudeThreads.task.ts"
import type { FileProof } from "./FileReadings.schema.ts"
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
  /** All of a transcript that was judged, by its hash: it tells one that was added to from one that was replaced. */
  readonly proof?: FileProof
}

/**
 * The copy of a file that a run reads, and what was captured of any copy before
 *
 * @category models
 */
export interface ChosenFile extends StandingFile {
  /** The project folder that its captures are kept under, which is the one it was first captured from. */
  readonly under: string
  readonly last: O.Option<LedgerEntry>
}

/** The file by its project folder's name, which is the same in every place that holds a copy. */
const nameOf = ({ root, file }: { readonly root: string; readonly file: string }): string =>
  `${Str.replace(/^.*\//, "")(root)}/${file}`

const reached = ({ cursor }: LedgerEntry): number => bytesCaptured(O.some(cursor))

/**
 * The last capture of a file, whichever of its copies that was made from.
 *
 * **Details**
 *
 * A folder can also be written in two ways, through a link and without it. Where a ledger has several entries of one
 * file, the one that reached the furthest counts.
 *
 * @category getters
 */
export const lastOfAnyCopy = ({
  entries
}: Pick<CaptureLedger, "entries">): ((file: Pick<StandingFile, "root" | "file">) => O.Option<LedgerEntry>) => {
  const furthest = R.map(A.groupBy(entries, nameOf), (some) =>
    A.reduce(A.tailNonEmpty(some), some[0], (last, one) => (reached(one) >= reached(last) ? one : last))
  )
  return (file) => R.get(furthest, nameOf(file))
}

/**
 * One copy of each file, of those that stand in several places.
 *
 * **Details**
 *
 * Of a transcript it is the largest one, since a copy made earlier holds a part of it. Of every other file it is the one
 * that changed last. Of equal ones it is the first. What was captured counts for every copy, so a file that was cleared
 * away where it was read first goes on from there in its copy.
 *
 * Nothing is taken of a transcript's copy that ends before the last capture did. The same holds for a copy of any other
 * file that is no newer than the version captured last. A ledger from before that time was noted does not say when that
 * version changed; the last change of the whole session, as it was captured, stands for it. A file that stands where it
 * was captured from is always taken, and the capture itself finds out whether it changed.
 *
 * @see {@link lastOfAnyCopy} for what was captured before
 * @category getters
 */
export const oneCopyOfEach = (input: {
  /** In the order of the places. */
  readonly files: ReadonlyArray<StandingFile>
  readonly captured: (file: Pick<StandingFile, "root" | "file">) => O.Option<LedgerEntry>
  /** When the session had last changed as it was captured before, in milliseconds. For a file whose own time is not noted. */
  readonly changedBefore: O.Option<number>
}): ReadonlyArray<ChosenFile> => {
  const isBehind =
    (one: StandingFile) =>
    (last: LedgerEntry): boolean =>
      last.root !== one.root &&
      (isTranscript(one.file)
        ? reached(last) > one.size
        : last.changedAt.pipe(
            O.orElse(() => input.changedBefore),
            O.exists((before) => one.changedAt <= before)
          ))
  return pipe(
    A.groupBy(input.files, nameOf),
    R.values,
    A.map((copies) => {
      const measure = isTranscript(copies[0].file)
        ? (one: StandingFile) => one.size
        : (one: StandingFile) => one.changedAt
      return A.reduce(A.tailNonEmpty(copies), copies[0], (best, copy) => (measure(copy) > measure(best) ? copy : best))
    }),
    A.map((one): ChosenFile => {
      const last = input.captured(one)
      return Struct.assign(one, { last, under: O.match(last, { onNone: () => one.root, onSome: ({ root }) => root }) })
    }),
    A.filter((one) => !O.exists(one.last, isBehind(one))),
    A.sort(Order.mapInput(Str.Order, ({ under, file }: ChosenFile) => `${under}/${file}`))
  )
}

/**
 * How many files there are, how large they are together, when the last of them changed and all those times added up.
 *
 * **Details**
 *
 * The sum tells of a file that was written anew at the same size while another file of the session is newer.
 *
 * @category getters
 */
export const stampOf = (files: ReadonlyArray<StandingFile>) => ({
  files: files.length,
  size: ByteSize.bytes(Num.sumAll(A.map(files, ({ size }) => size))),
  changedAt: A.reduce(files, 0, (latest, { changedAt }) => Num.max(latest, changedAt)),
  changes: Num.sumAll(A.map(files, ({ changedAt }) => changedAt))
})
