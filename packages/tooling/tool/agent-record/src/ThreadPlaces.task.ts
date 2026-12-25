/**
 * Where this machine keeps threads: the folders of Claude Code projects to read, and the places that hold threads and
 * are not read.
 *
 * **Details**
 *
 * It only looks at names and reads no thread. The one thing not to break: a place that was found and not read is named,
 * never left out without a word.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"

import { runOutcomeReader } from "./Outcomes.task.ts"

/** The folders under one whose names pass, by name, or none where it does not exist. A link may lead to one, so it counts. */
const foldersIn = Effect.fnUntraced(function* (input: {
  readonly around: string
  readonly isOne: (name: string) => boolean
}): Effect.fn.Return<ReadonlyArray<string>, SourceUnreadable, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const entries = yield* fs.readDirectoryEntries(input.around).pipe(
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed([])),
    Effect.mapError(SourceUnreadable.fromError(input.around))
  )
  return pipe(
    A.filter(entries, ({ name, type }) => type !== "File" && input.isOne(name)),
    A.map(({ name }) => path.join(input.around, name)),
    A.sort(Str.Order)
  )
})

/**
 * Find the folders of Claude Code projects: those of each configuration folder and of each account that T3 Code runs
 * under, and the listed ones.
 *
 * **Details**
 *
 * One that a link leads to is given once, by its real path. A configuration folder without projects is left out. A
 * listed folder never is, so one that is gone is still named as not read.
 *
 * @see {@link unreadPlaces} for the places it does not know
 * @category programs
 */
export const claudePlaces = Effect.fn("ThreadPlaces.claudePlaces")(function* (input: {
  readonly home: string
  readonly listed: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<string>, Config.ConfigError | SourceUnreadable, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const chosen = yield* Config.String("CLAUDE_CONFIG_DIR").pipe(Config.option)
  const own = yield* foldersIn({
    around: input.home,
    isOne: (name) => name === ".claude" || Str.startsWith(".claude-")(name)
  })
  const accounts = yield* foldersIn({
    around: path.join(input.home, ".t3", "userdata", "claude-usage"),
    isOne: () => true
  })
  const found = yield* Effect.forEach(
    A.map([...own, ...accounts, ...O.toArray(chosen)], (folder) => path.join(folder, "projects")),
    (folder) =>
      fs.realPath(folder).pipe(
        Effect.map(A.of),
        Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed([])),
        // One that is shut is kept, so that reading it says so.
        Effect.orElseSucceed(() => [folder])
      ),
    { concurrency: 1 }
  )
  const listed = yield* Effect.forEach(
    input.listed,
    (folder) => fs.realPath(folder).pipe(Effect.orElseSucceed(() => folder)),
    { concurrency: 1 }
  )
  return A.dedupe([...A.flatten(found), ...listed])
})

/** The harnesses whose threads are not read here, and where each keeps them under the person's home. */
const otherHarnesses: ReadonlyArray<{ readonly name: string; readonly folders: ReadonlyArray<string> }> = [
  { name: "Codex", folders: [".codex/sessions", ".codex/archived_sessions"] },
  { name: "T3 Code", folders: [".t3/userdata/statev2.sqlite"] },
  {
    name: "Grok",
    folders: [".grok/sessions", ".grok-console/sessions", ".grok-openai/sessions", ".grok-venice/sessions"]
  },
  { name: "Cursor", folders: [".cursor/projects"] },
  { name: "Antigravity", folders: [".gemini/antigravity-cli"] },
  { name: "Kimi", folders: [".kimi-code/sessions", ".kimi/sessions"] },
  { name: "Muse", folders: [".local/share/muse/sessions"] },
  { name: "Junie", folders: [".junie/sessions"] },
  { name: "OpenCode", folders: [".local/share/opencode/opencode.db"] },
  { name: "VidBee", folders: [".config/vidbee/agent/sessions"] },
  { name: "Pi", folders: [".pi/agent/sessions"] },
  { name: "Oracle", folders: [".oracle/sessions"] }
]

