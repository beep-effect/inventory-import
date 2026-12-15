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
import * as HttpClient from "effect/http/HttpClient"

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
  readonly owners: HashMap.HashMap<string, RepositoryName>
}): Effect.fn.Return<void, PlatformError.PlatformError | RebuildStopped, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { client, data, generation } = input
  for (const table of GenerationTable.literals) {
    const root = path.join(data, "tables", table)
    if (!(yield* fs.exists(root))) continue
    for (const day of yield* fs.readDirectory(root)) {
      const parts = yield* fs.readDirectory(path.join(root, day))
      yield* Effect.forEach(
        parts,
        Effect.fnUntraced(function* (part): Effect.fn.Return<void, PlatformError.PlatformError | RebuildStopped> {
          const payload = yield* fs.readFile(path.join(root, day, part))
          const partition = `${day}/${part}`
          const owner = HashMap.get(input.owners, `${table}/${partition}`)
          if (O.isSome(owner))
            yield* client
              .partition({ query: { generation, repository: owner.value, table, partition }, payload })
              .pipe(
                Effect.mapError(
                  stopped("Could not write a repository Witness partition. The previous generation is still current.")
                )
              )
          yield* client
            .partition({ query: { generation, table, partition }, payload })
            .pipe(
              Effect.mapError(stopped("Could not write a Witness partition. The previous generation is still current."))
            )
        }),
        { concurrency: 6, discard: true }
      )
    }
  }
})

interface LocalEvidence {
  readonly directory: string
  readonly repositories: ReadonlyArray<RepositoryName>
}

// Keep the private download tree separate. Only manifest-backed, hash-checked segments and repository
// partitions cross this boundary. Both are reached through the same relative symlink.
const stageEvidence = Effect.fn("agents.stageEvidence")(function* (input: {
  readonly local: LocalEvidence | undefined
  readonly generation: string
}): Effect.fn.Return<
  {
    readonly keepSegment: NonNullable<Parameters<typeof rebuild>[0]["keepSegment"]>
    readonly keepPartition: NonNullable<Parameters<typeof rebuild>[0]["publishRepositoryPartition"]>
    readonly commit: Effect.Effect<void, PlatformError.PlatformError>
  },
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { local, generation } = input
  if (local === undefined)
    return { keepSegment: () => Effect.void, keepPartition: () => Effect.void, commit: Effect.void }
  const { directory, repositories } = local
  yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 })
  const staging = yield* fs.makeTempDirectoryScoped({ directory, prefix: ".stage-" })
  const root = path.join(staging, "snapshot")
  const segments = path.join(root, "segments")
  yield* fs.makeDirectory(root, { mode: 0o700 })
  yield* fs.makeDirectory(segments, { mode: 0o700 })
  const name = `.loop-${generation}`
  const link = path.join(staging, "next")
  const target = path.join(directory, "tables")
  const destination = path.join(directory, name)
  yield* fs.symlink(name, link)
  const previous = yield* fs.readLink(target).pipe(Effect.option)
  const commit = Effect.uninterruptible(
    fs
      .rename(root, destination)
      .pipe(
        Effect.andThen(
          fs.rename(link, target).pipe(Effect.tapError(() => fs.remove(destination, { recursive: true, force: true })))
        ),
        Effect.andThen(
          O.isSome(previous) && /^\.loop-[a-f0-9-]{36}$/.test(previous.value)
            ? fs.remove(path.join(directory, previous.value), { recursive: true, force: true })
            : Effect.void
        )
      )
  )
  return {
    keepSegment: ({ segment, bytes }) =>
      A.contains(repositories, segment.source.repository)
        ? fs.writeFile(path.join(segments, `${segment.sha256}.seg`), bytes, { mode: 0o600 })
        : Effect.void,
    keepPartition: ({ repository, table, partition, file }) => {
      if (!A.contains(repositories, repository)) return Effect.void
      const output = path.join(root, table, partition)
      return fs
        .makeDirectory(path.dirname(output), { recursive: true, mode: 0o700 })
        .pipe(Effect.andThen(fs.copyFile(file, output)), Effect.andThen(fs.chmod(output, 0o600)))
    },
    commit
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
  readonly local?: LocalEvidence
  readonly build?: (input: {
    readonly data: string
    readonly unread: (repository: RepositoryName) => number
    readonly publish: (briefing: Briefing) => Effect.Effect<void, RebuildStopped>
  }) => Effect.Effect<void, E, R>
}): Effect.fn.Return<{ readonly summary: string; readonly generation: string }, Failure | E, Services | R> {
  const { url, build } = input
  const credential = yield* Config.Redacted("AGENT_RECORD_REBUILD")
  const worker = remote({ url, credential })
  // Only retry transfers. A lost acknowledgement of the generation swap must be checked separately.
  const client = (yield* worker.pipe(
    Effect.updateService(HttpClient.HttpClient, HttpClient.retryTransient({ times: 3 }))
  )).rebuild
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
    Stream.mapEffect(
      Effect.fnUntraced(function* (key): Effect.fn.Return<
        { readonly folder: string; readonly person: GitHubLogin; readonly machine: MachineName },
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
        return { folder, person, machine }
      }),
      { concurrency: 6 }
    ),
    Stream.runFold(
      () => HashMap.empty<string, { readonly person: GitHubLogin; readonly machine: MachineName }>(),
      (senders, { folder, person, machine }) => HashMap.set(senders, folder, { person, machine })
    )
  )
  const generation = yield* SecureRandom.SecureRandom.use((random) => random.uuidV4())
  const local = yield* stageEvidence({ local: input.local, generation })
  let unreadByRepository = HashMap.empty<RepositoryName, HashSet.HashSet<string>>()
  let owners = HashMap.empty<string, RepositoryName>()
  const summary = yield* rebuild({
    data,
    senders,
    keepSegment: local.keepSegment,
    observeUnread: ({ repository, source }) => {
      unreadByRepository = HashMap.modifyAt(unreadByRepository, repository, (sources) =>
        sources.pipe(O.getOrElse(HashSet.empty<string>), HashSet.add(source), O.some)
      )
    },
    publishRepositoryPartition: (part) => {
      owners = HashMap.set(owners, `${part.table}/${part.partition}`, part.repository)
      return local.keepPartition(part)
    }
  })
  yield* uploadWitnessTables({ client, data, generation, owners })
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
  yield* (yield* worker).rebuild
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
  yield* local.commit
  return { summary, generation }
})

/**
 * Publish the shared rebuild and return its summary.
 *
 * @category programs
 */
export const sharedRebuild = (url: string) => publishSharedRebuild({ url }).pipe(Effect.map((result) => result.summary))
