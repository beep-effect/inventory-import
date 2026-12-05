/**
 * The app on this machine, as `bun run dev` starts it (Benjamin, 2026-11-30, "dev starts Alchemy's stack"): the
 * app's own stack on the local providers, for the personal stage `dev_<user>`, the site's Worker under Vite and the
 * model's Worker with its Durable Objects beside it, so two tabs see each other's changes live.
 *
 * It keeps the person's data across restarts (Benjamin, 2026-11-30, "Keep data across restarts"): its state is in
 * memory but for the local database's record, which Alchemy's own local store keeps on disk (`.alchemy/state`,
 * git-ignored, files of mode 0600). That record holds the database's local id and the hashes of the migrations and
 * seeds it was given, so a restart finds the same database where the in-memory state alone made a new, empty one each
 * start. The two Workers have fixed names, so the Durable Objects' records (`.alchemy/local`, named after the Worker)
 * are found again too. A linked worktree's names carry a mark of that worktree (`LinkedWorktree`): Alchemy finds the
 * model's Worker by name in one registry for the whole machine, so two checkouts started at once must not share one.
 *
 * Must not break: no secret is written by this entry. The sign-in secret and the site's other settings (the model's
 * key among them) are read from the app's git-ignored `.dev.vars` (`db migrate` writes the secret there the first
 * time) and held in memory; only the database's record, which holds none, goes to Alchemy's state on disk. This entry
 * reaches no account.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { flow } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import * as Alchemy from "alchemy"
import type { StateService, StateStoreError } from "alchemy/State"
import { InMemoryService, State, makeLocalState } from "alchemy/State"

import { InfraStage } from "./InfraStage.service.ts"
import {
  GivenLocalSettings,
  GivenSignInSecret,
  KeptAcrossRestarts,
  LinkedWorktree,
  ServeProductionBuild,
  inventory,
  stackProviders
} from "./Inventory.stack.ts"
import { localSettingNames } from "./StagePlan.rules.ts"
import { refusalsAsConfig, secretOf } from "./internal/deployment.ts"

/**
 * The resource whose record is kept on disk: the local database, named so in the stack (`Inventory.stack.ts`).
 *
 * @category constants
 */
export const keptOnDisk = "Database"

/** Whether a request is for the record kept on disk. */
const onDisk = (request: { readonly fqn: string }): boolean => request.fqn === keptOnDisk

/** Both stores' answers to a listing, each name once. */
const both = <A>(answers: {
  readonly memory: Effect.Effect<ReadonlyArray<A>, StateStoreError>
  readonly disk: Effect.Effect<ReadonlyArray<A>, StateStoreError>
}): Effect.Effect<ReadonlyArray<A>, StateStoreError> =>
  Effect.map(Effect.all([answers.memory, answers.disk], { concurrency: 1 }), ([memory, disk]) =>
    A.dedupe([...memory, ...disk])
  )

/** The two stores as one: the database's record on disk, everything else in memory. */
const devStateOf = Effect.gen(function* () {
  const memory = yield* InMemoryService()
  const disk = yield* makeLocalState()
  const id: StateService["id"] = "inventory-dev"
  const getVersion: StateService["getVersion"] = () => memory.getVersion()
  const listStacks: StateService["listStacks"] = () => both({ memory: memory.listStacks(), disk: disk.listStacks() })
  const listStages: StateService["listStages"] = (stack) =>
    both({ memory: memory.listStages(stack), disk: disk.listStages(stack) })
  const get: StateService["get"] = (request) => (onDisk(request) ? disk.get(request) : memory.get(request))
  const getReplacedResources: StateService["getReplacedResources"] = (request) =>
    Effect.map(
      Effect.all([memory.getReplacedResources(request), disk.getReplacedResources(request)], { concurrency: 1 }),
      flow(A.flatten)
    )
  const set: StateService["set"] = (request) => (onDisk(request) ? disk.set(request) : memory.set(request))
  const remove: StateService["delete"] = (request) => (onDisk(request) ? disk.delete(request) : memory.delete(request))
  const deleteStack: StateService["deleteStack"] = (request) =>
    Effect.andThen(memory.deleteStack(request), disk.deleteStack(request))
  const list: StateService["list"] = (request) => both({ memory: memory.list(request), disk: disk.list(request) })
  const getOutput: StateService["getOutput"] = (request) => memory.getOutput(request)
  const setOutput: StateService["setOutput"] = (request) => memory.setOutput(request)
  return {
    id,
    getVersion,
    listStacks,
    listStages,
    get,
    getReplacedResources,
    set,
    delete: remove,
    deleteStack,
    list,
    getOutput,
    setOutput
  }
})

