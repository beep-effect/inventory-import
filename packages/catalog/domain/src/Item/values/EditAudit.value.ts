/**
 * An edit carries this even when the editor acts in person. Only older events omit it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { OperatorField } from "../../Actor/Actor.context.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The operator, if any, on an edit whose Activity line belongs to the projection
 *
 * @see {@link EditAudit.Encoded} for the event representation
 * @category models
 */
export class EditAudit extends S.Opaque<EditAudit, { readonly brand: unique symbol }>()(
  S.Struct({ operator: OperatorField }).pipe(
    $I.annotate("EditAudit", {
      description: "The operator, if any, on an edit whose Activity line belongs to the projection"
    })
  )
) {}

export declare namespace EditAudit {
  /**
   * An empty object when the editor acted in person.
   *
   * @see {@link EditAudit} for the decoded attribution
   * @category models
   */
  export interface Encoded {
    readonly operator?: string
  }
}