/**
 * A place that holds threads and was not read, and what is known of it in words
 *
 * @category models
 */
export interface UnreadPlace {
  readonly place: string
  readonly what: string
}

/** A session's own transcript, by a name that only a session has. */
const sessionFile = /\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl$/
const sessionsIn = (files: ReadonlyArray<string>) =>
  A.filterMap(
    files,
    Filter.fromPredicateOption((file) => O.fromNullishOr(sessionFile.exec(file)?.[1]))
  )

/**
 * The folders of projects that hold a session's transcript and that nobody named, by the files on the machine.
 *
 * **Details**
 *
 * A folder of projects is two above a transcript, whatever its name. How many of its sessions no place that was read
 * holds tells a copy from threads that are missing here.
 *
 * @category converting
 */
export const unnamedPlaces = (input: {
  readonly files: ReadonlyArray<string>
  /** The places that are read or already named as not read. */
  readonly named: ReadonlyArray<string>
  /** The sessions that were read. */
  readonly sessions: HashSet.HashSet<string>
}): ReadonlyArray<UnreadPlace> => {
  const isNamed = (file: string) => A.some(input.named, (place) => Str.startsWith(`${place}/`)(file))
  const transcripts = A.filter(input.files, (file) => sessionFile.test(file) && !isNamed(file))
  const places = A.groupBy(transcripts, Str.replace(/\/[^/]+\/[^/]+$/, ""))
  return pipe(
    A.map(R.toEntries(places), ([place, held]): UnreadPlace => {
      const sessions = HashSet.fromIterable(sessionsIn(held))
      const missing = sessions.pipe(HashSet.difference(input.sessions), HashSet.size)
      return { place, what: `${HashSet.size(sessions)} sessions, ${missing} of them in no place that was read` }
    }),
    A.sort(Order.mapInput(Str.Order, ({ place }: UnreadPlace) => place))
  )
}

/**
 * The files that the machine's file index holds with a session's name, or none where it gives no answer.
 *
 * It is asked for a plain pattern, because it takes a minute of work for a regular expression.
 */
const indexedSessions = (home: string) =>
  runOutcomeReader({
    program: "plocate",
    cwd: home,
    args: ["--existing", "*-????-????-????-????????????.jsonl"]
  }).pipe(Effect.map(Str.split("\n")), Effect.option)

/**
 * Name every place that holds threads and was not read: the other harnesses' own, and any other folder in which the
 * machine's file index knows a session's transcript.
 *
 * **Gotchas**
 *
 * The index is as old as its last update and leaves some folders out, caches and temporary ones among them.
 *
 * @see {@link claudePlaces} for the places to read
 * @category programs
 */
export const unreadPlaces = Effect.fn("ThreadPlaces.unreadPlaces")(function* (input: {
  readonly home: string
  /** The folders of projects that were read, or that are named as not read already. */
  readonly projects: ReadonlyArray<string>
  readonly sessions: HashSet.HashSet<string>
}): Effect.fn.Return<
  { readonly places: ReadonlyArray<UnreadPlace>; readonly isIndexRead: boolean },
  never,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const known = A.flatMap(otherHarnesses, ({ name, folders }) =>
    A.map(folders, (folder): UnreadPlace => ({ place: path.join(input.home, folder), what: `threads of ${name}` }))
  )
  const others = yield* Effect.filter(
    known,
    // One that cannot be looked at may be there.
    ({ place }) => fs.exists(place).pipe(Effect.orElseSucceed(() => true)),
    { concurrency: 1 }
  )
  const files = yield* indexedSessions(input.home)
  const unnamed = unnamedPlaces({
    files: O.getOrElse(files, A.empty<string>),
    named: [...input.projects, ...A.map(others, ({ place }) => place)],
    sessions: input.sessions
  })
  return { places: [...others, ...unnamed], isIndexRead: O.isSome(files) }
})
