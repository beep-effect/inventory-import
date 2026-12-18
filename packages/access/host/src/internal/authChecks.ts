/**
 * Before the auth tables are rebuilt, the audit counts each predicate from {@link authRules} independently in
 * each database. Table declarations use {@link authChecks} to group them by column.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { sql } from "drizzle-orm"
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"

import { columnChecks, encodedRules } from "@beep/d1/ViolationRules"

import {
  AuthAccountRow,
  InvitationRow,
  MemberRow,
  OperatorActionRow,
  OrganizationRoleRow,
  OrganizationRow,
  RateLimitRow,
  SessionRow,
  TeamMemberRow,
  TeamRow,
  UserRow,
  VerificationRow
} from "./authRows.ts"

const rows = {
  account: AuthAccountRow,
  invitation: InvitationRow,
  member: MemberRow,
  operatorActivity: OperatorActionRow,
  organization: OrganizationRow,
  organizationRole: OrganizationRoleRow,
  team: TeamRow,
  teamMember: TeamMemberRow,
  rateLimit: RateLimitRow,
  session: SessionRow,
  user: UserRow,
  verification: VerificationRow
}

interface Source {
  readonly table: keyof typeof rows
  readonly columns: R.ReadonlyRecord<string, AnySQLiteColumn>
}

/**
 * Combines the predicates from {@link encodedRules} with structural rules for the auth audit.
 * {@link authChecks} groups them for enforcement.
 *
 * @category getters
 */
export const authRules = ({ table, columns }: Source) => {
  const fields = R.values(columns)
  const structural = ({
    column,
    rule,
    predicate
  }: {
    readonly column: string
    readonly rule: string
    readonly predicate: string
  }) => ({
    name: `${table}_${column}_${rule}`,
    value: sql.raw(`"${column}" IS NULL OR (${predicate})`)
  })
  const structuralRules = A.flatMap(fields, ({ name }) => {
    const quoted = `"${name}"`
    if (A.contains(["id", "organizationId", "activeOrganizationId", "userId", "inviterId"], name))
      return [
        structural({
          column: name,
          rule: "shape",
          predicate: `length(${quoted}) BETWEEN 1 AND 64 AND instr(${quoted}, char(0)) = 0 AND ${quoted} NOT GLOB '*[^A-Za-z0-9_-]*'`
        })
      ]
    if (Str.endsWith("At")(name))
      return [
        structural({
          column: name,
          rule: "instant",
          predicate: `strftime('%Y-%m-%dT%H:%M:%fZ', ${quoted}, '+0 days') IS ${quoted}`
        })
      ]
    return []
  })
  const extra = [
    ...(table === "member"
      ? [{ name: "member_role_known", value: sql`${columns.role} IN ('admin', 'editor', 'viewer')` }]
      : []),
    ...structuralRules,
    ...(A.contains(["session", "verification", "invitation"], table)
      ? [structural({ column: "expiresAt", rule: "afterCreation", predicate: '"expiresAt" > "createdAt"' })]
      : []),
    ...(table === "user" || table === "invitation"
      ? [structural({ column: "email", rule: "lower", predicate: '"email" = lower("email") COLLATE BINARY' })]
      : []),
    ...(table === "invitation"
      ? [
          structural({
            column: "status",
            rule: "known",
            predicate: "\"status\" IN ('pending','accepted','rejected','canceled')"
          })
        ]
      : [])
  ]
  return [...encodedRules({ table, columns: fields, row: rows[table] }), ...A.map(extra, Result.succeed)]
}

/**
 * Groups the predicates from {@link authRules} by column with {@link columnChecks} for enforcement on the auth
 * tables.
 *
 * @category getters
 */
export const authChecks = (source: Source) => columnChecks(A.map(authRules(source), Result.getOrThrow))
