/**
 * The sentence an approval page shows when a read or a choice fails.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

/**
 * What {@link FailureLine} takes: the failure's own sentence, when it gave one, and the page's sentence otherwise.
 *
 * @category models
 */
export type FailureLineProps = { readonly error: O.Option<string>; readonly fallback: string }

/**
 * The failure's own sentence, or the page's fallback when it gave none.
 *
 * @category constructors
 */
export function FailureLine({ error, fallback }: FailureLineProps) {
  return (
    <p className="text-sm text-destructive">
      {O.match(error, {
        onNone: () => fallback,
        onSome: (sentence) => <>{sentence}</>
      })}
    </p>
  )
}
