/**
 * A step keeps its publication history even after withdrawal.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { OrganizationId } from "@inventory/kernel/Ids"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { $I } from "../internal/identity.ts"
import { Proposal } from "./values/Proposal.value.ts"
import { Proposer } from "./values/Proposer.value.ts"
import { Version } from "./values/Version.value.ts"
import { Withdrawal } from "./values/Withdrawal.value.ts"

const shared = {
  challenges: S.Array(Proposer.cases.Recheck.annotateKey({ description: "One reported probe failure." }))
    .annotateKey({ description: "Challenges retained even after rejection." })
    .pipe(S.withConstructorDefault(Effect.succeed([]))),
  head: Revision.annotateKey({ description: "Revision after the latest ruling that moved the head." }).pipe(
    S.withConstructorDefault(Effect.succeed(Revision.make(0)))
  ),
  lastRecordedAt: S.DateTimeUtcFromString.annotateKey({ description: "Last recorded time for this instance." }).pipe(
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  )
}
const pending = S.HashMap(ProposalId, Proposal).annotateKey({ description: "Proposals awaiting review." })
const ruled = S.HashSet(ProposalId).annotateKey({ description: "Proposal identifiers already settled." })
const recorded = {
  pending: pending.pipe(S.withConstructorDefault(Effect.succeed(HashMap.empty<ProposalId, Proposal>()))),
  ruled: ruled.pipe(S.withConstructorDefault(Effect.succeed(HashSet.empty<ProposalId>()))),
  ...shared,
  organizationId: OrganizationId.annotateKey({ description: "Organization owning the step." }),
  item: WorkItemRef.annotateKey({ description: "Step identified by the first submission." }),
  versions: S.NonEmptyArray(Version.annotateKey({ description: "One accepted version." })).annotateKey({
    description: "Versions in publication order."
  })
}

interface ReviewFields {
  readonly challenges: ReadonlyArray<Proposer.Recheck.Encoded>
  readonly head: Revision.Encoded
  readonly lastRecordedAt?: string
}
interface RecordedFields extends ReviewFields {
  readonly pending: HashMap.HashMap<ProposalId.Encoded, Proposal.Encoded>
  readonly ruled: HashSet.HashSet<ProposalId.Encoded>
  readonly organizationId: OrganizationId.Encoded
  readonly item: WorkItemRef.Encoded
  readonly versions: readonly [Version.Encoded, ...ReadonlyArray<Version.Encoded>]
}

/**
 * No version accepted yet.
 *
 * @see {@link Unpublished.Encoded} for the review fields and optional step identity.
 * @category models
 */
export class Unpublished extends S.Opaque<Unpublished, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Unpublished"),
    ...shared,
    pending: pending.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    ruled: ruled.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    organizationId: recorded.organizationId.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    item: recorded.item.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))
  }).pipe($I.annotate("Unpublished", { description: "No version accepted yet." }))
) {}
export declare namespace Unpublished {
  /** An unpublished step before or after its first proposal.
   * @see {@link Unpublished} for reading a step before its first accepted version.
   * @category models
   */
  export interface Encoded extends ReviewFields {
    readonly status: "Unpublished"
    readonly pending?: HashMap.HashMap<ProposalId.Encoded, Proposal.Encoded>
    readonly ruled?: HashSet.HashSet<ProposalId.Encoded>
    readonly organizationId?: OrganizationId.Encoded
    readonly item?: WorkItemRef.Encoded
  }
}

/**
 * A step with accepted history.
 *
 * @see {@link Published.Encoded} for the step identity, review fields and versions.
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
   * @see {@link Published} for requiring at least one accepted version.
   * @category models
   */
  export interface Encoded extends RecordedFields {
    readonly status: "Published"
  }
}

/**
 * No later command can change this step.
 *
 * @see {@link Withdrawn.Encoded} for the version history and final ruling.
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
   * @see {@link Withdrawn} for checking the withdrawal alongside the accepted versions.
   * @category models
   */
  export interface Encoded extends RecordedFields {
    readonly status: "Withdrawn"
    readonly withdrawal: Withdrawal.Encoded
  }
}

/**
 * Publication status of a numbered step.
 *
 * @see {@link WorkItemStatus.Encoded} for the stored status names.
 * @category models
 */
export const WorkItemStatus = LiteralKit(["Unpublished", "Published", "Withdrawn"]).pipe(
  $I.annotate("WorkItemStatus", { description: "Publication status of a numbered step." })
)
export type WorkItemStatus = typeof WorkItemStatus.Type
export declare namespace WorkItemStatus {
  /**
   * The discriminator stored with the publication history.
   *
   * @see {@link WorkItemStatus} for the statuses that select a state schema.
   * @category models
   */
  export type Encoded = "Unpublished" | "Published" | "Withdrawn"
}

/**
 * One step throughout its publication history.
 *
 * @see {@link WorkItemState.Encoded} for the three stored publication states.
 * @category models
 */
export const WorkItemState = WorkItemStatus.mapMembers(() => Tuple.make(Unpublished, Published, Withdrawn)).pipe(
  S.toTaggedUnion("status"),
  $I.annotate("WorkItemState", { description: "One step throughout its publication history." })
)
export type WorkItemState = typeof WorkItemState.Type
export declare namespace WorkItemState {
  /** All three states as stored.
   * @see {@link WorkItemState} for selecting a state schema by its status.
   * @category models
   */
  export type Encoded = Unpublished.Encoded | Published.Encoded | Withdrawn.Encoded
}
