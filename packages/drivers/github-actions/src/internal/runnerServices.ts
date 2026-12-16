/**
 * The platform and runner services every archive-backed service resolves once, at layer construction.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as HttpClient from "effect/http/HttpClient"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { ActionEnvironmentShape } from "../ActionEnvironment.service.ts"
import { ActionEnvironment } from "../ActionEnvironment.service.ts"
import { isWindowsRunner } from "./runner.ts"

/**
 * What an archive-backed service needs from its layer.
 *
 * @category models
 */
export type RunnerServiceRequirements =
  | ActionEnvironment
  | HttpClient.HttpClient
  | FileSystem.FileSystem
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner

/**
 * The services an archive-backed layer holds, each resolved once, and the one fact about the runner they share.
 *
 * @category models
 */
export interface RunnerServices {
  /** The runner environment, read without a requirement. */
  readonly env: ActionEnvironmentShape
  /** The scratch filesystem. */
  readonly fs: FileSystem.FileSystem
  /** The HTTP backend. */
  readonly http: HttpClient.HttpClient
  /** Path joining for the runner's platform. */
  readonly path: Path.Path
  /** The child-process spawner. */
  readonly spawner: ChildProcessSpawner.ChildProcessSpawner["Service"]
  /** Whether the runner is Windows. */
  readonly windows: boolean
}

/**
 * Resolve the archive-backed services' platform once.
 *
 * **Gotchas**
 *
 * Resolve platform and runner services once when constructing archive-backed layers, so every archive service member
 * has `R = never`. Keep the HTTP backend, scratch filesystem and path, spawner and runner environment together,
 * including the shared Windows fact.
 *
 * **Example** (Reference the resolver)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { runnerServices } from "./runnerServices.ts"
 *
 * Effect.isEffect(runnerServices) // => true
 * ```
 *
 * @category programs
 */
export const runnerServices: Effect.Effect<RunnerServices, never, RunnerServiceRequirements> = Effect.gen(function* () {
  const env = yield* ActionEnvironment
  const fs = yield* FileSystem.FileSystem
  const http = yield* HttpClient.HttpClient
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const windows = yield* isWindowsRunner(env)
  return { env, fs, http, path, spawner, windows }
})
