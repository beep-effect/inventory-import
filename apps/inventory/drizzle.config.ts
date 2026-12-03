/**
 * The SQLite declarations and the migration folders generated from them.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import * as A from "effect/Array"

import { defineConfig } from "drizzle-kit"

/** Patterns relative to the workspace that owns the two hosts. */
export const tableSources = [
  "packages/access/host/src/*.table.ts",
  "packages/catalog/host/src/*.table.ts",
  "packages/access/host/src/Auth.relations.ts"
]

export default defineConfig({
  dialect: "sqlite",
  schema: A.map(tableSources, (source) => fileURLToPath(new URL(`../../${source}`, import.meta.url))),
  out: fileURLToPath(new URL("migrations", import.meta.url))
})
