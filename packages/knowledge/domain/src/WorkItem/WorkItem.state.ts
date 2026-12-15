/**
 * A step keeps its publication history even after withdrawal.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { OrganizationId } from "@inventory/kernel/Ids"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { $I } from "../internal/identity.ts"
import { Proposal } from "./values/Proposal.value.ts"
import { Version } from "./values/Version.value.ts"
import { Withdrawal } from "./values/Withdrawal.value.ts"

const shared = {
  head: Revision.annotateKey({ description: "Revision after the latest ruling that moved the head." }).pipe(
    S.withConstructorDefault(Effect.succeed(Revision.make(0)))
  ),
  pending: S.HashMap(ProposalId, Proposal)
    .annotateKey({ description: "Proposals awaiting review." })
    .pipe(S.withConstructorDefault(Effect.succeed(HashMap.empty<ProposalId, Proposal>()))),
  ruled: S.HashSet(ProposalId)
    .annotateKey({ description: "Proposal identifiers already settled." })
    .pipe(S.withConstructorDefault(Effect.succeed(HashSet.empty<ProposalId>()))),
  lastRecordedAt: S.DateTimeUtcFromString.annotateKey({ description: "Last recorded time for this instance." }).pipe(
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeed(O.none()))
  )
}
const recorded = {
  ...shared,
  organizationId: OrganizationId.annotateKey({ description: "Organization owning the step." }),
  item: WorkItemRef.annotateKey({ description: "Step identified by the first submission." }),
  versions: S.NonEmptyArray(Version.annotateKey({ description: "One accepted version." })).annotateKey({
    description: "Versions in publication order."
  })
}

interface ReviewFields {
  readonly head: Revision.Encoded
  readonly pending: HashMap.HashMap<ProposalId.Encoded, Proposal.Encoded>
  readonly ruled: HashSet.HashSet<ProposalId.Encoded>
  readonly lastRecordedAt?: string
}
interface RecordedFields extends ReviewFields {
  readonly organizationId: OrganizationId.Encoded
  readonly item: WorkItemRef.Encoded
  readonly versions: readonly [Version.Encoded, ...Version.Encoded[]]
}

/**
 * The first submission supplies the key before any ruling has published a version.
 *
 * @category models
 */
export class Unpublished extends S.Opaque<Unpublished, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Unpublished"),
    ...shared,
    organizationId: recorded.organizationId.pipe(
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeed(O.none()))
    ),
    item: recorded.item.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeed(O.none())))
  }).pipe($I.annotate("Unpublished", { description: "No version accepted yet." }))
) {}
export declare namespace Unpublished {
  /** An unpublished step before or after its first proposal.
   * @category models
   */
  export interface Encoded extends ReviewFields {
    readonly status: "Unpublished"
    readonly organizationId?: OrganizationId.Encoded
    readonly item?: WorkItemRef.Encoded
  }
}

/**
 * At least one proposal has been accepted.
 *
 * @category models
 */
export class Published extends S.Opaque<Published, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Published"),
    ...recorded
  }).pipe($I.annotate("Published", { description: "A step with accepted history." }))
) {}
export declare namespace Published {
  /** A step with an accepted version.
   * @category models
   */
  export interface Encoded extends RecordedFields {
    readonly status: "Published"
  }
}

/**
 * The history remains available to reviewers after the final ruling.
 *
 * @category models
 */
export class Withdrawn extends S.Opaque<Withdrawn, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Withdrawn"),
    ...recorded,
    withdrawal: Withdrawal.annotateKey({ description: "Final ruling that closed the step." })
  }).pipe($I.annotate("Withdrawn", { description: "No later command can change this step." }))
) {}
export declare namespace Withdrawn {
  /** A closed step with its withdrawal.
   * @category models
   */
  export interface Encoded extends RecordedFields {
    readonly status: "Withdrawn"
    readonly withdrawal: Withdrawal.Encoded
  }
}

/**
 * The review and publication state of one step in one organization.
 *
 * @category models
 */
export const WorkItemState = LiteralKit(["Unpublished", "Published", "Withdrawn"])
  .mapMembers(() => Tuple.make(Unpublished, Published, Withdrawn))
  .pipe(
    S.toTaggedUnion("status"),
    $I.annotate("WorkItemState", { description: "One step throughout its publication history." })
  )
export type WorkItemState = typeof WorkItemState.Type
export declare namespace WorkItemState {
  /** All three states as stored.
   * @category models
   */
  export type Encoded = Unpublished.Encoded | Published.Encoded | Withdrawn.Encoded
}
