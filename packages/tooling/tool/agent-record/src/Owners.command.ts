/**
 * `agents owners`: how many threads would go to each owner's store, and why, then which places were read and which hold
 * threads and were not. It prints counts and folders and names no thread. The one thing not to break: it only reads, and
 * nothing it does leaves the machine.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { PlacementRule } from "@beep/agent-record-model/Placement"

import type { PrivateModelsUnreadable } from "./AgentRecordTool.errors.ts"
import type { ViewStopped } from "./AgentRecordTool.errors.ts"
import type { PlaceRead } from "./ClaudeThreads.task.ts"
import { examples } from "./Door.data.ts"
import { Learnt } from "./Learnt.schema.ts"
import { readLearnt } from "./Learnt.task.ts"
import type { OlderSessions } from "./OlderSessions.task.ts"
import type { MachineThreads } from "./OwnThreads.task.ts"
import { machineThreads, readOwners } from "./OwnThreads.task.ts"
import { readPrivateModels } from "./PrivateModels.task.ts"
import type { unreadPlaces } from "./ThreadPlaces.task.ts"
import type { StoreCount } from "./Threads.rules.ts"
import { storeCounts } from "./Threads.rules.ts"

const why = PlacementRule.match({
  TwoClients: () => "to sort: it opened files of two clients",
  ClientFiles: () => "it ran in the client's folder or opened its files",
  StarterUnknown: () => "to sort: the thread that started it was not found",
  HalfMissing: () => "to sort: the thread it is a copy or a later half of was not found",
  SharedServer: () => "to sort: it read mail or files of an unknown owner",
  FolderUnclear: () => "to sort: a tool was given what may be a client's folder",
  ClientNamed: () => "to sort: a listed name or folder was typed in it",
  ClientHidden: () => "to sort: it opened a file in a place listed private that shows a client",
  PartUnread: () => "to sort: a part of it, or a place that may hold one, was not read",
  FolderGone: () => "to sort: it used a folder that is gone and that nobody is listed for",
  ListedPrivate: () => "it ran in a folder listed private",
  OpenedPrivate: () => "most of it ran in your folders, but it opened a file in a place listed private",
  OwnFolder: () => "most of it ran in your folders",
  NoOwner: () => "most of it did not run in your folders, and nobody is listed for the rest"
})

const columns = (cells: {
  readonly store: string
  readonly threads: string
  readonly size: string
  readonly active: string
  readonly fromStarter: string
  readonly why: string
}): string =>
  A.join(
    [
      Str.padEnd(24)(cells.store),
      Str.padStart(8)(cells.threads),
      Str.padStart(12)(cells.size),
      Str.padStart(8)(cells.active),
      Str.padStart(13)(cells.fromStarter),
      `  ${cells.why}`
    ],
    ""
  )

/**
 * The counts as a table a person reads, one line for each store and reason.
 *
 * @category converting
 */
export const countLines = (counts: ReadonlyArray<StoreCount>): ReadonlyArray<string> =>
  A.prepend(
    A.map(counts, (count) =>
      columns({
        store: count.store,
        threads: `${count.threads}`,
        size: ByteSize.format(count.size),
        active: `${count.active}`,
        fromStarter: `${count.fromStarter}`,
        why: why(count.rule)
      })
    ),
    columns({
      store: "Store",
      threads: "Threads",
      size: "Size",
      active: "Active",
      fromStarter: "As starter",
      why: "Why"
    })
  )

const sayAll = (lines: ReadonlyArray<string>) =>
  Effect.forEach(lines, (line) => Console.log(line), { discard: true, concurrency: 1 })

const placeRead = ({ folder, sessions }: PlaceRead): string =>
  Result.match(sessions, {
    onFailure: (reason) => `Not read: ${folder}: ${reason}`,
    onSuccess: (count) => `Read: ${folder}: ${count} sessions`
  })

/**
 * Where the folders stood that are gone and leave a thread to sort, a line for each folder that still stands around them.
 *
 * **Details**
 *
 * A thread is counted once for each such folder. A thread that is to sort only because of its starter names none itself.
 *
 * @category converting
 */
