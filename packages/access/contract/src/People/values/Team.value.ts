/**
 * A team: a named group of one organization's members. It does not change who may see or change items and imports.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MemberId } from "@inventory/kernel/Ids"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * The team's id
 *
 * **Details**
 *
 * Like {@link MemberId}, a team id contains 1 to 64 ASCII letters, digits, underscores or hyphens.
 *
 * @see {@link TeamId.Encoded} for the identifier before branding
 * @category models
 */
export const TeamId = S.String.check(S.isPattern(/^[A-Za-z0-9_-]{1,64}$/)).pipe(
  S.brand("TeamId"),
  $I.annotate("TeamId", { description: "The team's id" })
)

export type TeamId = typeof TeamId.Type

export declare namespace TeamId {
  /**
   * The team id as text.
   *
   * @see {@link TeamId} for the schema that checks a team identifier's length and characters
   * @category models
   */
  export type Encoded = string
}

/**
 * A named group of this organization's members. It does not change who may see or change items.
 *
 * **Details**
 *
 * The {@link TeamId} identifies the team independently of its name and member list.
 *
 * @see {@link Team.Encoded} for the team and member identifiers returned to the People page
 * @category models
 */
export class Team extends S.Opaque<Team, { readonly brand: unique symbol }>()(
  S.Struct({
    id: TeamId.pipe(S.annotateKey({ description: "The team's id", examples: [TeamId.make("team_floor")] })),
    name: DisplayName.pipe(S.annotateKey({ description: "The team's name", examples: ["Floor"] })),
    members: S.Array(
      MemberId.pipe(S.annotateKey({ description: "One member of this organization who is in the team" }))
    ).pipe(S.annotateKey({ description: "The members in the team" }))
  }).pipe(
    $I.annotate("Team", {
      description: "A named group of this organization's members. It does not change who may see or change items."
    })
  )
) {}

export declare namespace Team {
  /**
   * A team as the People page reads it.
   *
   * @see {@link Team} for the schema that reads a team and its membership
   * @category models
   */
  export interface Encoded {
    readonly id: TeamId.Encoded
    readonly name: DisplayName.Encoded
    readonly members: ReadonlyArray<MemberId.Encoded>
  }
}
