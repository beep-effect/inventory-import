/**
 * Apply the deployed PostgreSQL migrations in order and verify the statements in each against its snapshot.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import { expect } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import { pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { generateDrizzleJson, generateMigration } from "drizzle-kit/api-postgres"
import type { Pool } from "pg"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { directoryLink } from "@inventory/access-host/DirectoryHandoff"
import { heldDirectoryChange } from "@inventory/access-host/HeldDirectoryChanges"
import { directorySessionView } from "@inventory/access-host/TrialPostgres"
import * as schema from "@inventory/access-host/TrialSchema"

import { $I } from "../../../../src/internal/identity.ts"

const root = fileURLToPath(new URL("../../../../../../packages/infra/auth-integration/postgres/", import.meta.url))
const MigrationSnapshot = S.JsonObject.pipe(
  $I.annotate("MigrationSnapshot", { description: "A PostgreSQL migration snapshot as a JSON object" }),
  withStatics((value) => ({
    FromJson: S.fromJsonString(value).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))
  }))
)
// The parts of a snapshot that place it in the history: drizzle-kit 1.0 lets branches each add migrations from one
// parent, so a migration is compared with its own parent, never with the folder before it.
class MigrationLinks extends S.Opaque<MigrationLinks, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String, prevIds: S.NonEmptyArray(S.String), ddl: S.Array(S.JsonObject) }).pipe(
    $I.annotate("MigrationLinks", {
      description: "Where a PostgreSQL migration snapshot sits in the migration history"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(MigrationLinks).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}
const entityKey = (entry: S.JsonObject) =>
  A.join(
    A.map([entry.entityType, entry.schema, entry.table, entry.name], (part) =>
      P.isString(part) ? part : Formatter.format(part)
    ),
    "|"
  )
// drizzle-kit ends some statements with a newline and the migration files do not, so both sides are trimmed.
const trimmed = S.decodeEffect(S.Array(S.Trim))
const statements = (parts: ReadonlyArray<string>) => Effect.map(trimmed(parts), (clean) => A.sort(clean, Order.String))
// The first migration names no parent: drizzle-kit writes the zero id there.
const origin = "00000000-0000-0000-0000-000000000000"

/**
 * Verify every migration, including the directory session view, before exercising the upgraded accounts.
 *
 * @category programs
 */
export const applyTrialMigrations = Effect.fnUntraced(function* (
  pool: Pool
): Effect.fn.Return<void, PlatformError.PlatformError | S.SchemaError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const entries = yield* fs.readDirectory(root)
  const folders = A.sort(
    A.filter(entries, (name) => /^\d{14}_.+$/.test(name)),
    Order.String
  )
  const empty: Record<string, unknown> = yield* Effect.promise(() => generateDrizzleJson({}))
  const snapshots = MutableHashMap.fromIterable<string, Record<string, unknown>>([[origin, empty]])
  const leaves = MutableHashMap.empty<string, ReadonlyArray<S.JsonObject>>()
  let latest = empty
  for (const folder of folders) {
    const text = yield* fs.readFileString(root + folder + "/snapshot.json")
    const current = yield* MigrationSnapshot.FromJson.decodeEffect(text)
    const links = yield* MigrationLinks.FromJson.decodeEffect(text)
    expect(links.prevIds, `${folder} merges branches, which this check does not replay`).toHaveLength(1)
    const parentId = A.headNonEmpty(links.prevIds)
    // A parent this replay has not seen is a broken migrations folder, not an error a caller handles.
    const previous = yield* snapshots.pipe(MutableHashMap.get(parentId), Effect.fromOption, Effect.orDie)
    const migration = yield* fs
      .readFileString(root + folder + "/migration.sql")
      .pipe(Effect.flatMap(S.decodeEffect(S.Trim)))
    const ddl = yield* Effect.promise(() => generateMigration(previous, current))
    const recreatesTheView = Str.includes(directorySessionView)(migration)
    const expected = recreatesTheView ? [...ddl, directorySessionView + ";"] : ddl
    const applied = yield* statements(pipe(migration, Str.split("--> statement-breakpoint")))
    const wanted = yield* statements(expected)
    expect(applied).toEqual(wanted)
    yield* Effect.promise(() => pool.query(migration))
    MutableHashMap.set(snapshots, links.id, current)
    MutableHashMap.remove(leaves, parentId)
    MutableHashMap.set(leaves, links.id, links.ddl)
    latest = current
  }
  // Every branch has run, so the database holds what all their newest snapshots hold together.
  const merged = {
    ...latest,
    ddl: leaves.pipe(
      MutableHashMap.values,
      A.fromIterable,
      A.flatten,
      A.dedupeWith((a, b) => entityKey(a) === entityKey(b))
    )
  }
  const declared = yield* Effect.promise(() => generateDrizzleJson({ ...schema, directoryLink, heldDirectoryChange }))
  const outstanding = yield* Effect.promise(() => generateMigration(merged, declared))
  expect(outstanding).toEqual([])
})
