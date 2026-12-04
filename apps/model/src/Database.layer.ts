/**
 * The repository's D1 driver on the model's Worker (host-02): `D1.layerFromClient` over Alchemy's `SQL.D1Layer`, so a
 * port of the model's Worker (the session's member lookup, the projections and queries of move 3) is written against
 * `D1` as the site's adapters are, every statement through a Schema both ways and a batch all or none. No constructor
 * is added to `@beep/d1`: the driver stays free of Alchemy, and `D1.layer({ db })` stays the site's.
 *
 * **Details**
 *
 * The client is opened once per execution (a Worker event, a Durable Object call, a Workflow run) and a statement run
 * outside one is a defect (`@alchemy.run/sql/src/DeferredClient.ts`), so nothing may query while a Layer is built.
 * Each execution reads the bound database client or a closed Effect of the raw binding. The source type excludes
 * services available only during Layer construction. Only the database test's seed reads `D1Binding`.
 * The stack declares the D1 database and binds it to both Workers (Benjamin, 2026-11-27,
 * "Stay in packages/infra"); on this Worker the member directory of the session lookup reads it, over the binding as
 * `Bindings.rules.ts` hands it (`boundDatabase`).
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
