/**
 * Rebuild shared evidence in a private folder of its own and publish only after every partition has arrived.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { Briefing } from "@beep/agent-record-model/Briefing"
import type { RepositoryName } from "@beep/agent-record-model/Common"
import { GenerationTable } from "@beep/agent-record-model/RebuildApi"

import type { RefusalsStopped } from "./AgentRecordTool.errors.ts"
import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import { partlyStored } from "./Erase.rules.ts"
import { fetchEvidence, keptEvidenceFolder } from "./KeptEvidence.task.ts"
import { messagesFolder, stageMessages } from "./Messages.task.ts"
import { rebuild } from "./Rebuild.task.ts"
import { heldUntil } from "./RefusedSessions.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import { refusalsAtHand } from "./RefusedSessions.task.ts"
import { remote } from "./Transfer.task.ts"

type Services =
  | SecureRandom.SecureRandom
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope
  | Digest.Digest
  | HttpClient.HttpClient
type Failure = Config.ConfigError | PlatformError.PlatformError | S.SchemaError | RebuildStopped | RefusalsStopped
type Client = Effect.Success<ReturnType<typeof remote>>["rebuild"]
const stopped = (reason: string) => () => RebuildStopped.make({ reason })
const unreadAt = (where: string) =>
  RebuildStopped.make({
    reason: `Shared evidence could not be read at ${where}. The previous generation is still current. Retry the rebuild.`
  })

const uploadWitnessTables = Effect.fn("agents.uploadWitnessTables")(function* (input: {
  readonly client: Client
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

/** The name of the generation that is current now, or nothing before the first one. */
const currentGeneration = (client: Client) =>
  client.current().pipe(
    Effect.mapBoth({
      onFailure: stopped("Could not read the current Witness generation. Check the Worker and rebuild credential."),
      onSuccess: ({ generation }) => generation
    })
  )

/**
 * Stop before anything is uploaded when an erase began, or another build was published, since this one read the
 * evidence. The Worker would refuse to publish it, and its tables could hold a session that the erase removed.
 */
const stillFree = Effect.fnUntraced(function* (input: {
  readonly client: Client
  readonly previous: Effect.Success<ReturnType<typeof currentGeneration>>
  readonly unheld: Effect.Effect<void, Failure, Services>
}): Effect.fn.Return<void, Failure, Services> {
  yield* input.unheld
  if ((yield* currentGeneration(input.client)) !== input.previous)
    return yield* RebuildStopped.make({
      reason: "Another build was published meanwhile. Nothing was uploaded. Run this again."
    })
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
 * **Details**
 *
 * `partly` names the senders of the runs that are only partly stored, which no table shows yet.
 *
 * @category programs
 */
export const publishSharedRebuild = Effect.fn("agents.sharedRebuild")(function* <E = never, R = never>(input: {
  readonly url: string
  readonly kept: string
  /** This machine's folder for the messages of the store's sessions. */
  readonly messages: string
  readonly erase?: true
  /** The store's list of erased sessions, or nothing when none is set up on this machine. */
  readonly refused: O.Option<Pick<RefusedSessions, "entries">>
  /** Stops while an erase is at work. The erase's own rebuild gives none. */
  readonly unheld?: Effect.Effect<void, Failure, Services>
  readonly local?: LocalEvidence
  readonly build?: (input: {
    readonly data: string
    readonly unread: (repository: RepositoryName) => number
    readonly publish: (briefing: Briefing) => Effect.Effect<void, RebuildStopped>
  }) => Effect.Effect<void, E, R>
}): Effect.fn.Return<
  { readonly summary: string; readonly generation: string; readonly partly: ReadonlyArray<string> },
  Failure | E,
  Services | R
> {
  const { url, kept, build, unheld = Effect.void } = input
  // An erase that begins later removes this folder. Made any later, it could outlive the erase with what was erased.
  const messages = yield* stageMessages(input.messages)
  yield* unheld
  const credential = yield* Config.Redacted("AGENT_RECORD_REBUILD")
  const worker = remote({ url, credential })
  // Only retry transfers. A lost acknowledgement of the generation swap must be checked separately.
  const client = (yield* worker.pipe(
    Effect.updateService(HttpClient.HttpClient, HttpClient.retryTransient({ times: 3 }))
  )).rebuild
  const previous = yield* currentGeneration(client)
  const { directory: data, objects } = yield* fetchEvidence({ client, kept, stopped: unreadAt })
  const senders = HashMap.fromIterable(
    A.map(objects, ({ folder, person, machine }) => [folder, { person, machine }] as const)
  )
  const generation = yield* SecureRandom.SecureRandom.use((random) => random.uuidV4())
  const local = yield* stageEvidence({ local: input.local, generation })
  let unreadByRepository = HashMap.empty<RepositoryName, HashSet.HashSet<string>>()
  let owners = HashMap.empty<string, RepositoryName>()
  const summary = yield* rebuild({
    data,
    senders,
    refused: O.getOrElse(input.refused, () => ({ entries: [] })),
    messages,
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
  yield* stillFree({ client, previous, unheld })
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
  yield* unheld
  yield* (yield* worker).rebuild
    .publish({
      query: {
        generation,
        ...(previous === undefined ? {} : { previous }),
        ...(input.erase === true ? {} : { briefings: build === undefined ? "Retain" : "Replace" })
      }
    })
    .pipe(
      Effect.mapError(stopped("Could not confirm publication of the Witness generation. Check the Worker and retry."))
    )
  yield* local.commit
  yield* messages.commit
  return { summary, generation, partly: partlyStored(A.map(objects, ({ key }) => key)) }
})

/** Stop when the store's list says that an erase is at work. */
const stopWhileHeld = Effect.fn("agents.stopWhileHeld")(function* (
  url: string
): Effect.fn.Return<
  void,
  Config.ConfigError | PlatformError.PlatformError | RebuildStopped | RefusalsStopped,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const refusals = yield* refusalsAtHand(url)
  const now = yield* DateTime.now
  const until = refusals.pipe(O.flatMap((list) => heldUntil({ list, now })))
  if (O.isSome(until))
    return yield* RebuildStopped.make({
      reason: `An erase is running. Nothing was published. Run this again after ${DateTime.formatIso(until.value)}.`
    })
})

/**
 * A check for a rebuild of a store: it stops while an erase of that store is at work.
 *
 * **Details**
 *
 * An erase says so in the store's list of erased sessions. The check passes when no list is set up on this machine, and
 * goes by this machine's copy when 1Password cannot be read.
 *
 * @category programs
 */
export const unheldStore = (url: string) =>
  Effect.map(ChildProcessSpawner.ChildProcessSpawner, (spawner) =>
    stopWhileHeld(url).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner))
  )

/**
 * Publish the shared rebuild from the evidence this machine keeps for the Worker, and return its summary.
 *
 * @category programs
 */
export const sharedRebuild = (url: string) =>
  Effect.all(
    {
      kept: keptEvidenceFolder(url),
      messages: messagesFolder(url),
      refused: refusalsAtHand(url),
      unheld: unheldStore(url)
    },
    { concurrency: 2 }
  ).pipe(
    Effect.flatMap((stores) => publishSharedRebuild({ url, ...stores })),
    Effect.map((result) => result.summary)
  )
