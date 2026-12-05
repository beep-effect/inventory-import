/**
 * Provides the schema-aware D1 driver on the model Worker. Statements decode their results through schemas and a
 * batch commits atomically. Each Worker execution opens its client on demand. Building the layer must never
 * issue a query because the database binding is available only inside an execution.
 *
 * **Details**
 *
 * decision: 2026-11-27-model-database-declaration
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import * as SQL from "@alchemy.run/cloudflare/D1/SQL"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { D1 } from "@beep/d1/D1"

/**
 * `D1`, `D1Client` and `SqlClient` over a D1 database: the client `Cloudflare.D1.QueryDatabase(database)` gives a
 * Worker, or a bare Effect of the raw binding, as a test gives it.
 *
 * **Example** (Deferring database access until the Worker needs it)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { modelD1 } from "./Database.layer.ts"
 *
 * let opened = false
 * const client = modelD1(Effect.suspend(() => {
 *   opened = true
 *   return Effect.die("no database in this example")
 * }))
 * Layer.isLayer(client) // => true
 * opened // => false
 * ```
 *
 * @category constructors
 */
export const modelD1 = <E>(database: SQL.D1DatabaseSource<E, RuntimeContext>) =>
  D1.layerFromClient.pipe(Layer.provideMerge(SQL.D1Layer(database)))
