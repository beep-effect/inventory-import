/**
 * `agents owners`: how many threads would go to each owner's store, and why. It prints counts and names no thread. The
 * one thing not to break: it only reads, and nothing it does leaves the machine.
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
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { OwnerList } from "@beep/agent-record-model/Owner"
import { PlacementRule } from "@beep/agent-record-model/Placement"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import { readClaudeParts } from "./ClaudeThreads.task.ts"
import { examples } from "./Door.data.ts"
import type { StoreCount } from "./Threads.rules.ts"
import { placeThreads, storeCounts } from "./Threads.rules.ts"

const why = PlacementRule.match({
  TwoClients: () => "to sort: it opened files of two clients",
  ClientFiles: () => "it ran in the client's folder or opened its files",
  StarterUnknown: () => "to sort: the thread that started it was not found",
  HalfMissing: () => "to sort: the thread it is a copy or a later half of was not found",
  SharedServer: () => "to sort: it read mail or files of an unknown owner",
  FolderUnclear: () => "to sort: a tool was given what may be a client's folder",
  ClientNamed: () => "to sort: a listed name or folder was typed in it",
  PartUnread: () => "to sort: a part of it could not be read",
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
        "A Claude Code projects folder, an absolute path; give it once for each (default ~/.claude/projects)"
      ),
      Flag.atLeast(0)
    )
  },
  Effect.fnUntraced(function* (args): Effect.fn.Return<
    void,
    Config.ConfigError | ViewStopped | SourceUnreadable,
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
    const projects = A.isReadonlyArrayNonEmpty(args.projects) ? args.projects : [path.join(home, ".claude", "projects")]
    const { parts, unreadFiles, unreadLines, unreadRepositories } = yield* readClaudeParts({ projects, list, home })
    const threads = placeThreads(parts)
    const now = yield* DateTime.now
    yield* Console.log(`${parts.length} sessions are ${threads.length} threads. Nothing was written or sent.`)
    yield* Effect.forEach(countLines(storeCounts({ threads, now })), (line) => Console.log(line), {
      discard: true,
      concurrency: 1
    })
    yield* Console.log(
      `Could not be read: ${unreadFiles} files, ${unreadLines} lines and ${unreadRepositories} repositories.`
    )
    yield* Console.log(
      "Active: a line was added in the last twelve hours. As starter: it follows the thread that started it."
    )
  })
).pipe(
  Command.withDescription(
    "Read every Claude Code session on this machine and print how many threads would go to each owner's store, and why. Counts only: it names no thread, writes nothing and sends nothing"
  ),
  examples([
    { does: "Counts the threads under ~/.claude/projects by the list in ~/.config/agent-record/owners.json" },
    {
      words: "--owners /home/me/owners.json --projects /home/me/first --projects /home/me/second",
      does: "Counts the threads of two places together, by a list of your own"
    }
  ])
)
