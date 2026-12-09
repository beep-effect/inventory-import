/**
 * The sentence an approval page shows when a read or a choice fails.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type * as React from "react"

/**
 * The failure's own sentence, or the page's fallback when it gave none.
 *
 * @category formatting
 */
export const failureLine = (failure: {
  readonly error: O.Option<string>
  readonly fallback: string
}): React.ReactNode => (
  <p className="text-sm text-destructive">
    {O.match(failure.error, {
      onNone: () => failure.fallback,
      onSome: (sentence) => <>{sentence}</>
    })}
  </p>
)
