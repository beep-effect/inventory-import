/**
 * The external system that posts import notices to an organization's team channel.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"

/**
 * The team channel could not be reached
 *
 * **Details**
 *
 * The failure is safe to report during a retry and carries no provider payload.
 *
 * @see {@link TeamChannel} for the operation that can fail
 * @see {@link TeamChannelUnavailable.Encoded} for what a caller supplies: the tag alone
 * @category errors
 */
export class TeamChannelUnavailable extends S.TaggedError<TeamChannelUnavailable, { readonly brand: unique symbol }>(
  $I.id("TeamChannelUnavailable")
)("TeamChannelUnavailable", {}, { description: "The team channel could not be reached" }) {}

export declare namespace TeamChannelUnavailable {
  /**
   * The `TeamChannelUnavailable` failure as it is encoded.
   *
   * @see {@link TeamChannelUnavailable} for the failure the schema reads this tag into
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TeamChannelUnavailable"
  }
}

/**
 * The organization's team channel for import notices
 *
 * **Details**
 *
 * The key identifies one committed event across retries. The text contains a display name and import counts.
 *
 * @see {@link TeamChannelUnavailable} for the delivery failure
 * @category models
 */
export class TeamChannel extends Domain.ExternalSystem(
  "TeamChannel",
  {
    post: {
      args: {
        organizationId: OrganizationId,
        text: S.String.pipe(S.annotateKey({ description: "The notice to post as plain text" })),
        key: S.NonEmptyString.pipe(S.annotateKey({ description: "The committed event's delivery key" }))
      },
      success: {
        posted: S.Literals(["Posted", "NoChannel", "Off"]).pipe(
          S.annotateKey({ description: "Whether the notice was posted or why delivery was disabled" })
        )
      },
      error: TeamChannelUnavailable
    }
  },
  $I.named("TeamChannel", { description: "The organization's team channel for import notices" })
) {}
