/**
 * A value our own code made, or our own tables hold, that its own Schema refuses: right code rules it out, so it is a
 * defect named at its place with the kernel's `Invariant`, never `Effect.orDie`. The domain's twin of catalog-host's,
 * which cannot import it.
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
 * **Details**
 *
 * `S.encodeEffect(StringList)(patterns).pipe(ownValue("ItemStore.page: the search patterns did not encode"))`
 *
 * **Example** (Reporting an encoding defect for an invalid confirm row)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Exit from "effect/Exit"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 *
 * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
 * import { ConfirmPictureRow, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
 * import { Invariant } from "@inventory/kernel/Invariant"
 *
 * const row = ConfirmPictureRow.cases.Cannot.make({
 *   row: RowId.make("invalid", { disableChecks: true }), sku: "BLT-8", name: "Bolt",
 *   update: false, item: O.none() as O.None<never>, compared: O.none(), reasons: [], leftOutFor: O.none()
 * }, { disableChecks: true })
 * const failed = await Effect.runPromiseExit(digestOf([row]))
 * const defect = Exit.findDefect(failed)
 *
 * Result.isSuccess(defect) && S.is(Invariant)(defect.success) && defect.success.message
 * // => "Confirm.digestOf: the confirm picture could not be encoded"
 * ```
 *
 * @category combinators
 */
export const ownValue =
  (message: string) =>
  <A, R>(effect: Effect.Effect<A, S.SchemaError | SchemaIssue.Issue, R>): Effect.Effect<A, never, R> =>
    Effect.catch(effect, () => Effect.die(Invariant.make({ message })))
