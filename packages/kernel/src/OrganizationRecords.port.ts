/**
 * The model keys an organization owns, including released claims and imports removed from the list.
 * Personal sign-in accounts and username claims never belong to this list.
 * decision: 2026-12-23-keep-a-list-per-organization
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { OrganizationId, UserId } from "./Ids.id.ts"
import type { StorageUnavailable } from "./Storage.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * An aggregate whose instances belong to organizations
 *
 * @see {@link OwnedAggregate.Encoded} for the stored names
 * @category models
 */
export const OwnedAggregate = LiteralKit([
  "Row",
  "Group",
  "Upload",
  "Item",
  "Import",
  "WorkItem",
  "Allowance",
  "MemberAccount",
  "Member",
  "Organization"
]).pipe($I.annotate("OwnedAggregate", { description: "An aggregate whose instances belong to organizations" }))
export type OwnedAggregate = typeof OwnedAggregate.Type
export declare namespace OwnedAggregate {
  /**
   * The names used by the four models.
   *
   * @see {@link OwnedAggregate} for the order in which to remove them
   * @category models
   */
  export type Encoded =
    | "Row"
    | "Group"
    | "Upload"
    | "Item"
    | "Import"
    | "WorkItem"
    | "Allowance"
    | "MemberAccount"
    | "Member"
    | "Organization"
}

/**
 * An organization's claim on a model instance
 *
 * @see {@link OrganizationRecordKey.Encoded} for the stored columns
 * @category models
 */
export class OrganizationRecordKey extends S.Opaque<OrganizationRecordKey, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Owner established by the model's history" })),
    aggregate: OwnedAggregate.pipe(S.annotateKey({ description: "The aggregate to rewrite" })),
    instance: S.NonEmptyString.pipe(S.annotateKey({ description: "The key the aggregate received" }))
  }).pipe($I.annotate("OrganizationRecordKey", { description: "An organization's claim on a model instance" }))
) {}
export declare namespace OrganizationRecordKey {
  /**
   * The owner and full instance address.
   *
   * @see {@link OrganizationRecordKey} for the decoded key
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly aggregate: OwnedAggregate.Encoded
    readonly instance: string
  }
}

/**
 * An operator's confirmation of one organization's departure
 *
 * @see {@link DepartureRequest.Encoded} for both required fields
 * @category models
 */
export class DepartureRequest extends S.Opaque<DepartureRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the operator selected" })),
    slug: S.NonEmptyString.pipe(S.annotateKey({ description: "The slug typed to confirm deletion" }))
  }).pipe(
    $I.annotate("DepartureRequest", { description: "An operator's confirmation of one organization's departure" })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeJsonEffect = S.encodeEffect(S.fromJsonString(this))
}
export declare namespace DepartureRequest {
  /**
   * The selected organization and typed confirmation.
   *
   * @see {@link DepartureRequest} for the decoded request
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly slug: string
  }
}

/**
 * Progress or refusal during organization removal
 *
 * @see {@link DepartureStatus.Encoded} for the reasons and optional stream
 * @category models
 */
export class DepartureStatus extends S.Opaque<DepartureStatus, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: S.Literals([
      "More",
      "BusyWriter",
      "BusyRemoval",
      "RetainedCopy",
      "WrongSlug",
      "Missing",
      "AlreadyRemoved",
      "StillSettling"
    ]).pipe(S.annotateKey({ description: "Why there is no new final report" })),
    stream: S.optionalKey(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The unresolved decision address, only when settlement is pending" })
    )
  }).pipe($I.annotate("DepartureStatus", { description: "Progress or refusal during organization removal" }))
) {
  static readonly decodeJsonEffect = S.decodeEffect(S.fromJsonString(this))
}
export declare namespace DepartureStatus {
  /** Wire form of a progress or refusal answer.
   * @see {@link DepartureStatus} for the decoded reply
   * @category models
   */
  export interface Encoded {
    readonly reason:
      | "More"
      | "BusyWriter"
      | "BusyRemoval"
      | "RetainedCopy"
      | "WrongSlug"
      | "Missing"
      | "AlreadyRemoved"
      | "StillSettling"
    readonly stream?: string
  }
}

