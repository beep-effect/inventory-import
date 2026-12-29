/**
 * Starts the inventory site and model Worker on local providers. Both browser tabs reach the same Durable Objects,
 * so a change in one tab reaches the other.
 *
 * **Details**
 *
 * The database record persists its local ID and migration and seed hashes. Stable Worker names let each Durable
 * Object find its records after a restart. Linked worktrees use distinct names because the development registry
 * is shared across the machine.
 *
 * The local state store writes only the database record, with owner-only file permissions. The sign-in secret
 * and other Worker settings come from the local development environment and stay in memory.
 *
 * decision: 2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data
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

import { FileType } from "@beep/schema/FileType"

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
import { localOperatorEmail } from "./internal/localOperator.ts"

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
    return yield* devStateOf.pipe(Effect.provideContext(context), Effect.cached)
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
 * @category programs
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
 * The settings of a stack that keeps its data: {@link localWorkerSettings} and the operators who may found its
 * organizations. `.dev.vars` may name others; without a list, the seeded operator alone.
 *
 * @category programs
 */
export const keptStackSettings = Effect.gen(function* () {
  const settings = yield* localWorkerSettings
  const provider = yield* devVars
  const named = yield* secretOf("AUTH_OPERATOR_EMAILS").parse(provider)
  return {
    ...settings,
    AUTH_OPERATOR_EMAILS: Redacted.make(localOperatorEmail),
    ...R.getSomes({ AUTH_OPERATOR_EMAILS: named })
  }
})

/**
 * The linked worktree this checkout is, as its folder's absolute path: a linked worktree's `.git` is a file naming its
 * clone, the primary clone's is a folder. None for the primary clone, and when there is no `.git` at all.
 */
const linkedWorktree = Effect.gen(function* () {
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const root = path.resolve(import.meta.dirname, "../../..")
  const git = yield* Effect.option(fs.stat(path.join(root, ".git")))
  return git.pipe(
    O.filter((entry) => FileType.is.File(entry.type)),
    O.as(root)
  )
})

/**
 * The local stack for development or for the production preview. The two stack names keep their databases separate.
 *
 * @category constructors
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
      Effect.provideServiceEffect(GivenLocalSettings, keptStackSettings),
      Effect.provideServiceEffect(InfraStage, InfraStage.personal),
      refusalsAsConfig
    )
  )

/**
 * The inventory stack used by the local development entry point.
 *
 * @category programs
 */
export default localStack("inventory")
