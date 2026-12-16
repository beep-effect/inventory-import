/**
 * What the runner host is: the two facts several services resolve once at construction, spelled once.
 *
 * **Details**
 *
 * Both read the environment shape, not the service, so a layer resolves `ActionEnvironment` once and every member's
 * `R` stays `never`. Both are optional reads: off a runner the variables are absent, and the answer is the host
 * default rather than a failure, so merely composing a layer outside Actions never fails.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Path from "effect/Path"

import type { ActionEnvironmentShape } from "../ActionEnvironment.service.ts"

const WINDOWS = /^windows$/iu

/**
 * Whether `RUNNER_OS` says Windows, in any casing. `false` when unset: off a runner, the POSIX shape is the honest
 * default.
 *
 * **Example** (Compose a runner-platform lookup)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
 *
 * import { isWindowsRunner } from "./runner.ts"
 *
 * const program = Effect.flatMap(ActionEnvironment, isWindowsRunner)
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category predicates
 */
export const isWindowsRunner = (env: ActionEnvironmentShape): Effect.Effect<boolean> =>
  Effect.map(
    env.getOptional("RUNNER_OS"),
    O.exists((os) => WINDOWS.test(os))
  )

/**
 * The tool-cache root: `RUNNER_TOOL_CACHE`, or `/tmp/runner-tool-cache` off a runner.
 *
 * **Details**
 *
 * Resolved at layer construction, never at import: reading the variable into a module-level constant would fix the
 * root before any layer could say otherwise and make it impossible to point a test elsewhere. `ToolInstaller` is its
 * only reader: a consumer that needs the final cache path (`PackageManagerInstaller`, for its shims) asks the
 * installer's own `cachePath` member rather than resolving the root a second time.
 *
 * @category getters
 */
export const toolCacheRoot: {
  /**
   * Data-last: the path service first, then the environment.
   *
   * **Example** (Resolve the tool-cache root in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Path from "effect/Path"
   *
   * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
   *
   * import { toolCacheRoot } from "./runner.ts"
   *
   * const program = Effect.flatMap(Path.Path, (path) => Effect.flatMap(ActionEnvironment, toolCacheRoot(path)))
   * Effect.isEffect(program) // => true
   * ```
   */
  (path: Path.Path): (env: ActionEnvironmentShape) => Effect.Effect<string>
  /**
   * Data-first: the environment and the path service in one call.
   *
   * **Example** (Resolve the tool-cache root)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Path from "effect/Path"
   *
   * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
   *
   * import { toolCacheRoot } from "./runner.ts"
   *
   * const program = Effect.flatMap(Path.Path, (path) =>
   *   Effect.flatMap(ActionEnvironment, (env) => toolCacheRoot(env, path))
   * )
   * Effect.isEffect(program) // => true
   * ```
   */
  (env: ActionEnvironmentShape, path: Path.Path): Effect.Effect<string>
} = dual(2, (env: ActionEnvironmentShape, path: Path.Path): Effect.Effect<string> =>
  Effect.flatMap(env.getOptional("RUNNER_TOOL_CACHE"), (found) => Effect.fromOption(found)).pipe(
    Effect.orElseSucceed(() => path.join("/tmp", "runner-tool-cache"))
  )
)
