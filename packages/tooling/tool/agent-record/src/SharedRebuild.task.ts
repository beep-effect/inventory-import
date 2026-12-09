/**
 * Rebuild shared evidence in a private temporary directory and publish only after every partition has arrived.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as HttpClient from "effect/http/HttpClient"

import type { Briefing } from "@beep/agent-record-model/Briefing"
import type { RepositoryName } from "@beep/agent-record-model/Common"
import { GitHubLogin, MachineName } from "@beep/agent-record-model/Common"
import { EvidenceFile, RunName } from "@beep/agent-record-model/Ingest"
import { GenerationTable } from "@beep/agent-record-model/RebuildApi"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import { rebuild } from "./Rebuild.task.ts"
import { remote } from "./Transfer.task.ts"

type Services =
  | SecureRandom.SecureRandom
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope
  | Digest.Digest
  | HttpClient.HttpClient
type Failure = Config.ConfigError | PlatformError.PlatformError | S.SchemaError | RebuildStopped
// literal-case: the bucket key starts with the existing evidence prefix.
const location = S.Tuple([S.Literal("evidence"), GitHubLogin, MachineName, RunName, EvidenceFile]).pipe(
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)
const stopped = (reason: string) => () => RebuildStopped.make({ reason })

const uploadWitnessTables = Effect.fn("agents.uploadWitnessTables")(function* (input: {
  readonly client: Effect.Success<ReturnType<typeof remote>>["rebuild"]
  readonly data: string
  readonly generation: string
}): Effect.fn.Return<void, PlatformError.PlatformError | RebuildStopped, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { client, data, generation } = input
  for (const table of GenerationTable.literals) {
    const root = path.join(data, "tables", table)
    if (!(yield* fs.exists(root))) continue
    for (const day of yield* fs.readDirectory(root)) {
      for (const part of yield* fs.readDirectory(path.join(root, day))) {
        const payload = yield* fs.readFile(path.join(root, day, part))
        yield* client
          .partition({ query: { generation, table, partition: `${day}/${part}` }, payload })
          .pipe(
            Effect.mapError(stopped("Could not write a Witness partition. The previous generation is still current."))
          )
      }
    }
  }
})

/**
 * Use the stamped object key for each sender and publish a compare-and-swap generation pointer.
 *
 * @category programs
 */
export const publishSharedRebuild = Effect.fn("agents.sharedRebuild")(function* <E = never, R = never>(input: {
  readonly url: string
  readonly erase?: true
  readonly build?: (input: {
    readonly data: string
    readonly unread: (repository: RepositoryName) => number
    readonly publish: (briefing: Briefing) => Effect.Effect<void, RebuildStopped>
  }) => Effect.Effect<void, E, R>
}): Effect.fn.Return<{ readonly summary: string; readonly generation: string }, Failure | E, Services | R> {
  const { url, build } = input
  const credential = yield* Config.Redacted("AGENT_RECORD_REBUILD")
  const client = (yield* remote({ url, credential })).rebuild
  const previous = yield* client
    .current()
    .pipe(
      Effect.mapError(
        stopped("Could not read the current Witness generation. Check the Worker and rebuild credential.")
      )
    )
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const data = yield* fs.makeTempDirectoryScoped()
  const senders = yield* Stream.paginate(O.none<string>(), (cursor) =>
    client.list({ query: O.isNone(cursor) ? {} : { cursor: cursor.value } }).pipe(
      Effect.mapBoth({
        onFailure: stopped("Could not list shared evidence."),
        onSuccess: (page) => [page.keys, O.map(O.fromUndefinedOr(page.cursor), O.some)]
      })
    )
  ).pipe(
    Stream.runFoldEffect(
      HashMap.empty<string, { readonly person: GitHubLogin; readonly machine: MachineName }>,
      Effect.fnUntraced(function* (senders, key): Effect.fn.Return<
        HashMap.HashMap<string, { readonly person: GitHubLogin; readonly machine: MachineName }>,
        S.SchemaError | RebuildStopped | PlatformError.PlatformError
      > {
        const [prefix, personPart, machinePart, runPart, ...rest] = Str.split(key, "/")
        const [, person, machine, run, file] = yield* location.decodeUnknownEffect([
          prefix,
          personPart,
          machinePart,
          runPart,
          A.join(rest, "/")
        ])
        const bytes = yield* client
          .read({ query: { person, machine, run, file } })
          .pipe(Effect.mapError(stopped("A listed evidence object could not be retrieved. Retry the rebuild.")))
        const folder = `${person}.${machine}.${run}`
        const target = path.join(data, "sent", folder, file)
        yield* fs.makeDirectory(path.dirname(target), { recursive: true })
        yield* fs.writeFile(target, bytes)
        return HashMap.set(senders, folder, { person, machine })
      })
    )
  )
  const generation = yield* SecureRandom.SecureRandom.use((random) => random.uuidV4())
  let unreadByRepository = HashMap.empty<RepositoryName, HashSet.HashSet<string>>()
  const summary = yield* rebuild({
    data,
    senders,
    observeUnread: ({ repository, source }) => {
      unreadByRepository = HashMap.modifyAt(unreadByRepository, repository, (sources) =>
        sources.pipe(O.getOrElse(HashSet.empty<string>), HashSet.add(source), O.some)
      )
    },
    publishRepositoryPartition: ({ file, repository, table, partition }) =>
      fs.readFile(file).pipe(
        Effect.flatMap((payload) => client.partition({ query: { generation, repository, table, partition }, payload })),
        Effect.mapError(
          stopped("Could not write a repository Witness partition. The previous generation is still current.")
        )
      )
  })
  yield* uploadWitnessTables({ client, data, generation })
  if (build !== undefined)
    yield* build({
      data,
      unread: (repository) =>
        unreadByRepository.pipe(
          HashMap.get(repository),
          O.map(HashSet.size),
          O.getOrElse(() => 0)
        ),
      publish: (payload) =>
        client
          .briefing({ query: { generation }, payload })
          .pipe(
            Effect.mapError(stopped("Could not store a private briefing. The previous generation is still current."))
          )
    })
  yield* client
    .publish({
      query: {
        generation,
        ...(previous.generation === undefined ? {} : { previous: previous.generation }),
        ...(input.erase === true ? {} : { briefings: build === undefined ? "Retain" : "Replace" })
      }
    })
    .pipe(
      Effect.mapError(stopped("Could not confirm publication of the Witness generation. Check the Worker and retry."))
    )
  return { summary, generation }
})

/**
 * Publish the shared rebuild and return its summary.
 *
 * @category programs
 */
export const sharedRebuild = (url: string) => publishSharedRebuild({ url }).pipe(Effect.map((result) => result.summary))
