/**
 * `db migrate`'s decision of what to apply. Wrangler is a stand-in that answers from what the test gives it and
 * writes down each run it was asked for, so these show what the command runs, in which order, what it stops on and
 * what it prints, never that wrangler does what its help says (the old script and the command were compared on a real
 * local database: goals/commands-only/PLAN.md, "Step 2, as built").
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestConsole from "effect/testing/TestConsole"

import { Invariant } from "@inventory/kernel/Invariant"

import type { AppShape, ToolAnswer } from "../src/App.service.ts"
import { App } from "../src/App.service.ts"
import type { CommandFailed, ToolUnstarted } from "../src/Cli.errors.ts"
import { ToolExited } from "../src/Cli.errors.ts"
import { migrate } from "../src/commands/Db/Migrate.command.ts"
import {
  appliedCount,
  appliedSentence,
  earlierMigrationsHint,
  madeByEarlierMigrations,
  secretSentence,
  seededSentence,
  withSecret
} from "../src/commands/Db/Migrate.rules.ts"
import { built, printed } from "./support/folder.ts"

/** What the stand-in wrangler answers: its exit code and what it printed. */
const answer = (said: ToolAnswer): ToolAnswer => said
const twoApplied = answer({ code: 0, stdout: "│ 0001_init.sql │ ✅ │\n│ 0002_more.sql │ ✅ │", stderr: "" })

/** What a run with a stand-in wrangler did: the runs asked for, what was printed, and how it ended. */
interface Run {
  readonly result: Result.Result<void, CommandFailed | ToolExited | ToolUnstarted>
  readonly runs: ReadonlyArray<ReadonlyArray<string>>
  readonly out: ReadonlyArray<string>
  readonly err: string
  readonly devVars: O.Option<string>
}

const ran = Effect.fn("ran")(
  function* (input: {
    readonly devVars: O.Option<string>
    readonly answers: (args: ReadonlyArray<string>) => ToolAnswer
  }): Effect.fn.Return<Run, never, FileSystem.FileSystem | Path.Path | SecureRandom.SecureRandom | Scope.Scope> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-migrate-" }).pipe(Effect.orDie)
    if (O.isSome(input.devVars)) {
      yield* fs.writeFileString(path.join(root, ".dev.vars"), input.devVars.value).pipe(Effect.orDie)
    }
    const runs = MutableRef.make(A.empty<ReadonlyArray<string>>())
    const written = MutableRef.make("")
    const dir: AppShape["dir"] = root
    const file: AppShape["file"] = (...segments) => path.join(root, ...segments)
    const installed: AppShape["installed"] = (inPackage) => Effect.succeed(`/modules/${inPackage}`)
    const capture: AppShape["capture"] = (tool) =>
      Effect.sync(() => {
        MutableRef.update(runs, A.append([tool.command, ...tool.args]))
        return input.answers(tool.args)
      })
    const attach: AppShape["attach"] = () => Effect.succeed(0)
    const started: AppShape["started"] = () => Effect.void
    const running: AppShape["running"] = () =>
      Effect.die(Invariant.make({ message: "db migrate starts nothing that keeps running" }))
    const exists: AppShape["exists"] = () => Effect.succeed(false)
    const writeErr: AppShape["writeErr"] = (text) =>
      Effect.sync(() => MutableRef.update(written, (before) => `${before}${text}`))
    const standIn = App.of({ dir, file, installed, capture, attach, started, running, exists, writeErr })
    const result = yield* Effect.result(migrate().pipe(Effect.provideService(App, standIn)))
    const devVars = yield* fs.readFileString(path.join(root, ".dev.vars")).pipe(Effect.option)
    const { out } = yield* printed
    return { result, runs: MutableRef.get(runs), out, err: MutableRef.get(written), devVars }
  },
  built(Layer.mergeAll(NodeServices.layer, TestConsole.layer, SecureRandom.layerWebCrypto))
)

const wrangler = "/modules/wrangler/bin/wrangler.js"
const isMigrations = (args: ReadonlyArray<string>) => A.contains(args, "migrations")