/**
 * Unassigned records retained during departure
 *
 * @see {@link DepartureReport.Encoded} for both totals
 * @category models
 */
export class DepartureReport extends S.Opaque<DepartureReport, { readonly brand: unique symbol }>()(
  S.Struct({
    abandoned: S.Natural.pipe(S.annotateKey({ description: "Abandoned writer tickets at admission close" })),
    unresolved: S.Natural.pipe(S.annotateKey({ description: "Historical addresses without a verified owner" })),
    unreadableKeys: S.Natural.pipe(S.annotateKey({ description: "Personal keys with missing or unreadable ownership" }))
  }).pipe($I.annotate("DepartureReport", { description: "Unassigned records retained during departure" }))
) {
  static readonly decodeJsonEffect = S.decodeEffect(S.fromJsonString(this))
}
export declare namespace DepartureReport {
  /**
   * The totals sent to the operator.
   *
   * @see {@link DepartureReport} for the decoded reply
   * @category models
   */
  export interface Encoded {
    readonly abandoned: number
    readonly unresolved: number
    readonly unreadableKeys: number
  }
}

/**
 * Partition for historical events that do not establish an owner. No OrganizationId contains a slash.
 * Count these events separately so a departure can report them without guessing a tenant.
 *
 * @category constants
 */
export const unknownOwner = "/unresolved"

/** Key each address separately so revising one never refolds the other rows of its import.
 * Always supply keyOf. Only the scanner's ready pass guarantees that the view applied history.
 * @category getters
 */
export const directoryKey = ({
  owner,
  source
}: {
  readonly owner: string
  readonly source: { readonly aggregate: string; readonly id: string }
}): string => `${recordPartition(owner)}|${source.aggregate}|${source.id}`

/**
 * One address from the ownership history
 *
 * @see {@link HistoricalAddress.Encoded} for the verified owner or unassigned partition
 * @category models
 */