export const goneLines = ({
  threads,
  goneFolders
}: Pick<MachineThreads, "threads" | "goneFolders">): ReadonlyArray<string> => {
  const doubted = A.filter(threads, ({ placement: { rule } }) => rule === PlacementRule.Enum.FolderGone)
  if (A.isReadonlyArrayEmpty(doubted)) return []
  const threadOf = HashMap.fromIterable(
    A.flatMap(doubted, ({ parts }, index) => A.map(parts, ({ session }) => [session, index] as const))
  )
  const uses = A.flatMap(goneFolders, ({ session, around, isRun }) =>
    HashMap.get(threadOf, session).pipe(
      O.map((thread) => ({ thread, around, isRun })),
      O.toArray
    )
  )
  const threadsOf = (some: ReadonlyArray<(typeof uses)[number]>): number =>
    A.dedupe(A.map(some, ({ thread }) => thread)).length
  const places = pipe(
    A.groupBy(uses, ({ around }) => around),
    R.toEntries,
    A.map(([around, some]) => ({
      around,
      count: threadsOf(some),
      ran: threadsOf(A.filter(some, ({ isRun }) => isRun))
    })),
    A.sort(Order.flip(Order.mapInput(Num.Order, ({ count }: { readonly count: number }) => count)))
  )
  const byOthers = doubted.length - threadsOf(uses)
  return [
    `Threads to sort because a folder they used is gone and nobody is listed for it: ${doubted.length}.`,
    ...(byOthers === 0
      ? []
      : [`Of those, only because of the thread that started them or of a session that is gone: ${byOthers}.`]),
    ...A.map(places, ({ around, count, ran }) => `Gone below ${around}: ${count} threads, of which ${ran} ran there.`)
  ]
}

/**
 * How many sessions are private only because their thread opened a file in a place listed private.
 *
 * @category converting
 */
export const openedLines = (threads: MachineThreads["threads"]): ReadonlyArray<string> => {
  const some = A.filter(threads, ({ placement: { rule } }) => rule === PlacementRule.Enum.OpenedPrivate)
  const sessions = HashSet.fromIterable(A.flatMap(some, ({ parts }) => A.map(parts, ({ session }) => session)))
  return A.isReadonlyArrayEmpty(some)
    ? []
    : [
        `Sessions that are private only because one of their thread opened a file in a place listed private: ${HashSet.size(sessions)}. They would be yours otherwise.`
      ]
}

/** The folders of some sessions with how many sessions each has, the most first. */
const countedFolders = (some: ReadonlyArray<{ readonly folders: ReadonlyArray<string> }>) =>
  pipe(
    A.flatMap(some, ({ folders }) => folders),
    A.groupBy((folder) => folder),
    R.toEntries,
    A.map(([folder, all]) => ({ folder, count: all.length })),
    A.sort(Order.flip(Order.mapInput(Num.Order, ({ count }: { readonly count: number }) => count)))
  )

/**
 * The folders that hold a session back only because an earlier run found nobody's folder there, a line for each.
 *
 * **Details**
 *
 * What a run found stays, also where the folder is the person's own by now. A line in the list that names the folder
 * settles it for every session it holds. A session that ran in two such folders needs a line for each, and is counted
 * under both.
 *
 * @category converting
 */
export const nobodysLines = (held: MachineThreads["heldAsNobodys"]): ReadonlyArray<string> => {
  if (A.isReadonlyArrayEmpty(held)) return []
  return [
    `Sessions held only because an earlier run found nobody's folder where they ran, though it would be yours today: ${held.length}. For each folder below, add a line to the list of owners that names the folder itself under its owner. A line for a folder around it is not enough, and a session that ran in several needs a line for each.`,
    ...A.map(countedFolders(held), ({ folder, count }) => `Held as nobody's: ${folder}: ${count} sessions`)
  ]
}

/**
 * The folders that hold a session back because an earlier list gave them to another owner, a line for each.
 *
 * **Details**
 *
 * Only those that the list gives to no other owner any more. A line that was taken out lets nothing go, so where it was a
 * mistake, the person has to say whose the folder is.
 *
 * @category converting
 */
export const anothersLines = (held: MachineThreads["heldAsAnothers"]): ReadonlyArray<string> => {
  if (A.isReadonlyArrayEmpty(held)) return []
  return [
    `Sessions held because an earlier list gave a folder they used to another owner, though no line does today: ${held.length}. If that line was a mistake and the folder is yours, name the folder itself under yourself, and where a session used several, each of them. If it was right, nothing is to do.`,
    ...A.map(countedFolders(held), ({ folder, count }) => `Given to another owner before: ${folder}: ${count} sessions`)
  ]
}

/**
 * The repositories that are younger than sessions of the person's that worked where they stand, a line for each.
 *
 * @category converting
 */
export const olderLines = ({ sessions, untold }: OlderSessions): ReadonlyArray<string> => [
  ...(A.isReadonlyArrayEmpty(sessions)
    ? []
    : [
        `Sessions of yours that are older than the repository that stands now where they worked: ${sessions.length}. Nothing here can tell whether another owner's clone stood there before.`
      ]),
  ...A.map(countedFolders(sessions), ({ folder, count }) => `Younger than ${count} sessions: ${folder}`),
  ...A.map(untold, (folder) => `The disk does not tell the age of: ${folder}`)
]

