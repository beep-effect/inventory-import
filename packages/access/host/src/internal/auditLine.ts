/**
 * The audit line of a change, as the one INSERT every access write sends beside it: written only when `guard` holds,
 * which is the same condition as the change it records, so a refused change leaves no line.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import type * as SqlClient from "effect/sql/SqlClient"
import type * as Statement from "effect/sql/Statement"

import { D1, NoRows } from "@beep/d1/D1"

import { Activity } from "@inventory/kernel/Activity"
import { MemberId } from "@inventory/kernel/Ids"

import { $AccessHostId } from "./identity.ts"

const $I = $AccessHostId.create("AuditLine")

/** An audit line and the member its change is about, for the guard. */
class Guarded extends S.Opaque<Guarded, { readonly brand: unique symbol }>()(
  S.Struct({
    line: Activity.annotateKey({ description: "The line to record if the guard holds" }),
    member: MemberId.pipe(S.annotateKey({ description: "The member the change and guard apply to" }))
  }).pipe($I.annoteSchema("Guarded", { description: "An audit line and the member whose change it records" }))
) {}

/**
 * The statement that writes `line` when `guard` holds for its organization and the member it is about.
 */
export const auditLine = ({
  guard,
  tag,
  sql
}: {
  readonly tag: "PersonAdded" | "PersonRemoved"
  readonly sql: SqlClient.SqlClient
  readonly guard: (scope: { readonly org: string; readonly member: string }) => Statement.Fragment
}) => {
  const write = D1.statement({
    Request: Guarded,
    Result: NoRows,
    execute: ({
      line,
      member
    }) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt, fact)
      SELECT ${line.id}, ${line.organizationId}, ${line.actorId}, ${line.actorName}, ${tag}, '',
        ${line.createdAt}, json_object('_tag', ${tag}, 'name', name, 'role', role)
      FROM member
      WHERE organizationId = ${line.organizationId} AND id = ${member} AND ${guard({ org: line.organizationId, member })}`
  })
  // Made from an activity line and a member id already made, checked again, so nothing is refused here.
  return (guarded: { readonly line: Activity; readonly member: MemberId }) => write(Guarded.make(guarded))
}
