/**
 * Every event an organization folds, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Role } from "@inventory/kernel/Role"

import { $I } from "../../internal/identity.ts"
import * as JoinCounted from "./JoinCounted.event.ts"
import * as LeaveCounted from "./LeaveCounted.event.ts"
import * as OrganizationFounded from "./OrganizationFounded.event.ts"
import * as RoleChangeCounted from "./RoleChangeCounted.event.ts"

/**
 * An event an organization folds, its founding or a change of its people that a decision counted on it
 *
 * **Details**
 *
 * The cases are told by `_tag`. Each carries enough to write the organization's people to a store from these events
 * alone: the founder and their account, the account that joined, the role before and after, the role a removed
 * member held.
 *
 * **Example** (Telling the founding from a change of people)
 *
 * ```ts
 * import { MemberId, UserId } from "@inventory/kernel/Ids"
 * import * as JoinCounted from "@inventory/access-domain/Organization/events/JoinCounted.event"
 * import * as OrganizationFounded from "@inventory/access-domain/Organization/events/OrganizationFounded.event"
 *
 * const joined = JoinCounted.Event.make({
 *   memberId: MemberId.make("m2"),
 *   userId: UserId.make("u2"),
 *   role: "editor",
 *   by: MemberId.make("m1")
 * })
 *
 * JoinCounted.Event.is(joined) // => true
 * OrganizationFounded.Event.is(joined) // => false
 * ```
 *
 * @see {@link OrganizationEvent.Encoded} for the payloads recorded for founding and membership changes
 * @category models
 */
export const OrganizationEvent = S.Union([
  OrganizationFounded.Event,
  JoinCounted.Event,
  RoleChangeCounted.Event,
  LeaveCounted.Event
]).pipe(
  $I.annotate("OrganizationEvent", {
    description: "An event an organization folds, its founding or a change of its people that a decision counted on it"
  }),
  S.toTaggedUnion("_tag")
)
export type OrganizationEvent = typeof OrganizationEvent.Type
export declare namespace OrganizationEvent {
  /**
   * The `OrganizationEvent` shape as it is encoded.
   *
   * @see {@link OrganizationEvent} for the schema that identifies the events an organization folds
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "OrganizationFounded"
        readonly name: string
        readonly founder: string
        readonly account: string
        readonly by: string
      }
    | {
        readonly _tag: "JoinCounted"
        readonly memberId: string
        readonly userId: string
        readonly role: Role.Encoded
        readonly by: string
      }
    | {
        readonly _tag: "RoleChangeCounted"
        readonly memberId: string
        readonly from: Role.Encoded
        readonly to: Role.Encoded
        readonly by: string
      }
    | {
        readonly _tag: "LeaveCounted"
        readonly memberId: string
        readonly role: Role.Encoded
        readonly by: string
      }
}
