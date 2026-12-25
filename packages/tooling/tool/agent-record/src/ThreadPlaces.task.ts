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

/**
 * The folders under one whose names pass, by name, or none where it does not exist. A link counts, unless it leads to a
 * file.
 */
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
  const named = pipe(
    A.filter(entries, ({ name, type }) => type !== "File" && input.isOne(name)),
    A.map(({ name }) => path.join(input.around, name)),
    A.sort(Str.Order)
  )
  return yield* Effect.filter(
    named,
    (folder) =>
      fs.stat(folder).pipe(
        Effect.map(({ type }) => type !== "File"),
        Effect.orElseSucceed(() => true)
      ),
    { concurrency: 1 }
  )
})

/**
 * Find the folders of Claude Code projects: those of each configuration folder and of each account that T3 Code runs
 * under, and the listed ones.
 *
 * **Details**
 *
 * One that a link leads to is given once, by its real path. A configuration folder without projects is left out. A
 * listed folder never is, nor a link whose target is gone, so each is still named as not read.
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
        // A link whose target is gone looks the same as no folder at all, and only its name in the folder around tells.
        Effect.catchReason("PlatformError", "NotFound", () =>
          Effect.map(fs.readDirectory(path.dirname(folder)), (names) =>
            A.contains(names, path.basename(folder)) ? [folder] : []
          )
        ),
        // One that is shut or gone is kept, so that reading it says so.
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

/** A session's own transcript, by the shape of its name. */
const sessionFile = /\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl$/
const sessionsIn = (files: ReadonlyArray<string>) =>
  A.filterMap(
    files,
    Filter.fromPredicateOption((file) => O.fromNullishOr(sessionFile.exec(file)?.[1]))
  )

/** A Codex thread's file, with the folders of its day. */
const codexFile = /(?:\/\d{4}\/\d{2}\/\d{2})?\/rollout-[^/]+\.jsonl$/

/** An archive's name, with what a program that packs or splits one adds to it. */
const archiveFile = /\.(?:tar|tgz|tbz2?|txz|tzst|zip|7z|rar)(?:\.|$)/i

/**
 * The folders that hold threads of Claude Code or Codex and that nobody named, by the files on the machine, and the
 * sessions of Claude Code in them.
 *
 * **Details**
 *
 * A folder of projects is two above a transcript, whatever its name. How many of its sessions no place that was read
 * holds tells a copy from threads that are missing here.
 *
 * **Gotchas**
 *
 * A folder that holds sub-agents' files alone is not found.
 *
 * @category converting
 */
export const unnamedPlaces = (input: {
  readonly files: ReadonlyArray<string>
  /** The places that are read or already named as not read. */
  readonly named: ReadonlyArray<string>
  /** The sessions whose own transcript was read. */
  readonly sessions: HashSet.HashSet<string>
}): { readonly places: ReadonlyArray<UnreadPlace>; readonly sessions: HashSet.HashSet<string> } => {
  const isNamed = (file: string) => A.some(input.named, (place) => Str.startsWith(`${place}/`)(file))
  const unnamed = A.filter(input.files, (file) => !isNamed(file))
  const transcripts = A.filter(unnamed, (file) => sessionFile.test(file))
  const folders = A.groupBy(transcripts, Str.replace(/\/[^/]+\/[^/]+$/, ""))
  const codex = A.groupBy(
    A.filter(unnamed, (file) => codexFile.test(file)),
    Str.replace(codexFile, "")
  )
  const places = pipe(
    A.map(R.toEntries(folders), ([place, held]): UnreadPlace => {
      const sessions = HashSet.fromIterable(sessionsIn(held))
      const missing = sessions.pipe(HashSet.difference(input.sessions), HashSet.size)
      return { place, what: `${HashSet.size(sessions)} sessions, ${missing} of them in no place that was read` }
    }),
    A.appendAll(A.map(R.keys(codex), (place): UnreadPlace => ({ place, what: "threads of Codex" }))),
    A.sort(Order.mapInput(Str.Order, ({ place }: UnreadPlace) => place))
  )
  return { places, sessions: HashSet.fromIterable(sessionsIn(transcripts)) }
}

/**
 * The files whose name the machine's file index holds, or nothing where it has none or gives no answer: it says both in
 * one way. It is asked for a plain pattern, because it takes a minute of work for a regular expression.
 */
const indexed = ({ home, name }: { readonly home: string; readonly name: string }) =>
  runOutcomeReader({ program: "plocate", cwd: home, args: ["--existing", "--basename", name] }).pipe(
    Effect.map((printed) => A.filter(Str.split(printed, "\n"), Str.isNonEmpty)),
    Effect.option
  )

/**
 * Name the places that hold threads and were not read: the other harnesses' own, any other folder in which the machine's
 * file index knows a session's transcript, and each archive named like one of Claude Code's projects.
 *
 * **Gotchas**
 *
 * The index is as old as its last update and leaves some folders out: caches, temporary ones and other disks among them.
 *
 * @see {@link claudePlaces} for the places to read
 * @category programs
 */
export const unreadPlaces = Effect.fn("ThreadPlaces.unreadPlaces")(function* (input: {
  readonly home: string
  /** The folders of projects that were read, or that are named as not read already. */
  readonly projects: ReadonlyArray<string>
  /** The sessions whose own transcript was read. */
  readonly sessions: HashSet.HashSet<string>
}): Effect.fn.Return<
  {
    readonly places: ReadonlyArray<UnreadPlace>
    /** The sessions that have a transcript in a place that nobody named. */
    readonly sessions: HashSet.HashSet<string>
    readonly isIndexRead: boolean
  },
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
  const files = yield* indexed({ home: input.home, name: "*-????-????-????-????????????.jsonl" })
  const archives = yield* indexed({ home: input.home, name: "*claude*projects*" })
  const unnamed = unnamedPlaces({
    files: O.getOrElse(files, A.empty<string>),
    named: [
      ...input.projects,
      ...A.map(others, ({ place }) => place),
      // T3 Code's samples of what was used have names like a session's, and they are no transcripts.
      path.join(input.home, ".t3", "userdata", "usage")
    ],
    sessions: input.sessions
  })
  const packed = archives.pipe(
    O.getOrElse(A.empty<string>),
    A.filter((file) => archiveFile.test(path.basename(file))),
    A.map((place): UnreadPlace => ({ place, what: "an archive that may hold sessions" }))
  )
  return { places: [...others, ...unnamed.places, ...packed], sessions: unnamed.sessions, isIndexRead: O.isSome(files) }
})
