/**
 * A successful preparation reads a nonce back through a newly opened engine.
 *
 * @packageDocumentation
 */

import { pgTable, uuid } from "drizzle-orm/pg-core"

/**
 * The nonce has no connection to a server session.
 *
 * @category constants
 */
export const privateProbe = pgTable("privateProbe", { nonce: uuid().primaryKey() })
