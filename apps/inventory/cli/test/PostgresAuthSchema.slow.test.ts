import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"

import { App } from "../src/App.service.ts"
import { CheckFailed } from "../src/Cli.errors.ts"
import { authCommand } from "../src/commands/Auth/Auth.command.ts"
import { built, cliOf } from "./support/folder.ts"

const check = cliOf(authCommand)(["auth", "schema", "--store", "postgres", "--check"])

it.effect(
  "checks the committed PostgreSQL migrations and detects a missing authentication column",
  Effect.fnUntraced(
    function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | PlatformError.PlatformError,
      NodeServices.NodeServices | App | Scope.Scope
    > {
      const result = yield* Effect.result(check)
      expect(result).toEqual(Result.succeed(undefined))
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped()
      const folder = root + "/packages/infra/auth-integration/postgres"
      const app = yield* App
      yield* fs.makeDirectory(folder, { recursive: true })
      yield* fs.copy(app.file("../../packages/infra/auth-integration/postgres"), folder)
      const folders = yield* fs.readDirectory(folder)
      const migrations = A.sort(
        A.filter(folders, (name) => /^\d{14}_.+$/.test(name)),
        Order.String
      )
      const latest = yield* Effect.fromOption(A.last(migrations))
      const later = folder + "/99991231235959_remove_image"
      yield* fs.makeDirectory(later)
      // A database migration that drops a field while the Drizzle declaration still includes it.
      yield* fs.writeFileString(later + "/migration.sql", 'ALTER TABLE "user" DROP COLUMN image')
      yield* fs.copyFile(folder + "/" + latest + "/snapshot.json", later + "/snapshot.json")
      const missing = yield* check.pipe(built(App.inFolder(root + "/apps/inventory")), Effect.result)
      expect(missing).toEqual(Result.fail(CheckFailed.make({})))
    },
    built(App.layer.pipe(Layer.provideMerge(NodeServices.layer))),
    Effect.orDie
  ),
  120_000
)