/**
 * The local stack's state: in memory, with the database's record on disk. One store for the life of the process,
 * however often its layer is built.
 *
 * @category layers
 */
export const devState = Layer.effect(
  State,
  Effect.gen(function* () {
    const context = yield* Effect.context<FileSystem.FileSystem | Path.Path>()
    return yield* Effect.cached(Effect.provideContext(devStateOf, context))
  })
)

/**
 * The app's `.dev.vars` as settings: none at all when the file is not there. One that is there but cannot be read
 * stops the start as a setting does, naming the file: the person fixes the file, or removes it and lets `bun run dev`
 * write it again.
 */
const devVars = Effect.gen(function* () {
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const file = path.resolve(import.meta.dirname, "../../../apps/inventory/.dev.vars")
  const there = yield* fs.exists(file)
  return there ? yield* ConfigProvider.fromDotEnv({ path: file }) : ConfigProvider.fromDotEnvContents("")
}).pipe(
  Effect.mapError(
    (unread) =>
      new Config.ConfigError(
        new ConfigProvider.SourceError({
          message: `apps/inventory/.dev.vars is there but could not be read. Fix the file, or delete it and run \`bun run dev\` again to write it anew.`,
          cause: unread
        })
      )
  )
)

/**
 * The sign-in secret `bun run dev` writes into the app's `.dev.vars`, if the file has one. None, and the stack mints
 * one for this start.
 */
const devVarsSecret = Effect.flatMap(devVars, (provider) => secretOf("BETTER_AUTH_SECRET").parse(provider))

/**
 * The local Workers’ optional settings. A managed endpoint takes precedence over the manually configured collector
 * and omits its authorization header.
 *
 * @category configuration
 */
export const localWorkerSettings = Effect.flatMap(devVars, (provider) =>
  Effect.forEach(
    localSettingNames,
    (name) => Effect.map(secretOf(name).parse(provider), (value) => [name, value] as const),
    { concurrency: 1 }
  )
).pipe(
  Effect.flatMap((settings) =>
    Effect.map(Config.schema(S.Port, "INVENTORY_MANAGED_OTLP_PORT").pipe(Config.withDefault(0)), (port) => {
      const configured = R.getSomes(R.fromEntries(settings))
      return port === 0
        ? configured
        : {
            ...R.remove(configured, "OTEL_EXPORTER_OTLP_HEADERS"),
            OTEL_EXPORTER_OTLP_ENDPOINT: Redacted.make(`http://127.0.0.1:${port}`)
          }
    })
  )
)

/**
 * The linked worktree this checkout is, as its folder's absolute path: a linked worktree's `.git` is a file naming its
 * clone, the primary clone's is a folder. None for the primary clone, and when there is no `.git` at all.
 */
const linkedWorktree = Effect.gen(function* () {
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const root = path.resolve(import.meta.dirname, "../../..")
  const git = yield* Effect.option(fs.stat(path.join(root, ".git")))
  return O.as(
    O.filter(git, (entry) => entry.type === "File"),
    root
  )
})

/**
 * The local stack for development or for the production preview. The two stack names keep their databases separate.
 *
 * @category stacks
 */
export const localStack = (name: "inventory" | "inventory-preview") =>
  Alchemy.Stack(
    name,
    { providers: stackProviders, state: devState },
    inventory.pipe(
      Effect.provideService(ServeProductionBuild, name === "inventory-preview"),
      Effect.provideService(KeptAcrossRestarts, true),
      Effect.provideServiceEffect(GivenSignInSecret, devVarsSecret),
      Effect.provideServiceEffect(LinkedWorktree, linkedWorktree),
      Effect.provideServiceEffect(GivenLocalSettings, localWorkerSettings),
      Effect.provideServiceEffect(InfraStage, InfraStage.personal),
      refusalsAsConfig
    )
  )

export default localStack("inventory")
