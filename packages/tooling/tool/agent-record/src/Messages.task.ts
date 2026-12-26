/**
 * Keep the messages of a store's sessions in one private table on this machine, gathered by a rebuild from the evidence
 * it reads.
 *
 * **Details**
 *
 * The table lies in the private cache that the weekly loop cannot see. No Worker is ever sent it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { Message } from "@beep/agent-record-model/Message"
import { MessageCoverage } from "@beep/agent-record-model/MessageSearch"
import { UnknownValue } from "@beep/schema/Wire"

import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import type { CopyCounts } from "./CopiedLines.rules.ts"
import { isLeftOver, storeCache } from "./KeptEvidence.task.ts"
import type { FileMessages, SaidLine, SessionPlace } from "./MessageRows.rules.ts"
import { placeSession, threadsOf } from "./MessageRows.rules.ts"
import { inGlob, openParquet, writePartition } from "./Parquet.task.ts"

type Failure = PlatformError.PlatformError | S.SchemaError | RebuildStopped

/** The start of the name of a build's own folder. */
const working = ".stage-"

/** The table's file in a store's folder of messages. */
const tableName = "messages.parquet"

/** How much one part holds before it is written, in characters, so that a long record never has to fit in memory. */
const partSize = 8_000_000

/** About what a row holds besides its words, in characters. */
const rowSize = 600

/** Whether the engine ran out of memory. It says the same of a full disk, and then names the setting for its files. */
const lacksMemory = (engine: string): boolean =>
  Str.includes("Out of Memory Error")(engine) && !Str.includes("max_temp_directory_size")(engine)

/**
 * Why the messages could not be written, given what the engine said and whether the build still has its own folder.
 *
 * **Gotchas**
 *
 * The engine's words are never repeated, since they can quote a message.
 *
 * @category formatting
 */
export const whyUnwritten = ({ engine, isThere }: { readonly engine: string; readonly isThere: boolean }): string => {
  if (!isThere)
    return (
      "The messages that this build had gathered were removed meanwhile, by an erase or by another build that was " +
      "published first. Nothing was published. Run this again."
    )
  const failed = "Could not write the messages of the sessions on this machine. Nothing was published. "
  return lacksMemory(engine)
    ? `${failed}Putting them together takes more memory than this step may use. More free space does not help.`
    : `${failed}Check the free space in ~/.cache/agent-record and run this again.`
}

/**
 * The folder with the messages of one Worker's sessions.
 *
 * @see {@link stageMessages} for the build that fills it
 * @category getters
 */
export const messagesFolder = (url: string) => storeCache({ name: "messages", url })

/**
 * The file with the messages in a store's folder.
 *
 * @category getters
 */
export const messagesTable = (folder: string): Effect.Effect<string, never, Path.Path> =>
  Effect.map(Path.Path, (path) => path.join(folder, tableName))

/**
 * Remove a store's messages, with what any build at work has gathered of them.
 *
 * **Details**
 *
 * A build that read the evidence before an erase loses its own folder here, so it cannot put erased words back.
 *
 * @category programs
 */
export const forgetMessages = Effect.fn("agents.forgetMessages")(function* (
  folder: string
): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  yield* fs.remove(folder, { recursive: true, force: true })
})

/**
 * A new table of messages in the making, beside the one in use
 *
 * @category models
 */
export interface MessageStage {
  /** Add the messages of one transcript. A line that another one gave already is left out. */
  readonly take: (read: FileMessages) => Effect.Effect<void, Failure>
  /** Put the parts together, each message with its thread. Nothing can be added afterwards. */
  readonly fold: (copies: CopyCounts) => Effect.Effect<void, Failure>
  /** Put the new table in the place of the one in use, and remove what builds that began earlier left. */
  readonly commit: Effect.Effect<void, PlatformError.PlatformError>
}

interface Gathered {
  readonly places: HashMap.HashMap<string, SessionPlace>
  readonly unreadLines: number
  readonly waiting: Chunk.Chunk<Message>
  readonly size: number
  readonly parts: number
}

const nothing: Gathered = { places: HashMap.empty(), unreadLines: 0, waiting: Chunk.empty(), size: 0, parts: 0 }

/** Add one line's messages to those that wait to be written. */
const added = ({ state, line }: { readonly state: Gathered; readonly line: SaidLine }): Gathered => ({
  ...state,
  waiting: Chunk.appendAll(state.waiting, Chunk.fromIterable(line.messages)),
  size: A.reduce(line.messages, state.size, (size, { text }) => size + text.length + rowSize)
})

/** Remove the folders of some builds. One that is gone already is passed over. */
const removeBuilds = ({
  fs,
  builds
}: {
  readonly fs: FileSystem.FileSystem
  readonly builds: ReadonlyArray<string>
}): Effect.Effect<void, PlatformError.PlatformError> =>
  Effect.forEach(builds, (build) => fs.remove(build, { recursive: true, force: true }), {
    concurrency: 1,
    discard: true
  })

