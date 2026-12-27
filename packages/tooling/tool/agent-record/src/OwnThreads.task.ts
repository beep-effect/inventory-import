/**
 * Every Claude Code thread of this machine with the store it is kept in, as both the counts and the capture read it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { Owner, OwnerList } from "@beep/agent-record-model/Owner"
import { OwnerSigns } from "@beep/agent-record-model/Placement"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import type { HeldAsNobodys, ReadParts } from "./ClaudeThreads.task.ts"
import { readClaudeParts } from "./ClaudeThreads.task.ts"
import type { FileReadings } from "./FileReadings.task.ts"
import type { Learnt } from "./Learnt.schema.ts"
import type { OlderSessions } from "./OlderSessions.task.ts"
import { olderSessions } from "./OlderSessions.task.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import type { TrustedThreads } from "./SameWords.rules.ts"
import { placeTrusted } from "./SameWords.rules.ts"
import { claudePlaces, unreadPlaces } from "./ThreadPlaces.task.ts"
import type { PlacedThread } from "./Threads.rules.ts"
import { ThreadPart } from "./Threads.rules.ts"

/**
 * The list of owners, read from its file.
 *
 * @category programs
 */
export const readOwners = Effect.fn("agents.readOwners")(function* (
  file: string
): Effect.fn.Return<OwnerList, ViewStopped, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs.readFileString(file).pipe(
    Effect.flatMap(OwnerList.FromJson.decodeEffect),
    Effect.mapError((error) =>
      ViewStopped.make({ reason: `The list of owners at ${file} could not be read: ${error.message}` })
    )
  )
})

/**
 * The threads of this machine, each with where it is kept, and what could not be read of them
 *
 * @category models
 */
export interface MachineThreads extends Omit<ReadParts, "gone" | "used">, TrustedThreads {
  /** The sessions that would be the person's own if an earlier run had not found nobody's folder. */
  readonly heldAsNobodys: ReadonlyArray<HeldAsNobodys>
  /** The person's own sessions that ended before a repository they worked in was there. */
  readonly older: OlderSessions
  /** The folders of projects that were read. */
  readonly projects: ReadonlyArray<string>
  /** The places that were not read, or nothing where only chosen folders were asked for. */
  readonly others: O.Option<Effect.Success<ReturnType<typeof unreadPlaces>>>
}

/** The sessions of a thread that is kept in the person's own store. */
const ownSessions = (threads: ReadonlyArray<PlacedThread>): HashSet.HashSet<string> =>
  HashSet.fromIterable(
    A.flatMap(threads, ({ parts, placement: { owner } }) =>
      Owner.guards.Mine(owner) ? A.map(parts, ({ session }) => session) : []
    )
  )

/**
 * The sessions held only because an earlier run found nobody's folder, each with those folders.
 *
 * **Details**
 *
 * The threads are placed once more as if no run had found that. A session counts where its thread is kept elsewhere now
 * and would then be the person's own.
 */
const heldOnlySo = (input: {
  readonly parts: ReadonlyArray<ThreadPart>
  readonly matches: ReadParts["matches"]
  readonly gone: HashSet.HashSet<string>
  readonly threads: ReadonlyArray<PlacedThread>
  readonly held: ReadonlyArray<HeldAsNobodys>
}): ReadonlyArray<HeldAsNobodys> => {
  const { matches, gone, held } = input
  if (A.isReadonlyArrayEmpty(held)) return []
  const ranOf = HashMap.fromIterable(A.map(held, ({ session, ran }) => [session, ran] as const))
  const asToday = (part: ThreadPart): ThreadPart =>
    HashMap.get(ranOf, part.session).pipe(
      O.match({
        onNone: () => part,
        onSome: (ran) =>
          ThreadPart.make(Struct.assign(part, { signs: OwnerSigns.make(Struct.assign(part.signs, { ran })) }))
      })
    )
  const now = ownSessions(input.threads)
  const then = ownSessions(placeTrusted({ parts: A.map(input.parts, asToday), matches, gone }).threads)
  const isOnlySo = ({ session }: HeldAsNobodys): boolean => HashSet.has(then, session) && !HashSet.has(now, session)
  return A.filter(held, isOnlySo)
}

/**
 * Read every Claude Code session and place each thread by the list of owners.
 *
 * **Details**
 *
 * It reads every place that this machine keeps sessions in and those the list names. A session that also stands in a place
 * that was not read is to sort. Where folders of projects are chosen, those alone are read and no others are looked for.
 *
 * @see {@link readOwners} for the list
 * @category programs
 */
export const machineThreads = Effect.fn("agents.machineThreads")(function* (input: {
  readonly home: string
  readonly list: OwnerList
  readonly models: PrivateModelList
  /** The folders of projects to read in the place of every one on this machine. */
  readonly chosen: ReadonlyArray<string>
  /** What earlier runs read. Without it every transcript is read. */
  readonly readings?: FileReadings
  /** What earlier runs learnt of sessions and folders. Without it, only what stands on this machine now counts. */
  readonly learnt?: Learnt
}): Effect.fn.Return<
  MachineThreads,
  Config.ConfigError | SourceUnreadable | ViewStopped,
  FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
> {
  const { home, list, chosen, ...reading } = input
  const isChosen = A.isReadonlyArrayNonEmpty(chosen)
  const projects = isChosen ? chosen : yield* claudePlaces({ home, listed: list.otherProjects })
  const read = yield* readClaudeParts({ ...reading, projects, list, home })
  const others = isChosen
    ? O.none()
    : yield* unreadPlaces({ home, projects, sessions: read.transcripts }).pipe(Effect.asSome)
  const parts = O.match(others, {
    onNone: () => read.parts,
    onSome: ({ sessions }) => A.map(read.parts, ThreadPart.unreadIn(sessions))
  })
  const { gone, matches, used } = read
  const placed = placeTrusted({ parts, matches, gone })
  const own = ownSessions(placed.threads)
  const older = yield* olderSessions({ used, parts: A.filter(parts, ({ session }) => HashSet.has(own, session)) })
  return {
    ...read,
    ...placed,
    older,
    heldAsNobodys: heldOnlySo({ parts, matches, gone, threads: placed.threads, held: read.heldAsNobodys }),
    parts: A.filter(parts, ({ session }) => !HashSet.has(gone, session)),
    projects,
    others
  }
})
