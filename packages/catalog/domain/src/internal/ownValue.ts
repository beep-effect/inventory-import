/**
 * A value our own code made, or our own tables hold, that its own Schema refuses: right code rules it out, so it is a
 * defect named at its place with the kernel's `Invariant` (decision of 2026-12-01, "a defect is named at its place"),
 * never `Effect.orDie`. The domain's twin of catalog-host's, which cannot import it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"
import type * as SchemaIssue from "effect/SchemaIssue"

import { Invariant } from "@inventory/kernel/Invariant"

/**
 * Dies with `Invariant` when the Schema refuses the value, as a `SchemaError` (a decode or an encode) or as the bare
 * `SchemaIssue` a class's `makeEffect` fails with; the message says which value.
 *
 * @category combinators
 * @example S.encodeEffect(StringList)(patterns).pipe(ownValue("ItemStore.page: the search patterns did not encode"))
 */
export const ownValue =
  (message: string) =>
  <A, R>(effect: Effect.Effect<A, S.SchemaError | SchemaIssue.Issue, R>): Effect.Effect<A, never, R> =>
    Effect.catch(effect, () => Effect.die(Invariant.make({ message })))
