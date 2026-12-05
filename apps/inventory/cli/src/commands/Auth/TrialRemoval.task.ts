/**
 * Record the provider's answer to a read of one resource after trial teardown.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"

import { CommandFailed } from "../../Cli.errors.ts"

/**
 * Accept the provider's not-found result. A readable resource or any other read failure leaves teardown unverified.
 *
 * @category programs
 */
export const confirmTrialRemoval = <A, E, R>({
  resource,
  absentTag,
  read
}: {
  readonly resource: string
  readonly absentTag: string
  readonly read: Effect.Effect<A, E, R>
}): Effect.Effect<void, CommandFailed, R> =>
  read.pipe(
    Effect.matchEffect({
      onSuccess: () => Effect.fail(CommandFailed.make({ message: `Still present: ${resource}.` })),
      onFailure: (error) =>
        P.isTagged(error, absentTag) || P.isTagged(error, "NotFound")
          ? Console.log(`Absent: ${resource}.`)
          : Effect.fail(CommandFailed.make({ message: `Could not verify removal of ${resource}.` }))
    })
  )
