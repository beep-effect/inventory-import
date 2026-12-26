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
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { OwnerList } from "@beep/agent-record-model/Owner"
import { PlacementRule } from "@beep/agent-record-model/Placement"

import type { PrivateModelsUnreadable } from "./AgentRecordTool.errors.ts"
import { ViewStopped } from "./AgentRecordTool.errors.ts"
import type { PlaceRead } from "./ClaudeThreads.task.ts"
import { readClaudeParts } from "./ClaudeThreads.task.ts"
import { examples } from "./Door.data.ts"
import { readPrivateModels } from "./PrivateModels.task.ts"
import type { LeavingCounts } from "./SameWords.rules.ts"
import { sameWordsCounts } from "./SameWords.rules.ts"
import { claudePlaces, unreadPlaces } from "./ThreadPlaces.task.ts"
import type { StoreCount } from "./Threads.rules.ts"
import { ThreadPart, placeThreads, storeCounts } from "./Threads.rules.ts"

const why = PlacementRule.match({
  TwoClients: () => "to sort: it opened files of two clients",
  ClientFiles: () => "it ran in the client's folder or opened its files",
  StarterUnknown: () => "to sort: the thread that started it was not found",
  HalfMissing: () => "to sort: the thread it is a copy or a later half of was not found",
  SharedServer: () => "to sort: it read mail or files of an unknown owner",
  FolderUnclear: () => "to sort: a tool was given what may be a client's folder",
  ClientNamed: () => "to sort: a listed name or folder was typed in it",
  PartUnread: () => "to sort: a part of it, or a place that may hold one, was not read",
  ListedPrivate: () => "it ran in a folder listed private",
  OwnFolder: () => "it ran mostly in your folders",
  NoOwner: () => "it ran mostly in folders nobody is listed for"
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

const leavingWords = ({ mine, clients, ...others }: LeavingCounts): string =>
  `${mine} of your threads, ${clients} of clients' and ${others.private} private ones`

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
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const home = yield* Config.String("HOME")
    const file = O.getOrElse(args.owners, () => path.join(home, ".config", "agent-record", "owners.json"))
    const list = yield* fs.readFileString(file).pipe(
      Effect.flatMap(OwnerList.FromJson.decodeEffect),
      Effect.mapError((error) =>
        ViewStopped.make({ reason: `The list of owners at ${file} could not be read: ${error.message}` })
      )
    )
    const models = yield* readPrivateModels(file)
    const isChosen = A.isReadonlyArrayNonEmpty(args.projects)
    const projects = isChosen ? args.projects : yield* claudePlaces({ home, listed: list.otherProjects })
    const { parts, places, transcripts, starters, matches, withheld, sourceGone, waiting, ...unread } =
      yield* readClaudeParts({
        projects,
        list,
        models,
        home
      })
    const others = isChosen
      ? O.none()
      : yield* unreadPlaces({ home, projects, sessions: transcripts }).pipe(Effect.asSome)
    const judged = O.match(others, {
      onNone: () => parts,
      onSome: ({ sessions }) => A.map(parts, ThreadPart.unreadIn(sessions))
    })
    const threads = placeThreads(judged)
    const words = sameWordsCounts({ parts: judged, matches })
    const now = yield* DateTime.now
    yield* Console.log(`${parts.length} sessions are ${threads.length} threads. Nothing was written or sent.`)
    yield* sayAll(countLines(storeCounts({ threads, now })))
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
      `The same words before: of the ${words.matched} sessions that follow theirs, ${words.repeated} open with words that another thread gave a tool earlier too, and for ${words.elsewhere} that thread is kept in another store. To sort if those ${words.elsewhere} were doubted: ${leavingWords(words.ifElsewhereDoubted)}. To sort if all ${words.matched} were doubted: ${leavingWords(words.ifAllDoubted)}.`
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
