/**
 * The names a knowledge route gives a refusal the signing page can meet.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"

/**
 * The name a knowledge route gives a refusal of a pending-proposal read or a ruling.
 *
 * **Details**
 *
 * `KnowledgeRefused` is a check of the route (its reason says which); `NotPermitted` and `StorageUnavailable` are the
 * model's; the rest are why the model would not record the ruling.
 *
 * @see {@link RouteRefusalName.Encoded} for the refusal names a route's body carries.
 * @category models
 */
export const RouteRefusalName = LiteralKit([
  "KnowledgeRefused",
  "NotPermitted",
  "StorageUnavailable",
  "WorkItemWithdrawn",
  "HeadMoved",
  "NotSigned",
  "ProposalNotFound",
  "NotPending",
  "DigestChanged",
  "ProbeDoesNotHold"
]).pipe(
  $I.annotate("RouteRefusalName", {
    description: "The name a knowledge route gives a refusal of a pending-proposal read or a ruling."
  })
)
export type RouteRefusalName = typeof RouteRefusalName.Type

export declare namespace RouteRefusalName {
  /**
   * A refusal's name as the route's JSON body gives it.
   *
   * @see {@link RouteRefusalName} for the schema that reads a name into one of the closed list.
   * @category models
   */
  export type Encoded =
    | "KnowledgeRefused"
    | "NotPermitted"
    | "StorageUnavailable"
    | "WorkItemWithdrawn"
    | "HeadMoved"
    | "NotSigned"
    | "ProposalNotFound"
    | "NotPending"
    | "DigestChanged"
    | "ProbeDoesNotHold"
}
