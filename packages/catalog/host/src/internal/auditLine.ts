/**
 * One line of the audit trail, as a statement a store puts in its batch: the catalog's own copy of the insert the
 * access host has (a host may not import another host). The one thing not to break: it is always run in the same
 * batch as the write it records, so a line never says something that did not happen. The one exception is the line
 * of a confirm or take-back that died (`importFailed.ts`), written after it, only while nothing it sent is stored.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as SqlClient from "effect/sql/SqlClient"

import { D1, NoRows } from "@beep/d1/D1"
import { D1Instant } from "@beep/d1/D1Instant"

import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { ActivityId, MemberId, OrganizationId, TraceId } from "@inventory/kernel/Ids"

import { $I } from "./identity.ts"

/**
 * One audit line as the activity table holds it
 *
 * @category models
 */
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
  }).pipe($I.annotate("Line", { description: "One audit line as the activity table holds it" }))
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
  Line.make({
    id: activity.id,
    org: activity.organizationId,
    actor: activity.actorId,
    name: activity.actorName,
    action: activity.action,
    detail: activity.detail,
    agent: activity.agent,
    reference: activity.reference,
    at: activity.createdAt
  })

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
 * An activity as the activity table holds it
 *
 * **Details**
 *
 * An `Activity` as the activity table holds it: the statement takes the record a handler made and writes its columns,
 * with no hand mapping at the caller.
 *
 * @category models
 */
export const ActivityLine = Line.pipe(
  S.decodeTo(S.toType(Activity), SchemaTransformation.transform({ decode: activityOf, encode: lineOf })),
  $I.annotate("ActivityLine", { description: "An activity as the activity table holds it" })
)

/** The decoded value of `ActivityLine`. */
export type ActivityLine = typeof ActivityLine.Type

/** `ActivityLine` as the statement sends it. */
export declare namespace ActivityLine {
  export type Encoded = Line.Encoded
}

/** The two original columns of a historical line, or the code of the fact recorded today. */
export const auditColumns = (entry: {
  readonly action: string
  readonly detail: string
  readonly fact: O.Option<ActivityFact>
}) =>
  O.match(entry.fact, {
    onNone: () => ({ action: entry.action, detail: entry.detail }),
    onSome: (fact) => ({ action: fact._tag, detail: "" })
  })

/** The insert of one audit line. */
export const auditLine = (sql: SqlClient.SqlClient) => {
  const insert = D1.statement({
    Request: S.Struct({
      line: ActivityLine,
      action: S.String,
      detail: S.String,
      fact: ActivityFact.pipe(S.fromJsonString, S.OptionFromNullOr)
    }),
    Result: NoRows,
    execute: ({
      line: r,
      action,
      detail,
      fact
    }) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt, agent,
        reference, fact)
      VALUES (${r.id}, ${r.org}, ${r.actor}, ${r.name}, ${action},
        ${detail}, ${r.at}, ${r.agent}, ${r.reference}, ${fact})`
  })
  return (entry: { readonly line: Activity; readonly fact: O.Option<ActivityFact> }) =>
    insert({ ...entry, ...auditColumns({ ...entry.line, fact: entry.fact }) })
}
