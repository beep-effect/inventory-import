/**
 * The two ways a `Git` instance runs git once it is built: a local run under the fixed environment, and a network run
 * that first resolves the repository's ssh settings, so a remote never prompts.
 *
 * **Details**
 *
 * Building captures the spawner and the ambient ssh settings once. A network run resolves the repository's config
 * on each call, since one instance serves many repositories; a local run never reads ssh config.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { GitInvocation } from "../GitCommand.schema.ts"
import { GitCommand } from "../GitCommand.schema.ts"
import type { GitOptions } from "../GitModels.schema.ts"
import type { ClassifiedFor, ClassifyKind } from "./classification.ts"
import { Classified, runClassified } from "./classification.ts"
import { BASE_ENV, isOpenSshVariant, sshEnv } from "./sshEnvironment.ts"

/** The ssh settings read from the environment when an instance is built, each absent when unset or blank. */
interface AmbientSsh {
  /** `GIT_SSH_COMMAND`, a full command line, the first rung of git's order. */
  readonly command: O.Option<string>
  /** `GIT_SSH`, a program name that takes no arguments, the third rung. */
  readonly program: O.Option<string>
  /** `GIT_SSH_VARIANT`, which overrides the basename inference of the ssh grammar. */
  readonly variant: O.Option<string>
}

/** Whether a text holds anything but whitespace. */
const hasText = (text: string): boolean => /\S/.test(text)

/** Whitespace at either edge of a text, line breaks included. */
const EDGE_WHITESPACE = /^\s+|\s+$/g

/** One environment variable, absent when unset, blank or unreadable. */
const readAmbient = (name: string): Effect.Effect<O.Option<string>> =>
  Config.String(name).pipe(Config.option, Effect.orElseSucceed(O.none<string>), Effect.map(O.filter(hasText)))

/**
 * What a `Git` instance runs git with once it is built.
 *
 * **Example** (Pick the local runner)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { GitOptions } from "@beep/git/GitModels"
 *
 * import { makeWith } from "./execution.ts"
 *
 * makeWith(GitOptions.make({})).pipe(
 *   Effect.map((execution) => execution.runFor),
 *   Effect.isEffect
 * )
 * // => true
 * ```
 *
 * @category models
 */
export interface Execution {
  /** A local run: the fixed non-interactive pins, no ssh config read. */
  readonly runFor: {
    /**
     * Data-last: the directory and the classification first, the invocation last, for a pipe.
     *
     * **Example** (Run git status locally in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * import { GitCommand } from "@beep/git/GitCommand"
     * import { GitOptions } from "@beep/git/GitModels"
     *
     * import type { Execution } from "./execution.ts"
     * import { makeWith } from "./execution.ts"
     *
     * const run = makeWith(GitOptions.make({})).pipe(
     *   Effect.flatMap((execution: Execution) => pipe(GitCommand.status(), execution.runFor(".", "Generic")))
     * )
     * Effect.isEffect(run)
     * // => true
     * ```
     */
    <K extends ClassifyKind>(cwd: string, kind: K): (invocation: GitInvocation) => Effect.Effect<ClassifiedFor<K>>
    /**
     * Data-first: the invocation, the directory and the classification.
     *
     * **Example** (Run git status locally)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { GitCommand } from "@beep/git/GitCommand"
     * import { GitOptions } from "@beep/git/GitModels"
     *
     * import type { Execution } from "./execution.ts"
     * import { makeWith } from "./execution.ts"
     *
     * const run = makeWith(GitOptions.make({})).pipe(
     *   Effect.flatMap((execution: Execution) => execution.runFor(GitCommand.status(), ".", "Generic"))
     * )
     * Effect.isEffect(run)
     * // => true
     * ```
     */
    <K extends ClassifyKind>(invocation: GitInvocation, cwd: string, kind: K): Effect.Effect<ClassifiedFor<K>>
  }
  /** A network run: the repository's ssh configuration resolved before the spawn. */
  readonly runForNetwork: {
    /**
     * Data-last: the directory and the classification first, the invocation last, for a pipe.
     *
     * **Example** (Run git status over the network settings in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * import { GitCommand } from "@beep/git/GitCommand"
     * import { GitOptions } from "@beep/git/GitModels"
     *
     * import type { Execution } from "./execution.ts"
     * import { makeWith } from "./execution.ts"
     *
     * const run = makeWith(GitOptions.make({})).pipe(
     *   Effect.flatMap((execution: Execution) => pipe(GitCommand.status(), execution.runForNetwork(".", "Generic")))
     * )
     * Effect.isEffect(run)
     * // => true
     * ```
     */
    <K extends ClassifyKind>(cwd: string, kind: K): (invocation: GitInvocation) => Effect.Effect<ClassifiedFor<K>>
    /**
     * Data-first: the invocation, the directory and the classification.
     *
     * **Example** (Run git status over the network settings)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { GitCommand } from "@beep/git/GitCommand"
     * import { GitOptions } from "@beep/git/GitModels"
     *
     * import type { Execution } from "./execution.ts"
     * import { makeWith } from "./execution.ts"
     *
     * const run = makeWith(GitOptions.make({})).pipe(
     *   Effect.flatMap((execution: Execution) => execution.runForNetwork(GitCommand.status(), ".", "Generic"))
     * )
     * Effect.isEffect(run)
     * // => true
     * ```
     */
    <K extends ClassifyKind>(invocation: GitInvocation, cwd: string, kind: K): Effect.Effect<ClassifiedFor<K>>
  }
}

