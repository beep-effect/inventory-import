/**
 * The predicates counted in each database before the auth tables are rebuilt.
 * The table declaration groups them by column. The audit reports each independently.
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
  OrganizationRow,
  RateLimitRow,
  SessionRow,
  UserRow,
  VerificationRow
} from "./authRows.ts"

const rows = {
  account: AuthAccountRow,
  invitation: InvitationRow,
  member: MemberRow,
  organization: OrganizationRow,
  rateLimit: RateLimitRow,
  session: SessionRow,
  user: UserRow,
  verification: VerificationRow
}

interface Source {
  readonly table: keyof typeof rows
  readonly columns: Readonly<Record<string, AnySQLiteColumn>>
}

/** The original count used unqualified column names for structural predicates. */
export const authRules = ({ table, columns }: Source) => {
  const fields = R.values(columns)
  const structural = (column: string, rule: string, predicate: string) => ({
    name: `${table}_${column}_${rule}`,
    value: sql.raw(`"${column}" IS NULL OR (${predicate})`)
  })
  const structuralRules = A.flatMap(fields, ({ name }) => {
    const quoted = `"${name}"`
    if (A.contains(["id", "organizationId", "activeOrganizationId", "userId", "inviterId"], name))
      return [
        structural(
          name,
          "shape",
          `length(${quoted}) BETWEEN 1 AND 64 AND instr(${quoted}, char(0)) = 0 AND ${quoted} NOT GLOB '*[^A-Za-z0-9_-]*'`
        )
      ]
    if (Str.endsWith("At")(name))
      return [structural(name, "instant", `strftime('%Y-%m-%dT%H:%M:%fZ', ${quoted}, '+0 days') IS ${quoted}`)]
    return []
  })
  const extra = [
    ...(table === "member"
      ? [{ name: "member_role_known", value: sql`${columns.role} IN ('admin', 'editor', 'viewer')` }]
      : []),
    ...structuralRules,
    ...(A.contains(["session", "verification", "invitation"], table)
      ? [structural("expiresAt", "afterCreation", '"expiresAt" > "createdAt"')]
      : []),
    ...(table === "user" || table === "invitation"
      ? [structural("email", "lower", '"email" = lower("email") COLLATE BINARY')]
      : []),
    ...(table === "invitation"
      ? [structural("status", "known", "\"status\" IN ('pending','accepted','rejected','canceled')")]
      : [])
  ]
  return [...encodedRules({ table, columns: fields, row: rows[table] }), ...A.map(extra, Result.succeed)]
}

/** Drizzle asks for these checks when it reads a table declaration. */
export const authChecks = (source: Source) => columnChecks(A.map(authRules(source), Result.getOrThrow))
