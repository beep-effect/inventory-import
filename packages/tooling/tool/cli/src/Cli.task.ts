/**
 * How a run of the CLI ends when it does not end well, as `bin.main.ts` closes every command: kept apart from the
 * entry, which runs on import, so a test can read what it prints.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { RepoError } from "./Cli.errors.ts"

/**
 * Says why a run failed, on standard error: a command that could not do its work (`RepoError`) prints its one
 * sentence, and a defect prints whole with `Cause.pretty`. A rule that found problems (`CheckFailed`) and a refused
 * hook (`HookRefused`) have printed theirs already, so nothing more is said for them. The run's own end is kept.
 *
 * @category use-cases
 */
export const saysWhyItFailed = <A, E, R>(run: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  run.pipe(
    Effect.tapError((error) => (S.is(RepoError)(error) ? Console.error(error.message) : Effect.void)),
    Effect.tapDefect((defect) => Console.error(Cause.die(defect).pipe(Cause.pretty)))
  )