/** Remove the folders that killed builds left a day ago, and name the folder of every build that began before now. */
const forgetLeftOvers = Effect.fnUntraced(function* (
  folder: string
): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const names = yield* fs.readDirectory(folder)
  const builds = A.map(A.filter(names, Str.startsWith(working)), (name) => path.join(folder, name))
  const old = yield* Effect.filter(builds, isLeftOver, { concurrency: 1 })
  yield* removeBuilds({ fs, builds: old })
  return builds
})

/**
 * Begin a new table of messages in a store's folder. It is gone when the scope closes, unless it was committed.
 *
 * **When to use**
 *
 * Begin it before the evidence is read. An erase that starts later removes the folder, and this build with it.
 *
 * **Gotchas**
 *
 * Commit it only once the build it belongs to is published. A commit after an erase removed the folder changes nothing
 * and says so in a warning.
 *
 * @see {@link forgetMessages} for what an erase does
 * @category programs
 */
export const stageMessages = Effect.fn("agents.stageMessages")(function* (
  folder: string
): Effect.fn.Return<MessageStage, Failure, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  yield* fs.makeDirectory(folder, { recursive: true, mode: 0o700 })
  const earlier = yield* forgetLeftOvers(folder)
  const staging = yield* fs.makeTempDirectoryScoped({ directory: folder, prefix: working })
  const connection = yield* openParquet({
    memory_limit: "1GB",
    preserve_insertion_order: "false",
    temp_directory: path.join(staging, "spill")
  })
  const builtAt = yield* DateTime.now
  const next = path.join(staging, tableName)
  const seen = MutableHashSet.empty<string>()
  const gathered = yield* Ref.make(nothing)

  /** Stop with the reason why the engine could not write. */
  const stopUnwritten = Effect.fnUntraced(function* (
    error: RebuildStopped | S.SchemaError
  ): Effect.fn.Return<never, PlatformError.PlatformError | RebuildStopped> {
    const isThere = yield* fs.exists(staging)
    return yield* RebuildStopped.make({ reason: whyUnwritten({ engine: error.message, isThere }) })
  })

  const write = Effect.fnUntraced(function* (state: Gathered): Effect.fn.Return<Gathered, Failure> {
    const json = yield* Message.Collection.FromJson.encodeEffect(A.fromIterable(state.waiting))
    const file = path.join(staging, `part-${state.parts}.parquet`)
    yield* writePartition({ connection, table: "message", file, json }).pipe(Effect.catch(stopUnwritten))
    return { ...state, waiting: Chunk.empty(), size: 0, parts: state.parts + 1 }
  })

  const take = Effect.fnUntraced(function* (read: FileMessages): Effect.fn.Return<void, Failure> {
    const before = yield* Ref.get(gathered)
    const fresh = A.filter(read.lines, ({ name }) => {
      if (MutableHashSet.has(seen, name)) return false
      MutableHashSet.add(seen, name)
      return true
    })
    const after = yield* Effect.reduce(
      fresh,
      () => before,
      (state, line) => {
        const more = added({ state, line })
        return more.size < partSize ? Effect.succeed(more) : write(more)
      }
    )
    yield* Ref.set(gathered, {
      ...after,
      places: placeSession({ places: after.places, read }),
      unreadLines: after.unreadLines + read.unreadLines
    })
  })

  const fold = Effect.fnUntraced(function* (copies: CopyCounts): Effect.fn.Return<void, Failure> {
    // The last part is written even when it is empty, so that a store without a message has a table that says so.
    const { places, unreadLines } = yield* Ref.get(gathered).pipe(Effect.flatMap(write))
    const threads = yield* UnknownValue.FromJson.encodeEffect(threadsOf(places))
    const coverage = yield* MessageCoverage.FromJson.encodeEffect(
      MessageCoverage.make({
        builtAt,
        unreadLines,
        unresolvedCopies: copies.unresolved,
        copiesOfErased: copies.ofErased
      })
    )
    // A message can be of any length, so what a group holds in memory is bounded in bytes and not in rows.
    yield* Effect.tryPromise({
      try: () =>
        connection.run(
          "COPY (SELECT t.thread, m AS message FROM read_parquet(?) m JOIN " +
            `(SELECT unnest(from_json(?::JSON, '[{"session":"VARCHAR","thread":"VARCHAR"}]'), recursive := true)) t ` +
            "ON t.session = m.session.sessionId) TO (?) " +
            "(FORMAT PARQUET, ROW_GROUP_SIZE_BYTES '8MB', KV_METADATA {coverage: ?})",
          [`${inGlob(staging)}/part-*.parquet`, threads, next, coverage]
        ),
      catch: RebuildStopped.fromError(next)
    }).pipe(Effect.catch(stopUnwritten))
    yield* fs.chmod(next, 0o600)
  })

  const commit = fs.rename(next, path.join(folder, tableName)).pipe(
    Effect.catchReason("PlatformError", "NotFound", () =>
      Effect.logWarning(
        "The messages of this build were not kept, because an erase removed them meanwhile. The next rebuild gathers them again."
      )
    ),
    // A build that began earlier was killed or can no longer publish, and may hold what was erased since.
    Effect.andThen(removeBuilds({ fs, builds: earlier }))
  )
  return { take, fold, commit }
})
