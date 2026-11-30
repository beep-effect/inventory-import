/**
 * The audit trail of one organization, as the Activity page reads it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Activity } from "@inventory/kernel/Activity"
import type { ActivityId, MemberId, OrganizationId, TraceId } from "@inventory/kernel/Ids"
import type { DisplayName } from "@inventory/kernel/Text"

import { $AccessContractId } from "../internal/identity.ts"

const $I = $AccessContractId.create("Activity/AuditTrail")

/**
 * The organization's audit trail: at most its newest 500 lines, newest first.
 *
 * @category schemas
 */
export const AuditTrail = S.Array(Activity.json.annotateKey({ description: "One recorded action in the organization" }))
  .check(S.isMaxLength(500))
  .pipe($I.annoteSchema("AuditTrail", { description: "The organization's audit trail, newest first" }))

/**
 * The decoded value of `AuditTrail`.
 *
 * @category models
 */
export type AuditTrail = typeof AuditTrail.Type
/** The encoded value of `AuditTrail`, written out: each line as the kernel's `Activity.json` writes it. */
export declare namespace AuditTrail {
  export type Encoded = ReadonlyArray<{
    readonly id: ActivityId.Encoded
    readonly organizationId: OrganizationId.Encoded
    readonly actorId: MemberId.Encoded
    readonly actorName: DisplayName.Encoded
    readonly action: string
    readonly detail: string
    readonly agent?: DisplayName.Encoded | null
    readonly reference?: TraceId.Encoded | null
    readonly createdAt: string
  }>
}
