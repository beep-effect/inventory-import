/**
 * The services the integration tests run a real `git` on: the Node platform, a spawner that keeps the machine's own
 * git configuration out, the `Git` service over it, and a plain git run that builds a fixture repository.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Git } from "@beep/git/Git"
import { GitOptions } from "@beep/git/GitModels"

import { $I } from "../../src/internal/identity.ts"
import { runCollected } from "../../src/internal/run.ts"

/**
 * A real git command that builds a fixture exited unsuccessfully.
 *
 * @see {@link FixtureSetupError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class FixtureSetupError extends S.TaggedError<FixtureSetupError, { readonly brand: unique symbol }>(
  $I.id("FixtureSetupError")
)(
  "FixtureSetupError",
  {
    message: S.String.pipe(S.annotateKey({ description: "The failing git invocation, its exit code and its stderr." }))
  },
  { description: "A real git command that builds a fixture exited unsuccessfully." }
) {
  /**
   * Whether a value is a fixture setup failure.
   *
   * @category predicates
   */
  static readonly is = S.is(this)
}

export declare namespace FixtureSetupError {
  /**
   * {@link FixtureSetupError} as it is encoded.
   *
   * @see {@link FixtureSetupError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FixtureSetupError"
    readonly message: string
  }
}

/**
 * The variables that keep the machine's global and system git configuration out of every run.
 *
 * @category constants
 */
export const isolatedConfigEnv: R.ReadonlyRecord<string, string> = {
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null"
}

/**
 * The Node platform with a spawner that sets the given variables on every command it starts.
 *
 * @category layers
 */
export const fixtureServices = (env: R.ReadonlyRecord<string, string>) =>
  Layer.effect(
    ChildProcessSpawner.ChildProcessSpawner,
    Effect.gen(function* () {
      const real = yield* ChildProcessSpawner.ChildProcessSpawner
      return ChildProcessSpawner.make((command) => real.spawn(ChildProcess.setEnv(command, env)))
    })
  ).pipe(Layer.provideMerge(NodeServices.layer))

/**
 * The `Git` service over the Node platform, every command started with the given variables.
 *
 * @category layers
 */
export const liveGit = (env: R.ReadonlyRecord<string, string>) =>
  Git.layer.pipe(Layer.provideMerge(fixtureServices(env)))

/** The locale and prompt pins the service itself runs git under, so a fixture run reads the same words. */
const fixtureRunEnv: R.ReadonlyRecord<string, string> = { LC_ALL: "C", GIT_TERMINAL_PROMPT: "0" }

/** The ceiling a fixture run is collected under: the service's default. */
const fixtureCeiling = GitOptions.make({}).maxOutputBytes

/**
 * A plain git run in a directory, for building a fixture outside the surface under test: its stdout, or a defect
 * naming the run when git exits unsuccessfully.
 *
 * @category combinators
 */
export const runFixtureGit: {
  (args: ReadonlyArray<string>): (self: string) => Effect.Effect<string, never, ChildProcessSpawner.ChildProcessSpawner>
  (self: string, args: ReadonlyArray<string>): Effect.Effect<string, never, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  2,
  (
    self: string,
    args: ReadonlyArray<string>
  ): Effect.Effect<string, never, ChildProcessSpawner.ChildProcessSpawner> => {
    const command = ChildProcess.setCwd(ChildProcess.make("git", args, { env: fixtureRunEnv, extendEnv: true }), self)
    return runCollected(command, fixtureCeiling).pipe(
      Effect.orDie,
      Effect.flatMap((result) =>
        result.exitCode === 0
          ? Effect.succeed(result.stdout)
          : Effect.die(
              FixtureSetupError.make({
                message: `fixture setup failed: git ${A.join(args, " ")} in ${self} (exit ${result.exitCode}): ${result.stderr}`
              })
            )
      )
    )
  }
)
