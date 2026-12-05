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
import { pipe } from "effect/Function"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { generateDrizzleJson, generateMigration } from "drizzle-kit/api-postgres"
import type { Pool } from "pg"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { directoryLink } from "@inventory/access-host/DirectoryHandoff"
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
const statements = (parts: ReadonlyArray<string>) => A.sort(parts, Order.String)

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
  let previous: Record<string, unknown> = yield* Effect.promise(() => generateDrizzleJson({}))
  for (const folder of folders) {
    const current = yield* fs
      .readFileString(root + folder + "/snapshot.json")
      .pipe(Effect.flatMap(MigrationSnapshot.FromJson.decodeEffect))
    const migration = yield* fs
      .readFileString(root + folder + "/migration.sql")
      .pipe(Effect.flatMap(S.decodeEffect(S.Trim)))
    const ddl = yield* Effect.promise(() => generateMigration(previous, current))
    const recreatesTheView = Str.includes(directorySessionView)(migration)
    const expected = recreatesTheView ? [...ddl, directorySessionView + ";"] : ddl
    const applied = pipe(migration, Str.split("\n--> statement-breakpoint\n"), statements)
    expect(applied).toEqual(statements(expected))
    yield* Effect.promise(() => pool.query(migration))
    previous = current
  }
  const declared = yield* Effect.promise(() => generateDrizzleJson({ ...schema, directoryLink }))
  const outstanding = yield* Effect.promise(() => generateMigration(previous, declared))
  expect(outstanding).toEqual([])
})
