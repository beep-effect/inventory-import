/** The Promise-based D1 connection and table names shared by both Better Auth adapters. */
import * as Effect from "effect/Effect"

import { Drizzle } from "@alchemy.run/better-auth/Drizzle"
import type { D1Database } from "@cloudflare/workers-types"
import { drizzle } from "drizzle-orm/d1"

import { apikey } from "./Apikey.table.ts"
import { authRelations, authTables } from "./Auth.relations.ts"
import { deviceCode } from "./DeviceCode.table.ts"
import { jwks } from "./Jwks.table.ts"
import { oauthAccessToken } from "./OauthAccessToken.table.ts"
import { oauthClient } from "./OauthClient.table.ts"
import { oauthClientAssertion } from "./OauthClientAssertion.table.ts"
import { oauthClientResource } from "./OauthClientResource.table.ts"
import { oauthConsent } from "./OauthConsent.table.ts"
import { oauthRefreshToken } from "./OauthRefreshToken.table.ts"
import { oauthResource } from "./OauthResource.table.ts"
import { passkey } from "./Passkey.table.ts"
import { subscription } from "./Subscription.table.ts"

/**
 * Better Auth looks tables up by model name starting with {@link authTables}, and D1 executes each write without
 * a transaction.
 *
 * @category constants
 */
export const authAdapterOptions = {
  provider: "sqlite",
  camelCase: true,
  schema: {
    ...authTables,
    passkey,
    jwks,
    oauthClient,
    oauthResource,
    oauthClientResource,
    oauthRefreshToken,
    oauthAccessToken,
    oauthConsent,
    oauthClientAssertion,
    apikey,
    subscription,
    deviceCode
  },
  transaction: false
} as const

/**
 * Make the connection on the current Worker's binding with {@link authRelations} so session reads can join the
 * user.
 *
 * @category constructors
 */
export const authDatabase = (client: D1Database) => drizzle(client, { relations: authRelations })

/**
 * Alchemy's Better Auth database over the D1 binding `database` reads in each execution: the site's database,
 * which the stack binds to both Workers. Each execution uses {@link authDatabase} for the connection and
 * {@link authAdapterOptions} for the adapter settings. No migration is offered, so none can run.
 *
 * @category layers
 */
export const authDatabaseOver = (database: Effect.Effect<D1Database>) =>
  Drizzle(Effect.map(database, authDatabase), authAdapterOptions)
