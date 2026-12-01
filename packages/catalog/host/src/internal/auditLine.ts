/**
 * One line of the audit trail, as a statement a store puts in its batch: the catalog's own copy of the insert the
 * access host has (a host may not import another host). The one thing not to break: it is always run in the same
 * batch as the write it records, so a line never says something that did not happen. The one exception is the line
 * of a confirm or take-back that died (`importFailed.ts`), written after it, only while nothing it sent is stored.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as SqlClient from "effect/sql/SqlClient"

import { D1, NoRows } from "@beep/d1/D1"
import { D1Instant } from "@beep/d1/D1Instant"

import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId, TraceId } from "@inventory/kernel/Ids"

/** One audit line as the activity table holds it. */
export class Line extends S.Opaque<Line, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ActivityId,
    org: OrganizationId,
    actor: MemberId,
    name: S.String,
    action: S.String,
    detail: S.String,
    agent: S.OptionFromNullOr(S.String),
    reference: S.OptionFromNullOr(TraceId),
    at: D1Instant
  }).annotate({ description: "One audit line as the activity table holds it" })
) {}
/** `Line` as the statement sends it. */
export declare namespace Line {
  export interface Encoded {
    readonly id: ActivityId.Encoded
    readonly org: OrganizationId.Encoded
    readonly actor: MemberId.Encoded
    readonly name: string
    readonly action: string
    readonly detail: string
    readonly agent: string | null
    readonly reference: TraceId.Encoded | null
    readonly at: D1Instant.Encoded
  }
}

/** The audit line's columns, from the `Activity` a handler made. */
const lineOf = (activity: Activity): Line =>
  Line.make(
    {
      id: activity.id,
      org: activity.organizationId,
      actor: activity.actorId,
      name: activity.actorName,
      action: activity.action,
      detail: activity.detail,
      agent: activity.agent,
      reference: activity.reference,
      at: activity.createdAt
    },
    { disableChecks: true }
  )

/** The `Activity` an audit line records: its columns under the record's own names. */
const activityOf = (line: Line): Activity =>
  Activity.make({
    id: line.id,
    organizationId: line.org,
    actorId: line.actor,
    actorName: line.name,
    action: line.action,
    detail: line.detail,
    agent: line.agent,
    reference: line.reference,
    createdAt: line.at
  })

/**
 * An `Activity` as the activity table holds it: the statement takes the record a handler made and writes its columns,
 * with no hand mapping at the caller.
 */
export const ActivityLine = Line.pipe(
  S.decodeTo(S.toType(Activity), SchemaTransformation.transform({ decode: activityOf, encode: lineOf })),
  S.annotate({ identifier: "ActivityLine", description: "An activity as the activity table holds it" })
)

/** The decoded value of `ActivityLine`. */
export type ActivityLine = typeof ActivityLine.Type

/** `ActivityLine` as the statement sends it. */
export declare namespace ActivityLine {
  export type Encoded = Line.Encoded
}

/** The insert of one audit line. */
export const auditLine = (sql: SqlClient.SqlClient) =>
  D1.statement({
    Request: ActivityLine,
    Result: NoRows,
    execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt, agent,
        reference)
      VALUES (${r.id}, ${r.org}, ${r.actor}, ${r.name}, ${r.action}, ${r.detail}, ${r.at}, ${r.agent}, ${r.reference})`
  })
