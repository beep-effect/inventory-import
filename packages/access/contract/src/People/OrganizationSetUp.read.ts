/**
 * Whether an operator has set up the signed-in member's organization.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Whether the organization is set up, so its people can be changed
 *
 * **Details**
 *
 * An organization that is not set up can be read as ever. Adding a person, changing a role and removing a person are
 * refused until an operator has set it up.
 *
 * @see {@link OrganizationSetUp.Encoded} for the site response.
 * @category models
 */
export const OrganizationSetUp = S.TaggedUnion({ SetUp: {}, NotSetUp: {} }).pipe(
  $I.annotate("OrganizationSetUp", { description: "Whether the organization is set up, so its people can be changed" })
)

export type OrganizationSetUp = typeof OrganizationSetUp.Type

export declare namespace OrganizationSetUp {
  /**
   * The answer on the wire.
   *
   * @see {@link OrganizationSetUp} for the decoded cases.
   * @category models
   */
  export type Encoded = { readonly _tag: "SetUp" } | { readonly _tag: "NotSetUp" }
}
