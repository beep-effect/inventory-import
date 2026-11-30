/**
 * `auth schema` run through the app's command line (`Command.runWith`, read through `TestConsole`) on a folder of
 * migrations, for the cases step 2's proof compared: the app's own migrations leave Better Auth nothing to add, one that drops
 * a table of its leaves something missing that `--check` refuses, and a migration that is not SQL stops the command
 * with its name. Better Auth's own planner runs on an in-memory database, so the SQL is real; D1 is not reached
 * (AuthSchema.slow.test.ts checks the same on D1).
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { CheckFailed, CommandFailed } from "../src/Cli.errors.ts"
import { authCommand } from "../src/commands/Auth/Auth.command.ts"
import { authSchemaLines, checkFails, nothingMissing } from "../src/commands/Auth/AuthSchema.rules.ts"
import type { Tree } from "./support/folder.ts"
import { built, cliOf, ranIn } from "./support/folder.ts"

/** `inventory auth schema <flags>` on a folder holding `tree`. */
const authSchema = (input: { readonly tree: Tree; readonly flags: ReadonlyArray<string> }) =>
  ranIn({ tree: input.tree, run: cliOf(authCommand)(["auth", "schema", ...input.flags]) })

/** The app's own migrations, as a tree of the folder a test plants. */
const appMigrations = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const folder = yield* path.fromFileUrl(new URL("../../migrations", import.meta.url))
  const all = yield* fs.readDirectory(folder)
  const names = A.filter(all, Str.endsWith(".sql"))
  const texts = yield* Effect.forEach(names, (name) => fs.readFileString(path.join(folder, name)), { concurrency: 1 })
  return R.fromEntries(
    A.zip(
      A.map(names, (name) => `migrations/${name}`),
      texts
    )
  )
}).pipe(Effect.orDie, built(NodeServices.layer))

const planted = (more: Tree) => Effect.map(appMigrations, (tree): Tree => ({ ...tree, ...more }))

const dropped = { "migrations/9999_plant.sql": "DROP TABLE verification;" }

describe("auth schema", () => {
  it.effect(
    "says nothing is missing after the app's own migrations, and --check lets that through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const tree = yield* planted({})
      const plain = yield* authSchema({ tree, flags: [] })
      const checked = yield* authSchema({ tree, flags: ["--check"] })
      expect(plain.out).toEqual([nothingMissing])
      expect(checked.out).toEqual([nothingMissing])
      expect(plain.result).toEqual(Result.succeed(undefined))
      expect(checked.result).toEqual(Result.succeed(undefined))
    })
  )

  it.effect(
    "prints the SQL for a table a migration dropped, and --check refuses it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const tree = yield* planted(dropped)
      const plain = yield* authSchema({ tree, flags: [] })
      const checked = yield* authSchema({ tree, flags: ["--check"] })
      expect(checked.out).toEqual(plain.out)
      expect(plain.out[0]).toBe(
        "-- Better Auth needs 1 change(s). Review, then save as the next migrations/NNNN_*.sql."
      )
      expect(A.some(plain.out, Str.includes('create table "verification"'))).toBe(true)
      expect(plain.result).toEqual(Result.succeed(undefined))
      expect(checked.result).toEqual(Result.fail(CheckFailed.make({})))
    })
  )

  it.effect(
    "names a migration that could not be applied",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const tree = yield* planted({ "migrations/9999_plant.sql": "THIS IS NOT SQL;" })
      const ran = yield* authSchema({ tree, flags: [] })
      expect(ran.out).toEqual([])
      expect(Result.isFailure(ran.result) && ran.result.failure).toBeInstanceOf(CommandFailed)
      expect(
        Result.isFailure(ran.result) &&
          Str.startsWith("migrations/9999_plant.sql could not be applied: ")(ran.result.failure.message)
      ).toBe(true)
    })
  )
})

describe("auth schema's command line", () => {
  // The words are effect/cli's, so only the flag it names is held (decision "exact refusal words only where ours").
  it.effect(
    "refuses a flag it does not know, naming it on standard error, where the script ignored it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const tree = yield* planted({})
      const ran = yield* authSchema({ tree, flags: ["--nope"] })
      expect(Result.isFailure(ran.result) && ran.result.failure._tag).toBe("ShowHelp")
      expect(A.some(ran.err, Str.includes("--nope"))).toBe(true)
    })
  )
})

describe("auth schema's lines", () => {
  const plan = { missing: 2, unsafeChanges: ["user.name"], schemaProblems: ["session.x"], sql: "alter table;" }

  it("puts the count first, then each unsafe change and each problem as a comment, then the SQL", () => {
    expect(authSchemaLines(plan)).toEqual([
      "-- Better Auth needs 2 change(s). Review, then save as the next migrations/NNNN_*.sql.",
      "-- UNSAFE, write by hand: user.name",
      "-- PROBLEM: session.x",
      "alter table;"
    ])
  })

  it("fails --check only when something is missing", () => {
    expect(checkFails({ check: true, plan })).toBe(true)
    expect(checkFails({ check: false, plan })).toBe(false)
    expect(checkFails({ check: true, plan: { ...plan, missing: 0 } })).toBe(false)
  })
})
