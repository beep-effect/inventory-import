/**
 * The `Git` service as the unit tests run it: over a scripted spawner, an empty configuration and the default
 * options, with the ssh probe the service makes before a networked command answered for every script.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import type * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Git } from "@beep/git/Git"
import type {
  DirtyWorktreeError,
  GitCommandError,
  MergeConflictError,
  NonFastForwardError,
  NotARepositoryError,
  UnknownRefError
} from "@beep/git/GitError"
import { GitOptions } from "@beep/git/GitModels"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

import type { ScriptResult } from "../fixtures.ts"
import { scripted } from "../fixtures.ts"

/**
 * Every typed failure a `Git` member can end in.
 *
 * @category models
 */
export type GitFailure =
  | GitCommandError
  | NotARepositoryError
  | UnknownRefError
  | NonFastForwardError
  | MergeConflictError
  | DirtyWorktreeError

/**
 * A script of git runs read by their argv alone.
 *
 * @category models
 */
export type Script = (args: ReadonlyArray<string>) => ScriptResult

/**
 * The working directory every scripted case names.
 *
 * @category constants
 */
export const cwd = "/repo"

/**
 * A configuration with nothing set, so no variable of the machine running the tests reaches the service.
 *
 * @category constants
 */
export const emptyConfig: ConfigProvider.ConfigProvider = ConfigProvider.fromEnvRecord({})

/**
 * The options the service is built with when a case sets none.
 *
 * @category constants
 */
export const defaultOptions: GitOptions = GitOptions.make({})

/** The configuration keys the service reads before a networked command, to choose its ssh environment. */
const sshProbeKeys = HashSet.make("core.sshCommand", "ssh.variant")

/**
 * Whether an argv is the service's ssh probe: `config --get` of `core.sshCommand` or `ssh.variant`.
 *
 * @category predicates
 */
export const isSshProbe = (args: ReadonlyArray<string>): boolean => {
  const verb = pipe(args, A.take(2), A.join(" "))
  const key = A.get(args, 2)
  return args.length === 3 && verb === "config --get" && O.exists(key, (name) => HashSet.has(sshProbeKeys, name))
}

/**
 * A script that answers the ssh probe as an unset key (exit 1) and hands every other run to the given script.
 *
 * @category combinators
 */
export const withoutSshProbe =
  (script: Script): Script =>
  (args) =>
    isSshProbe(args) ? { exit: 1 } : script(args)

/**
 * The parts a `Git` service is built from in a test.
 *
 * @category models
 */
export interface GitParts {
  /**
   * The spawner every git run goes to.
   */
  readonly spawner: Layer.Layer<ChildProcessSpawner.ChildProcessSpawner>
  /**
   * The configuration the service reads its environment from.
   */
  readonly provider: ConfigProvider.ConfigProvider
  /**
   * The options the service is built with.
   */
  readonly options: GitOptions
}

/**
 * The `Git` service built from its parts, with the spawner it runs on beside it.
 *
 * @category layers
 */
export const gitOver = (parts: GitParts): Layer.Layer<Git | ChildProcessSpawner.ChildProcessSpawner> =>
  Git.layerWith(parts.options).pipe(
    Layer.provideMerge(Layer.mergeAll(parts.spawner, ConfigProvider.layer(parts.provider)))
  )

/**
 * The `Git` service over a script, an empty configuration and the default options, the ssh probe answered.
 *
 * @category layers
 */
export const scriptedGit = (script: Script): Layer.Layer<Git | ChildProcessSpawner.ChildProcessSpawner> =>
  gitOver({ spawner: scripted(withoutSshProbe(script)), provider: emptyConfig, options: defaultOptions })

/**
 * Runs a program against one fresh `Git` service over a script.
 *
 * @category combinators
 */
export const runScripted: {
  (
    script: Script
  ): <A, E>(program: Effect.Effect<A, E, Git | ChildProcessSpawner.ChildProcessSpawner>) => Effect.Effect<A, E>
  <A, E>(
    program: Effect.Effect<A, E, Git | ChildProcessSpawner.ChildProcessSpawner>,
    script: Script
  ): Effect.Effect<A, E>
} = dual(
  2,
  <A, E>(
    program: Effect.Effect<A, E, Git | ChildProcessSpawner.ChildProcessSpawner>,
    script: Script
  ): Effect.Effect<A, E> => program.pipe(providedBy(scriptedGit(script)))
)

/**
 * Runs a program against one fresh `Git` service built from the given parts.
 *
 * @category combinators
 */
export const runOver: {
  (
    parts: GitParts
  ): <A, E>(program: Effect.Effect<A, E, Git | ChildProcessSpawner.ChildProcessSpawner>) => Effect.Effect<A, E>
  <A, E>(
    program: Effect.Effect<A, E, Git | ChildProcessSpawner.ChildProcessSpawner>,
    parts: GitParts
  ): Effect.Effect<A, E>
} = dual(
  2,
  <A, E>(
    program: Effect.Effect<A, E, Git | ChildProcessSpawner.ChildProcessSpawner>,
    parts: GitParts
  ): Effect.Effect<A, E> => program.pipe(providedBy(gitOver(parts)))
)

/**
 * A script that writes down the argv of every run it answers, the ssh probe never among them.
 *
 * @category models
 */
export interface Recorded {
  /**
   * The script to run the service over.
   */
  readonly script: Script
  /**
   * The argv of every run answered so far, read when a case asserts.
   */
  readonly seen: () => ReadonlyArray<ReadonlyArray<string>>
}

/**
 * A script that records every argv it answers before handing it to the given script.
 *
 * @category constructors
 */
export const recording = (script: Script): Recorded => {
  const seen = MutableRef.make<ReadonlyArray<ReadonlyArray<string>>>([])
  return {
    script: (args) => {
      MutableRef.update(seen, A.append(args))
      return script(args)
    },
    seen: () => MutableRef.get(seen)
  }
}