/**
 * Captures the spawner and the ambient ssh settings for one service instance, binding `options` (the per-stream
 * output ceiling and the per-run timeout) into every run it makes.
 *
 * **Details**
 *
 * A config provider that fails is read as absent, so building never fails. The repository's settings are read later,
 * on each network call, because one instance can serve many repositories.
 *
 * **Example** (Bind a tighter output ceiling)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { GitOptions } from "@beep/git/GitModels"
 *
 * import { makeWith } from "./execution.ts"
 *
 * Effect.isEffect(makeWith(GitOptions.make({ maxOutputBytes: 64 * 1024 })))
 * // => true
 * ```
 *
 * @category constructors
 */
export const makeWith = Effect.fnUntraced(function* (
  options: GitOptions
): Effect.fn.Return<Execution, never, ChildProcessSpawner.ChildProcessSpawner> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const [command, program, variant] = yield* Effect.all(
    [readAmbient("GIT_SSH_COMMAND"), readAmbient("GIT_SSH"), readAmbient("GIT_SSH_VARIANT")],
    { concurrency: "unbounded" }
  )
  const ssh: AmbientSsh = { command, program, variant }

  const runFor: Execution["runFor"] = dual(
    3,
    <K extends ClassifyKind>(invocation: GitInvocation, cwd: string, kind: K): Effect.Effect<ClassifiedFor<K>> =>
      runClassified(invocation, { cwd, kind, env: BASE_ENV, options }).pipe(
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner)
      )
  )

  const readConfig: {
    (key: string): (cwd: string) => Effect.Effect<O.Option<string>>
    (cwd: string, key: string): Effect.Effect<O.Option<string>>
  } = dual(2, (cwd: string, key: string): Effect.Effect<O.Option<string>> =>
    Effect.map(runFor(GitCommand.configGet(key), cwd, "Quiet"), (classified) =>
      Classified.guards.Success(classified)
        ? O.some(Str.replace(EDGE_WHITESPACE, "")(classified.output)).pipe(O.filter(Str.isNonEmpty))
        : O.none()
    )
  )

  const resolveSshEnv = Effect.fnUntraced(function* (cwd: string): Effect.fn.Return<Record<string, string>> {
    const [fromConfig, variantFromConfig] = yield* Effect.all(
      [
        O.isSome(ssh.command) ? Effect.succeedNone : readConfig(cwd, "core.sshCommand"),
        O.isSome(ssh.variant) ? Effect.succeedNone : readConfig(cwd, "ssh.variant")
      ],
      { concurrency: "unbounded" }
    )
    const grammar = O.orElse(ssh.variant, () => variantFromConfig)
    const isOpenSsh = O.match(grammar, { onNone: () => true, onSome: isOpenSshVariant })
    const resolved = O.orElse(ssh.command, () => fromConfig)
    return !isOpenSsh
      ? { ...BASE_ENV }
      : O.match(resolved, {
          onNone: () => (O.isSome(ssh.program) ? { ...BASE_ENV } : sshEnv("ssh")),
          onSome: sshEnv
        })
  })

  const runForNetwork: Execution["runForNetwork"] = dual(
    3,
    Effect.fnUntraced(function* <K extends ClassifyKind>(
      invocation: GitInvocation,
      cwd: string,
      kind: K
    ): Effect.fn.Return<ClassifiedFor<K>> {
      const env = yield* resolveSshEnv(cwd)
      return yield* runClassified(invocation, { cwd, kind, env, options }).pipe(
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner)
      )
    })
  )

  const execution: Execution = { runFor, runForNetwork }
  return execution
})