/**
 * What the search for more places says, a line for each that holds threads and was not read.
 *
 * @category converting
 */
export const unreadLines = (found: Effect.Success<ReturnType<typeof unreadPlaces>>): ReadonlyArray<string> => [
  ...A.map(found.places, ({ place, what }) => `Not read: ${place}: ${what}`),
  found.isIndexRead
    ? "The file index was asked for more places. It is as old as its last update and leaves out caches, temporary folders and other disks."
    : "The file index knew no session or gave no answer, so there may be places that nobody named."
]

/**
 * `agents owners`.
 *
 * @category programs
 */
export const ownersCommand = Command.make(
  "owners",
  {
    owners: Flag.String("owners").pipe(
      Flag.withDescription(
        "The list of owners, an absolute path: each owner with their folders, remotes, servers and names (default ~/.config/agent-record/owners.json)"
      ),
      Flag.optional
    ),
    data: Flag.String("data").pipe(
      Flag.withDescription(
        "The folder the captures are kept in, an absolute path: what they learnt of folders and sessions that are gone counts here too (default ~/.local/share/agent-record)"
      ),
      Flag.optional
    ),
    projects: Flag.String("projects").pipe(
      Flag.withDescription(
        "A Claude Code projects folder, an absolute path, to read in the place of every one on this machine; give it once for each"
      ),
      Flag.atLeast(0)
    )
  },
  Effect.fnUntraced(function* (args): Effect.fn.Return<
    void,
    Config.ConfigError | ViewStopped | PrivateModelsUnreadable | SourceUnreadable,
    FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
  > {
    const path = yield* Path.Path
    const home = yield* Config.String("HOME")
    const file = O.getOrElse(args.owners, () => path.join(home, ".config", "agent-record", "owners.json"))
    const list = yield* readOwners(file)
    const models = yield* readPrivateModels(file)
    const data = O.getOrElse(args.data, () => path.join(home, ".local", "share", "agent-record"))
    const learnt = yield* readLearnt(data).pipe(
      Effect.map(O.match({ onNone: () => Learnt.nothing, onSome: (kept) => kept.learnt }))
    )
    const {
      goneFolders,
      heldAsNobodys,
      heldAsAnothers,
      older,
      parts,
      threads,
      matched,
      doubted,
      places,
      starters,
      withheld,
      sourceGone,
      waiting,
      others,
      ...unread
    } = yield* machineThreads({ home, list, models, chosen: args.projects, learnt })
    const now = yield* DateTime.now
    yield* Console.log(`${parts.length} sessions are ${threads.length} threads. Nothing was written or sent.`)
    yield* sayAll(countLines(storeCounts({ threads, now })))
    yield* sayAll(goneLines({ threads, goneFolders }))
    yield* sayAll(openedLines(threads))
    yield* sayAll(nobodysLines(heldAsNobodys))
    yield* sayAll(anothersLines(heldAsAnothers))
    yield* sayAll(olderLines(older))
    yield* Console.log(`Sessions of the private launcher, which go to no store: ${withheld}.`)
    yield* Console.log(`Sessions held back because one whose words they hold was not found: ${sourceGone}.`)
    yield* Console.log(`Sessions that name no model yet, so they were not looked into: ${waiting}.`)
    yield* Console.log(
      `Could not be read: ${unread.unreadFiles} files, ${unread.unreadLines} lines and ${unread.unreadRepositories} repositories.`
    )
    yield* Console.log(
      `Starters looked for by a thread's first message: ${starters.found} sessions follow theirs. For ${starters.unknown} it was not found, and for ${starters.uncertain} it is uncertain, because the same words may belong to another thread or to a person. Those are to sort unless a client's sign settles them.`
    )
    yield* Console.log(
      `The same words before: of the ${matched} sessions that follow theirs, ${doubted} open with words that a thread kept in another store gave a tool earlier too. Those are to sort as well.`
    )
    yield* Console.log(
      "Active: a line was added in the last twelve hours. As starter: the thread that started it changed where it is kept, or why."
    )
    yield* sayAll(A.map(places, placeRead))
    yield* others.pipe(
      O.match({
        onNone: () => ["Only the folders given were read, and no others were looked for."],
        onSome: unreadLines
      }),
      sayAll
    )
  })
).pipe(
  Command.withDescription(
    "Read every Claude Code session on this machine and print how many threads would go to each owner's store, and why. Counts only: it names no thread, writes nothing and sends nothing"
  ),
  examples([
    { does: "Counts the threads of every place by the list in ~/.config/agent-record/owners.json" },
    {
      words: "--owners /home/me/owners.json --projects /home/me/first --projects /home/me/second",
      does: "Counts the threads of two places alone, by a list of your own"
    }
  ])
)
