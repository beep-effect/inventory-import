/**
 * One line of the audit trail, as a statement a store puts in its batch: the catalog's own copy of the insert the
 * access host has (a host may not import another host). The one thing not to break: it is always run in the same
 * batch as the write it records, so a line never says something that did not happen. The one exception is the line
 * of a confirm or take-back that died (`importFailed.ts`), written after it, only while nothing it sent is stored.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import type { SQL } from "drizzle-orm"
import { sql } from "drizzle-orm"

import { NoRows } from "@beep/d1/D1"
import { D1Instant } from "@beep/d1/D1Instant"
import { Drizzle } from "@beep/d1/Drizzle"
import { withStatics } from "@beep/schema/SchemaUtils"

import { activity } from "@inventory/access-host/Activity.table"
import { Activity, withActingOperator } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { ActingOperator } from "@inventory/kernel/Actor"
import { ActivityId, MemberId, OrganizationId, TraceId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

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
    operator: S.OptionFromNullOr(S.String),
    reference: S.OptionFromNullOr(TraceId),
    at: D1Instant
  }).pipe($I.annotate("Line", { description: "One audit line as the activity table holds it" }))
) {}
export declare namespace Line {
  /**
   * The audit event columns bound to the insert statement.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: ActivityId.Encoded
    readonly org: OrganizationId.Encoded
    readonly actor: MemberId.Encoded
    readonly name: string
    readonly action: string
    readonly detail: string
    readonly agent: string | null
    readonly operator: string | null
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
    operator: activity.operator,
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
    operator: line.operator,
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

export type ActivityLine = typeof ActivityLine.Type

export declare namespace ActivityLine {
  /**
   * The stored audit line returned by an activity query.
   *
   * @category models
   */
  export type Encoded = Line.Encoded
}

/** The operator column as the statements bind it: a name, or null when nobody signed in as the person. */
const OperatorColumn = S.OptionFromNullOr(S.String).pipe(
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

/**
 * The operator's name while this session is signed in as the person, or null when the person signed in.
 *
 * @category programs
 */
export const actingOperatorName: Effect.Effect<string | null> = Effect.serviceOption(ActingOperator).pipe(
  Effect.map(O.map((acting) => acting.name)),
  Effect.flatMap(OperatorColumn.encodeEffect),
  Effect.catch(() => Effect.die(Invariant.make({ message: "An operator's name did not encode as its column" })))
)

interface ActivityWho {
  readonly activity: string
  readonly org: string
  readonly actor: string
  readonly name: string
  readonly operator: string | null
  readonly at: string
}

interface ActivityWhat {
  readonly action: SQL | SQL.Aliased
  readonly detail: SQL | SQL.Aliased
  readonly fact: SQL | SQL.Aliased
}

type ActivityColumns = {
  readonly id: SQL.Aliased
  readonly organizationId: SQL.Aliased
  readonly actorId: SQL.Aliased
  readonly actorName: SQL.Aliased
  readonly operator: SQL.Aliased
  readonly action: SQL | SQL.Aliased
  readonly detail: SQL | SQL.Aliased
  readonly createdAt: SQL.Aliased
  readonly fact: SQL | SQL.Aliased
}

/**
 * The activity columns every catalog insert shares: who, the operator beside them, and what happened.
 *
 * @category constructors
 */
export const activityColumns: {
  /**
   * Data-last: the what first, for a pipe.
   *
   * **Example** (Piping who the line is about)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { sql } from "drizzle-orm"
   *
   * import { activityColumns } from "./auditLine.ts"
   *
   * const what = { action: sql`action`, detail: sql`detail`, fact: sql`fact` }
   * const who = {
   *   activity: "act_1",
   *   org: "org_1",
   *   actor: "mem_1",
   *   name: "Ada",
   *   operator: null,
   *   at: "2026-01-01T00:00:00.000Z"
   * }
   * pipe(who, activityColumns(what)).id
   * ```
   */
  (rest: ActivityWhat): (line: ActivityWho) => ActivityColumns
  /**
   * Data-first: who the line is about, then what happened.
   *
   * **Example** (Naming the actor column)
   *
   * ```ts
   * import { sql } from "drizzle-orm"
   *
   * import { activityColumns } from "./auditLine.ts"
   *
   * const who = {
   *   activity: "act_1",
   *   org: "org_1",
   *   actor: "mem_1",
   *   name: "Ada",
   *   operator: null,
   *   at: "2026-01-01T00:00:00.000Z"
   * }
   * activityColumns(who, { action: sql`action`, detail: sql`detail`, fact: sql`fact` }).actorId
   * ```
   */
  (line: ActivityWho, rest: ActivityWhat): ActivityColumns
} = dual(2, (line: ActivityWho, rest: ActivityWhat): ActivityColumns => ({
  id: sql`${line.activity}`.as("id"),
  organizationId: sql`${line.org}`.as("organizationId"),
  actorId: sql`${line.actor}`.as("actorId"),
  actorName: sql`${line.name}`.as("actorName"),
  operator: sql`${line.operator}`.as("operator"),
  action: rest.action,
  detail: rest.detail,
  createdAt: sql`${line.at}`.as("createdAt"),
  fact: rest.fact
}))

/**
 * The two original columns of a historical line, or the code of the fact recorded today.
 *
 * @category constants
 */
export const auditColumns = (entry: {
  readonly action: string
  readonly detail: string
  readonly fact: O.Option<ActivityFact>
}) =>
  O.match(entry.fact, {
    onNone: () => ({ action: entry.action, detail: entry.detail }),
    onSome: (fact) => ({ action: fact._tag, detail: "" })
  })

/**
 * The insert of one audit line.
 *
 * @category converting
 */
export const auditLine = Effect.gen(function* () {
  const insert = yield* Drizzle.statement({
    Request: S.Struct({
      line: ActivityLine,
      action: S.String,
      detail: S.String,
      fact: ActivityFact.pipe(S.fromJsonString, S.OptionFromNullOr)
    }),
    Result: NoRows,
    build: ({ request: { line: r, action, detail, fact }, db }) =>
      db.insert(activity).values({
        id: r.id,
        organizationId: r.org,
        actorId: r.actor,
        actorName: r.name,
        action,
        detail,
        createdAt: r.at,
        agent: r.agent,
        operator: r.operator,
        reference: r.reference,
        fact
      })
  })
  return (entry: { readonly line: Activity; readonly fact: O.Option<ActivityFact> }) =>
    withActingOperator(entry.line).pipe(
      Effect.flatMap((line) => insert({ ...entry, line, ...auditColumns({ ...line, fact: entry.fact }) }))
    )
})