describe("db migrate", () => {
  it.effect("applies the migrations, then each seed, then writes a secret into a .dev.vars that has none", () =>
    ran({
      devVars: O.none(),
      answers: (args) => (isMigrations(args) ? twoApplied : answer({ code: 0, stdout: "", stderr: "" }))
    }).pipe(
      Effect.map((run) => {
        expect(run.runs).toEqual([
          ["bun", wrangler, "d1", "migrations", "apply", "DB", "--local"],
          ["bun", wrangler, "d1", "execute", "--file", "seeds/organizations.sql", "DB", "--local"],
          ["bun", wrangler, "d1", "execute", "--file", "seeds/accounts.sql", "DB", "--local"]
        ])
        expect(run.out).toEqual([appliedSentence(2), seededSentence, secretSentence])
        expect(run.result).toEqual(Result.succeed(undefined))
        expect(O.getOrUndefined(run.devVars)).toMatch(
          /^# Written by `bun run dev` for local sign-in\.\nBETTER_AUTH_SECRET=[A-Za-z0-9+/]{43}=\n$/
        )
      })
    )
  )

  it.effect("keeps a secret already there, and says the database is up to date when nothing was applied", () =>
    ran({
      devVars: O.some("BETTER_AUTH_SECRET=kept\n"),
      answers: (args) =>
        isMigrations(args)
          ? answer({ code: 0, stdout: "✅ No migrations to apply!", stderr: "" })
          : answer({ code: 0, stdout: "", stderr: "" })
    }).pipe(
      Effect.map((run) => {
        expect(run.out).toEqual([appliedSentence(0), seededSentence])
        expect(run.devVars).toEqual(O.some("BETTER_AUTH_SECRET=kept\n"))
      })
    )
  )

  it.effect("stops on wrangler's refusal, applies no seed, and names db:reset for a database made earlier", () =>
    ran({
      devVars: O.none(),
      answers: () =>
        answer({ code: 1, stdout: "Migrations to be applied: 0009\n", stderr: "table item already exists\n" })
    }).pipe(
      Effect.map((run) => {
        expect(A.length(run.runs)).toBe(1)
        expect(run.out).toEqual([])
        expect(run.err).toBe(`Migrations to be applied: 0009\ntable item already exists\n${earlierMigrationsHint}`)
        expect(run.result).toEqual(Result.fail(ToolExited.make({ tool: "wrangler", code: 1 })))
        assertNone(run.devVars)
      })
    )
  )

  it.effect("stops on a seed wrangler refused, with wrangler's own exit code and no db:reset hint", () =>
    ran({
      devVars: O.none(),
      answers: (args) =>
        isMigrations(args) ? twoApplied : answer({ code: 7, stdout: "", stderr: "no such table: organization\n" })
    }).pipe(
      Effect.map((run) => {
        expect(A.length(run.runs)).toBe(2)
        expect(run.out).toEqual([appliedSentence(2)])
        expect(run.err).toBe("no such table: organization\n")
        expect(run.result).toEqual(Result.fail(ToolExited.make({ tool: "wrangler", code: 7 })))
      })
    )
  )
})

describe("db migrate's rules", () => {
  // As the script it replaced did (\s* reaches over the line break): an empty secret with a line after it reads as
  // one with a value, and is left empty. Kept so the port changed nothing; a fix is its own change.
  it("leaves an empty secret that has a line after it, as the script before it did", () => {
    assertNone(withSecret({ current: "BETTER_AUTH_SECRET=\nB=2\n", secret: "new" }))
  })

  it("counts the migrations wrangler marked applied, and none when it had none to apply", () => {
    expect(appliedCount(twoApplied.stdout)).toBe(2)
    expect(appliedCount("✅ No migrations to apply!")).toBe(0)
  })

  it("knows a database made by an earlier set of migrations from wrangler's words", () => {
    expect(madeByEarlierMigrations("SQLITE_ERROR: table `item` already exists")).toBe(true)
    expect(madeByEarlierMigrations("no such column: name")).toBe(false)
  })

  it("adds the secret once, fills in an empty one, and leaves the rest of the file as it is", () => {
    assertNone(withSecret({ current: "  BETTER_AUTH_SECRET = kept", secret: "new" }))
    assertSome(withSecret({ current: "A=1\nBETTER_AUTH_SECRET=", secret: "new" }), "A=1\nBETTER_AUTH_SECRET=new")
    assertSome(
      withSecret({ current: "A=1", secret: "new" }),
      "A=1\n# Written by `bun run dev` for local sign-in.\nBETTER_AUTH_SECRET=new\n"
    )
    assertSome(
      withSecret({ current: "", secret: "new" }),
      "# Written by `bun run dev` for local sign-in.\nBETTER_AUTH_SECRET=new\n"
    )
  })
})
