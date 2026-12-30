/**
 * The choices an open import will no longer take: how one is written into the import's state, and how it is found there.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../../internal/identity.ts"

/**
 * The choices withdrawn in one opening of an import, each member's own, as one text
 *
 * **Details**
 *
 * Every choice is framed by {@link actToken} and added after the ones before it. The empty text holds none.
 *
 * @see {@link isWithdrawn} for whether it holds one choice
 * @see {@link WithdrawnActs.Encoded} for the withdrawn choices supplied as a string
 * @category models
 */
export const WithdrawnActs = S.String.pipe(
  $I.annotate("WithdrawnActs", {
    description: "The choices withdrawn in one opening of an import, each member's own, as one text"
  })
)
export type WithdrawnActs = typeof WithdrawnActs.Type
export declare namespace WithdrawnActs {
  /**
   * The `WithdrawnActs` shape as it is encoded.
   *
   * @see {@link WithdrawnActs} for the schema of the withdrawn choices supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Whose choice it is, and the step its sender gave it. Two members may use one step: only both together name a choice.
 *
 * @category models
 */
export type ActOfMember = { readonly by: string; readonly step: string }

/**
 * Frame a member's step, so that no other member's step and no longer one can be read in its place.
 *
 * **Example** (One member's step)
 *
 * ```ts
 * import { actToken } from "@inventory/catalog-domain/Import/values/WithdrawnActs.value"
 *
 * actToken({ by: "ana", step: "s-1" }) // => "|act:ana/s-1|"
 * ```
 *
 * @category converting
 */
export const actToken = (act: ActOfMember): string => `|act:${act.by}/${act.step}|`

/**
 * Whether the text of withdrawn choices holds this one, of this member.
 *
 * **Example** (Another member's same step is not withdrawn)
 *
 * ```ts
 * import { actToken, isWithdrawn } from "@inventory/catalog-domain/Import/values/WithdrawnActs.value"
 *
 * const withdrawn = actToken({ by: "ana", step: "s-1" })
 *
 * isWithdrawn({ withdrawn, act: { by: "ana", step: "s-1" } }) // => true
 * isWithdrawn({ withdrawn, act: { by: "ben", step: "s-1" } }) // => false
 * isWithdrawn({ withdrawn, act: { by: "ana", step: "s-10" } }) // => false
 * ```
 *
 * @category predicates
 */
export const isWithdrawn = (asked: { readonly withdrawn: WithdrawnActs; readonly act: ActOfMember }): boolean =>
  Str.includes(actToken(asked.act))(asked.withdrawn)
