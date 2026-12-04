/**
 * A failure inside a saga's step, where no person waits and whose block takes no failure (an Activity with no error
 * Schema fails with `never`): the step's plan rules it out, or the step is tried again, so it is a defect named at its
 * place with the kernel's `Invariant`, saying the step and the failure's tag, never `Effect.orDie`. The runtime does
 * with it what it did before it was named.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { Invariant } from "@inventory/kernel/Invariant"

/**
 * Dies with `Invariant` on any tagged failure of the step: "`step`: `tag`, `why`".
 *
 * **Details**
 *
 * `items.send(command).pipe(stepDefect({ step: "CreateItems.sendRow", why: "refused for a planned row" }))`
 *
 * **Example** (Keep the step and the refusal tag in its defect)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Exit from "effect/Exit"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { ItemNotFound } from "@inventory/catalog-domain/Item/Item.rejection"
 * import { Invariant } from "@inventory/kernel/Invariant"
 * import { stepDefect } from "./stepDefect.ts"
 *
 * const refused = Effect.fail(ItemNotFound.make({}))
 * const failed = refused.pipe(stepDefect({ step: "CreateItems.sendRow", why: "refused for a planned row" }))
 * const defect = failed.pipe(Effect.runSyncExit, Exit.findDefect)
 *
 * Result.isSuccess(defect) && S.is(Invariant)(defect.success) && defect.success.message
 * // => "CreateItems.sendRow: ItemNotFound, refused for a planned row"
 * ```
 *
 * @category combinators
 */
export const stepDefect =
  ({ step, why }: { readonly step: string; readonly why: string }) =>
  <A, E extends { readonly _tag: string }, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, never, R> =>
    Effect.catch(effect, (failed) => Effect.die(Invariant.make({ message: `${step}: ${failed._tag}, ${why}` })))
