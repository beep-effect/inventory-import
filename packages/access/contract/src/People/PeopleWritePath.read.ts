/**
 * The writer selected for the signed-in member's organization.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * The current writer of an organization's People changes
 *
 * @see {@link PeopleWritePath.Encoded} for the site response.
 * @category models
 */
export const PeopleWritePath = S.TaggedUnion({ Stored: {}, Model: {} }).pipe(
  $I.annotate("PeopleWritePath", { description: "The current writer of an organization's People changes" })
)

export type PeopleWritePath = typeof PeopleWritePath.Type

export declare namespace PeopleWritePath {
  /**
   * The site's writer selection on the wire.
   *
   * @see {@link PeopleWritePath} for the decoded cases.
   * @category models
   */
  export type Encoded = { readonly _tag: "Stored" } | { readonly _tag: "Model" }
}
