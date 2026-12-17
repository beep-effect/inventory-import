/**
 * The audit line ({@link Activity}) of a change, as the one INSERT every access write sends beside it: written
 * only when `guard` holds for the member's row, which is the same condition as the change it records, so a
 * refused change leaves no line. Built with {@link Drizzle}, run in the write's own batch.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { SQL } from "drizzle-orm"
import { and, eq, sql } from "drizzle-orm"

import type { Pending } from "@beep/d1/D1"
import { NoRows } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { Activity } from "@inventory/kernel/Activity"
import { MemberId } from "@inventory/kernel/Ids"

import { activity } from "../Activity.table.ts"
import { member } from "../Member.table.ts"
import { $I } from "./identity.ts"

/** An audit line and the member its change is about, for the guard. */
class Guarded extends S.Opaque<Guarded, { readonly brand: unique symbol }>()(
  S.Struct({
    line: Activity.annotateKey({ description: "The line to record if the guard holds" }),
    member: MemberId.pipe(S.annotateKey({ description: "The member the change and guard apply to" }))
  }).pipe($I.annotate("Guarded", { description: "An audit line and the member whose change it records" }))
) {}

/**
 * The {@link Pending} statement that writes the {@link Activity} in `line` from the member's row in its
 * organization, when `guard` holds for that row (no guard: whenever the row is there). Resolved once, where the
 * store's Layer is built.
 *
 * @category constructors
 */
export const auditLine = Effect.fnUntraced(function* ({
  guard,
  tag
}: {
  readonly tag: "PersonAdded" | "PersonRemoved"
  readonly guard?: (scope: { readonly org: string; readonly member: string }) => SQL | undefined
}): Effect.fn.Return<
  (guarded: { readonly line: Activity; readonly member: MemberId }) => Pending<NoRows>,
  never,
  Drizzle
> {
  const write = yield* Drizzle.statement({
    Request: Guarded,
    Result: NoRows,
    build: ({ request: { line, member: memberId }, db }) =>
      db.insert(activity).select(
        db
          .select({
            id: sql<string>`${line.id}`.as("id"),
            organizationId: sql<string>`${line.organizationId}`.as("organizationId"),
            actorId: sql<string>`${line.actorId}`.as("actorId"),
            actorName: sql<string>`${line.actorName}`.as("actorName"),
            action: sql<string>`${tag}`.as("action"),
            detail: sql<string>`''`.as("detail"),
            operator: sql<string | null>`${line.operator}`.as("operator"),
            createdAt: sql<string>`${line.createdAt}`.as("createdAt"),
            fact: sql<string>`json_object('_tag', ${tag}, 'name', ${member.name}, 'role', ${member.role})`.as("fact")
          })
          .from(member)
          .where(
            and(
              eq(member.organizationId, line.organizationId),
              eq(member.id, memberId),
              guard?.({ org: line.organizationId, member: memberId })
            )
          )
      )
  })
  // Made from an activity line and a member id already made, checked again, so nothing is refused here.
  return (guarded: { readonly line: Activity; readonly member: MemberId }) => write(Guarded.make(guarded))
})
