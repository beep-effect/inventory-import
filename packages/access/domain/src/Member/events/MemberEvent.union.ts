/**
 * The events a member records when joining, changing role or leaving.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Role } from "@inventory/kernel/Role"

import { $I } from "../../internal/identity.ts"
import * as MemberJoined from "./MemberJoined.event.ts"
import * as MemberRemoved from "./MemberRemoved.event.ts"
import * as RoleChanged from "./RoleChanged.event.ts"

/**
 * An event recorded on a member
 *
 * **Details**
 *
 * The union includes {@link MemberJoined.Event}, {@link RoleChanged.Event} and {@link MemberRemoved.Event}.
 * The access model searches these events to find a member whose role changed and one who was removed.
 *
 * **Example** (Recognize a removal)
 *
 * ```ts
 * import * as MemberRemoved from "@inventory/access-domain/Member/events/MemberRemoved.event"
 *
 * MemberRemoved.Event.is(MemberRemoved.Event.make({})) // => true
 * ```
 *
 * @see {@link MemberEvent.Encoded} for the tag and fields to supply for each kind of member event.
 *
 * @category models
 */
export const MemberEvent = S.Union([MemberJoined.Event, RoleChanged.Event, MemberRemoved.Event]).pipe(
  $I.annotate("MemberEvent", { description: "An event recorded on a member" }),
  S.toTaggedUnion("_tag")
)
export type MemberEvent = typeof MemberEvent.Type
export declare namespace MemberEvent {
  /**
   * The `MemberEvent` shape as it is encoded.
   *
   * @see {@link MemberEvent} for the schema that selects the event by its tag and decodes its fields.
   *
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "MemberJoined"
        readonly organizationId: string
        readonly memberId: string
        readonly userId: string
        readonly role: Role.Encoded
      }
    | { readonly _tag: "RoleChanged"; readonly role: Role.Encoded }
    | { readonly _tag: "MemberRemoved" }
}