export class HistoricalAddress extends S.Opaque<HistoricalAddress, { readonly brand: unique symbol }>()(
  S.Struct({
    ...OrganizationRecordKey.fields,
    organizationId: S.Union([OrganizationId, S.Literal(unknownOwner)]).pipe(
      S.annotateKey({ description: "Verified tenant or the unassigned partition" })
    )
  }).pipe($I.annotate("HistoricalAddress", { description: "One address from the ownership history" }))
) {}
export declare namespace HistoricalAddress {
  /** The verified address or a row that cannot be attributed to any organization.
   * @see {@link HistoricalAddress} for the decoded address
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded | "/unresolved"
    readonly aggregate: OwnedAggregate.Encoded
    readonly instance: string
  }
}

/**
 * An active writer can finish before departure. Once closed, only an exact retry of the departure is admitted.
 *
 * @see {@link OrganizationRecords} for the shared store
 * @category services
 */
export interface OrganizationRecordsShape {
  /** Record history, including on replay. Conflicting ownership must fail. */
  readonly unresolved: Effect.Effect<number, StorageUnavailable>
  readonly remember: (
    keys: ReadonlyArray<HistoricalAddress | OrganizationRecordKey>
  ) => Effect.Effect<void, StorageUnavailable>
  /** Run a write only while the organization exists and is open. None means the write was refused. */
  readonly write: <A, E, R>(input: {
    readonly organizationId: OrganizationId
    /** Only a verified founding may precede the organization's first projected row. */
    readonly founding?: boolean
    readonly reads?: ReadonlyArray<string>
    /** Keep the tentative streams if these committed addresses cannot be recorded. */
    readonly addresses?: (result: A) => ReadonlyArray<OrganizationRecordKey>
    readonly run: Effect.Effect<A, E, R>
  }) => Effect.Effect<O.Option<A>, E | StorageUnavailable, R>
  /** Close atomically against writer admission, or return false on a missing organization, wrong slug or active write. */
  readonly close: (request: DepartureRequest) => Effect.Effect<boolean, StorageUnavailable>
  /** Check an exact retry, including after the trial store has committed its part. */
  readonly closed: (request: DepartureRequest) => Effect.Effect<boolean, StorageUnavailable>
  /** Read tentative addresses only under a departure claim. They confer no ownership. */
  readonly pending: (input: {
    readonly request: DepartureRequest
    readonly holder: string
  }) => Effect.Effect<ReadonlyArray<string>, StorageUnavailable>
  readonly settled: (input: {
    readonly request: DepartureRequest
    readonly holder: string
    readonly stream: string
  }) => Effect.Effect<void, StorageUnavailable>
  readonly reason: (request: DepartureRequest) => Effect.Effect<DepartureStatus, StorageUnavailable>
  /** Read a bounded page from the closed list. A failed page stays available on retry. */
  readonly page: (input: {
    readonly request: DepartureRequest
    readonly aggregate?: OwnedAggregate
    readonly pass?: number
  }) => Effect.Effect<ReadonlyArray<OrganizationRecordKey>, StorageUnavailable>
  /** Remove only the acknowledged instance, after the owning model has confirmed the rewrite. */
  readonly acknowledge: (input: {
    readonly request: DepartureRequest
    readonly key: OrganizationRecordKey
    readonly pass?: number
    readonly holder?: string
  }) => Effect.Effect<void, StorageUnavailable>
}

/**
 * The model host admits every item of a saga piece before its first send.
 *
 * @category services
 */
export interface ItemPieceWritesShape {
  readonly write: <A, E, R>(input: {
    readonly organizationId: OrganizationId
    readonly instances: ReadonlyArray<string>
    readonly run: Effect.Effect<A, E, R>
  }) => Effect.Effect<A, E | StorageUnavailable, R>
}

/**
 * One writer ticket for a bounded group of item sends.
 *
 * @category services
 */
export class ItemPieceWrites extends Context.Service<ItemPieceWrites, ItemPieceWritesShape>()(
  $I.id("ItemPieceWrites")
) {}

/**
 * The shared ownership list and write gate on the model host.
 *
 * @category services
 */
export class OrganizationRecords extends Context.Service<OrganizationRecords, OrganizationRecordsShape>()(
  $I.id("OrganizationRecords")
) {}

/**
 * Partition a historical address only when its owner and its instance agree.
 *
 * @category getters
 */
export const recordPartition = (owner: string): string => (OrganizationId.is(owner) ? owner : unknownOwner)

/**
 * An address with an organization prefix must agree with the event.
 *
 * @category getters
 */
export const prefixedPartition = ({ owner, instance }: { readonly owner: string; readonly instance: string }): string =>
  Str.startsWith(instance, `${owner}/`) ? recordPartition(owner) : unknownOwner

const isUserId = S.is(UserId)

/**
 * Read an account claim's organization from the aggregate's two-part key. A released claim no longer
 * has an owner on its state and the current directory no longer names the account.
 *
 * @category getters
 */
export const claimPartition = (instance: string): string => {
  const parts = Str.split(instance, "/")
  return parts.length === 2 && isUserId(A.lastNonEmpty(parts)) ? recordPartition(A.headNonEmpty(parts)) : unknownOwner
}

/**
 * Keep the ticket around one scheduled operation, including any nested sends. Admission
 * is optional on hosts without departure. A closed organization contributes no result.
 * @category combinators
 */
export const scheduledWrite = <Value, E, R>({
  organizationId,
  run,
  records
}: {
  readonly organizationId: string
  readonly run: Effect.Effect<Value, E, R>
  readonly records: Pick<OrganizationRecordsShape, "write"> | undefined
}): Effect.Effect<O.Option<Value>, E | StorageUnavailable, R> => {
  const gate = O.fromUndefinedOr(records)
  if (O.isNone(gate)) return Effect.asSome(run)
  return gate.value
    .write({ organizationId: OrganizationId.make(organizationId), run })
    .pipe(
      Effect.tap((answer) =>
        O.isNone(answer)
          ? Effect.logWarning("Skipped scheduled work for a closed or missing organization")
          : Effect.void
      )
    )
}
