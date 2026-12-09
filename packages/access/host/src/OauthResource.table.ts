/**
 * Better Auth's `oauthResource` table for MCP.
 *
 * @packageDocumentation
 */

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `oauthResource`.
 *
 * @category models
 */
export const oauthResource = sqliteTable(
  "oauthResource",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull().unique(),
    name: text("name").notNull(),
    accessTokenTtl: integer("accessTokenTtl"),
    refreshTokenTtl: integer("refreshTokenTtl"),
    signingAlgorithm: text("signingAlgorithm"),
    signingKeyId: text("signingKeyId"),
    allowedScopes: text("allowedScopes"),
    customClaims: text("customClaims"),
    dpopBoundAccessTokensRequired: integer("dpopBoundAccessTokensRequired"),
    disabled: integer("disabled"),
    createdAt: date("createdAt"),
    updatedAt: date("updatedAt"),
    policyVersion: integer("policyVersion"),
    metadata: text("metadata")
  },
  (table) => oauthChecks({ table: "oauthResource", columns: table })
)
