/** The Promise-based D1 connection and table names shared by both Better Auth adapters. */
import type { D1Database } from "@cloudflare/workers-types"
import { drizzle } from "drizzle-orm/d1"

import { apiKeyTables } from "./ApiKey.table.ts"
import { authRelations, authTables } from "./Auth.relations.ts"
import { oauthTables } from "./Oauth.tables.ts"

/**
 * Better Auth looks tables up by model name and D1 executes each write without a transaction.
 *
 * @category constants
 */
export const authAdapterOptions = {
  provider: "sqlite",
  camelCase: true,
  schema: { ...authTables, ...oauthTables, ...apiKeyTables },
  transaction: false
} as const

/**
 * Make the connection on the current Worker's binding so session reads can join the user.
 *
 * @category constructors
 */
export const authDatabase = (client: D1Database) => drizzle(client, { relations: authRelations })
