/**
 * The one error an idiom index program fails with: the CLI's `RepoError`, its sentence naming the action and the
 * underlying file system or schema failure. The rule not to break: the cause is kept in the sentence, so a failed
 * read says why.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Inspectable from "effect/Inspectable"

import { RepoError } from "../../Cli.errors.ts"

/**
 * Keep the action and the underlying filesystem or schema error in the CLI's sentence.
 *
 * @category combinators
 */
export const mapFileError = (action: string) =>
  Effect.mapError((cause: unknown) =>
    RepoError.make({ path: action, message: `${action}: ${Inspectable.toStringUnknown(cause, 0)}` })
  )
