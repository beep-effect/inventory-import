import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"

import { App } from "../src/App.service.ts"
import { CheckFailed } from "../src/Cli.errors.ts"
import { authCommand } from "../src/commands/Auth/Auth.command.ts"
import { cliOf } from "./support/folder.ts"

const check = cliOf(authCommand)(["auth", "schema", "--store", "postgres", "--check"])

it.effect(
  "checks the committed PostgreSQL migrations and detects a missing authentication column",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const result = yield* check.pipe(Effect.provide(App.layer), Effect.result, Effect.provide(NodeServices.layer))
    expect(result).toEqual(Result.succeed(undefined))

    const missing = yield* Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped()
      const folder = root + "/packages/infra/auth-integration/postgres"
      const app = yield* App
      yield* fs.makeDirectory(folder, { recursive: true })
      yield* fs.copy(app.file("../../packages/infra/auth-integration/postgres"), folder)
      const later = folder + "/99991231235959_remove_image"
      yield* fs.makeDirectory(later)
      // A database migration that drops a field while the Drizzle declaration still includes it.
      yield* fs.writeFileString(later + "/migration.sql", 'ALTER TABLE "user" DROP COLUMN image')
      yield* fs.copyFile(folder + "/20261204000000_trial/snapshot.json", later + "/snapshot.json")
      return yield* check.pipe(Effect.provide(App.inFolder(root + "/apps/inventory")), Effect.result)
    }).pipe(Effect.provide(App.layer), Effect.provide(NodeServices.layer), Effect.orDie)
    expect(missing).toEqual(Result.fail(CheckFailed.make({})))
  }),
  120_000
)
