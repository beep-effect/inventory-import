/**
 * The mark a write of `MemberRows` leaves: its organization and its event's place, as the marker row of
 * `accessProjectionMarker` is keyed under the projection's name. The one thing not to break: a write is made once for
 * each mark.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { WritePlace } from "@inventory/kernel/EventPlace"
import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

/**
 * The mark a write of MemberRows leaves: its organization and its event's place
 *
 * **Details**
 *
 * D1 keeps it as a marker row keyed by the organization, the projection's name, and the event's stream and number;
 * the memory twin keeps it in a set. A write whose mark is kept writes nothing.
 *
 * @see {@link MemberRowsMark.Encoded} for the organization and place D1's marker row binds.
 *
 * @see {@link WritePlace} for the event's place it carries.
 *
 * @category models
 */
export class MemberRowsMark extends S.Opaque<MemberRowsMark, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the write is of" })),
    place: WritePlace
  }).pipe(
    $I.annotate("MemberRowsMark", {
      description: "The mark a write of MemberRows leaves: its organization and its event's place"
    })
  )
) {}
export declare namespace MemberRowsMark {
  /**
   * The `MemberRowsMark` shape as it is encoded.
   *
   * @see {@link MemberRowsMark} for the schema that reads this input.
   *
   * @see {@link WritePlace.Encoded} for the stream and sequence number supplied as the place.
   *
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly place: WritePlace.Encoded
  }
}
