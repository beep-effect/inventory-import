/**
 * The first validation message shown beside a cell form field.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

/**
 * The first sentence TanStack holds for a field: a rule's issue or a refusal's sentence.
 *
 * @category getters
 */
export const firstSentence = (errors: ReadonlyArray<unknown>): O.Option<string> =>
  A.findFirst(errors, (error) =>
    P.isString(error)
      ? O.some(error)
      : P.hasProperty(error, "message") && P.isString(error.message)
        ? O.some(error.message)
        : O.none()
  )
