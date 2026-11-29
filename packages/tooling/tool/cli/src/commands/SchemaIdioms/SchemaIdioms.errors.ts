/** File errors reported by the schema idiom tasks. @packageDocumentation */

import * as Effect from "effect/Effect"
import * as Inspectable from "effect/Inspectable"

import { RepoError } from "../../Cli.errors.ts"

/** Keep the action and the underlying filesystem or schema error in the CLI's sentence. */
export const mapFileError = (action: string) =>
  Effect.mapError((cause: unknown) =>
    RepoError.make({ path: action, message: `${action}: ${Inspectable.toStringUnknown(cause, 0)}` })
  )
