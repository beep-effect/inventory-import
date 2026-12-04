/**
 * Access's row predicates and the structural rules agreed for Better Auth.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { getTableConfig } from "drizzle-orm/sqlite-core"

import type { ViolationRule } from "@beep/d1/ViolationRules"
import { rowRules } from "@beep/d1/ViolationRules"

import { activity } from "./Activity.table.ts"
import { StoredActivity } from "./AuditTrailStore.adapter.ts"
import { authTables } from "./Auth.relations.ts"
import {
  AuthAccountRow,
  InvitationRow,
  MemberRow,
  OrganizationRow,
  RateLimitRow,
  SessionRow,
  UserRow,
  VerificationRow
} from "./internal/authRows.ts"

const tables = { ...authTables, activity }
const rows = {
  account: AuthAccountRow,
  activity: StoredActivity,
  invitation: InvitationRow,
  member: MemberRow,
  organization: OrganizationRow,
  rateLimit: RateLimitRow,
  session: SessionRow,
  user: UserRow,
  verification: VerificationRow
}

/** A nullable field only has to satisfy the structural predicate when it is present. */
const structural = (field: {
  readonly table: string
  readonly column: string
  readonly rule: string
  readonly predicate: string
}): Result.Result<ViolationRule> =>
  Result.succeed({
    table: field.table,
    name: `${field.table}_${field.column}_${field.rule}`,
    predicate: `"${field.column}" IS NULL OR (${field.predicate})`
  })

/**
 * Keep auth's structural checks separate so a count identifies the particular rule that refused the row.
 *
 * @category constructors
 */
export const accessViolationRules = () => [
  ...A.flatMap(R.keys(rows), (name) => rowRules({ table: tables[name], row: rows[name] })),
  ...A.flatMap(R.toEntries(authTables), ([table, declaration]) =>
    A.flatMap(getTableConfig(declaration).columns, ({ name: column }): ReadonlyArray<Result.Result<ViolationRule>> => {
      const quoted = `"${column}"`
      if (column === "id" || A.contains(["organizationId", "activeOrganizationId", "userId", "inviterId"], column))
        return [
          structural({
            table,
            column,
            rule: "shape",
            predicate: `length(${quoted}) BETWEEN 1 AND 64 AND instr(${quoted}, char(0)) = 0 AND ${quoted} NOT GLOB '*[^A-Za-z0-9_-]*'`
          })
        ]
      if (Str.endsWith("At")(column))
        return [
          structural({
            table,
            column,
            rule: "instant",
            predicate: `strftime('%Y-%m-%dT%H:%M:%fZ', ${quoted}, '+0 days') IS ${quoted}`
          })
        ]
      return []
    })
  ),
  ...A.map(["session", "verification", "invitation"], (table) =>
    structural({ table, column: "expiresAt", rule: "afterCreation", predicate: '"expiresAt" > "createdAt"' })
  ),
  ...A.map(["user", "invitation"], (table) =>
    structural({ table, column: "email", rule: "lower", predicate: '"email" = lower("email") COLLATE BINARY' })
  ),
  structural({
    table: "invitation",
    column: "status",
    rule: "known",
    predicate: "\"status\" IN ('pending','accepted','rejected','canceled')"
  })
]
