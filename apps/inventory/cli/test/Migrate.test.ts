/**
 * The `db` group run through the app's command line (`Command.runWith`, read through `TestConsole`), for the cases
 * step 2's proof compared: `db migrate` on a fresh state, a second run, a blank secret, a `.dev.vars` with no last
 * line break and a database made by earlier migrations; the ledger's twin rows, added before anything is applied and
 * again after (goals/drizzle, step 2); `db reset`; and `db accounts`. `db migrate`'s decision of
 * what to apply. Wrangler is a stand-in that answers from what the test gives it and
 * writes down each run it was asked for, so these show what the command runs, in which order, what it stops on and
 * what it prints, never that wrangler does what its help says (the old script and the command were compared on a real
 * local database: goals/commands-only/PLAN.md, "Step 2, as built").
 *
 * @packageDocumentation
 */

import * as Num from "effect/Number";
import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestConsole from "effect/testing/TestConsole"

import { verifyPassword } from "better-auth/crypto"

import { seededAccounts, testAccountPassword } from "@inventory/access-host/TestAccounts"
import { Invariant } from "@inventory/kernel/Invariant"

import type { AppShape, ToolAnswer } from "../src/App.service.ts"
import { App } from "../src/App.service.ts"
import type { CommandFailed, ToolUnstarted } from "../src/Cli.errors.ts"
import { ToolExited } from "../src/Cli.errors.ts"
import { dbCommand } from "../src/commands/Db/Db.command.ts"
import {
  addedRows,
  addedSentence,
  appliedCount,
  appliedSentence,
  earlierMigrationsHint,
  flatName,
  folderName,
  ledgerTwinRows,
  madeByEarlierMigrations,
  rehousedFolders,
  secretSentence,
  seededSentence,
  withSecret
} from "../src/commands/Db/Migrate.rules.ts"
import type { Tree } from "./support/folder.ts"
import { built, cliOf, planted, printed } from "./support/folder.ts"

const db = cliOf(dbCommand)

/** What the stand-in wrangler answers: its exit code and what it printed. */
const answer = (said: ToolAnswer): ToolAnswer => said
const twoApplied = answer({ code: 0, stdout: "│ 0001_init.sql │ ✅ │\n│ 0002_more.sql │ ✅ │", stderr: "" })

/** What wrangler prints for the ledger's twin rows: the rows it added, or D1's error on a database with no ledger. */
const addedNone = answer({ code: 0, stdout: '[{"results":[],"success":true,"meta":{"duration":0}}]', stderr: "" })
const noLedgerYet = answer({
  code: 1,
  stdout: '\n{\n  "error": {\n    "text": "no such table: d1_migrations: SQLITE_ERROR"\n  }\n}\n',
  stderr: ""
})
const addedAll = answer({
  code: 0,
  stdout: `[{"results":[${A.join(
    A.map(rehousedFolders, (folder) => `{"name":"${folderName(folder)}"}`),
    ","
  )}],"success":true}]`,
  stderr: ""
})

/** What a run with a stand-in wrangler did: the runs asked for, what was printed, and how it ended. */
interface Run {
  readonly result: Result.Result<void, CommandFailed | ToolExited | ToolUnstarted | CliError.CliError>
  readonly runs: ReadonlyArray<ReadonlyArray<string>>
  readonly out: ReadonlyArray<string>
  readonly err: string
  readonly devVars: O.Option<string>
  readonly devVarsMode: O.Option<number>
  readonly stateLeft: boolean
}

const ran = Effect.fn("ran")(
  function* (input: {
    readonly devVars: O.Option<string>
    readonly answers: (args: ReadonlyArray<string>) => ToolAnswer
    readonly args?: ReadonlyArray<string>
    readonly tree?: Tree
  }): Effect.fn.Return<Run, never, NodeServices.NodeServices | SecureRandom.SecureRandom | Scope.Scope> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-migrate-" }).pipe(Effect.orDie)
    yield* planted({ root, tree: O.getOrElse(O.fromUndefinedOr(input.tree), () => ({})) })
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
    const args = O.getOrElse(O.fromUndefinedOr(input.args), () => ["db", "migrate"])
    const result = yield* Effect.result(db(args).pipe(Effect.provideService(App, standIn)))
    const devVars = yield* fs.readFileString(path.join(root, ".dev.vars")).pipe(Effect.option)
    const devVarsMode = yield* fs.stat(path.join(root, ".dev.vars")).pipe(
      Effect.map((info) => info.mode & 0o777),
      Effect.option
    )
    const stateLeft = yield* fs.exists(path.join(root, ".wrangler", "state")).pipe(Effect.orDie)
    const { out } = yield* printed
    return { result, runs: MutableRef.get(runs), out, err: MutableRef.get(written), devVars, devVarsMode, stateLeft }
  },
  built(Layer.mergeAll(NodeServices.layer, TestConsole.layer, SecureRandom.layerWebCrypto))
)

const wrangler = "/modules/wrangler/bin/wrangler.js"
const isMigrations = (args: ReadonlyArray<string>) => A.contains(args, "migrations")
const isTwinRows = (args: ReadonlyArray<string>) => A.contains(args, ledgerTwinRows)
const twinRowsRun = ["bun", wrangler, "d1", "execute", "--json", "--command", ledgerTwinRows, "DB", "--local"]
const applyRun = ["bun", wrangler, "d1", "migrations", "apply", "DB", "--local"]

/**
 * Wrangler's answers, with `before` for the ledger's twin rows the first time they are asked for (before anything is
 * applied) and `after` every time after.
 */
const withTwinRows = (input: {
  readonly answers: (args: ReadonlyArray<string>) => ToolAnswer
  readonly before: ToolAnswer
  readonly after?: ToolAnswer
}) => {
  const asked = MutableRef.make(0)
  return (args: ReadonlyArray<string>) => {
    if (!isTwinRows(args)) return input.answers(args)
    const first = MutableRef.get(asked) === 0
    MutableRef.update(asked, Num.increment)
    return first ? input.before : O.getOrElse(O.fromUndefinedOr(input.after), () => addedNone)
  }
}

/** Wrangler's answers, with no twin row added. */
const withLedger = (answers: (args: ReadonlyArray<string>) => ToolAnswer) =>
  withTwinRows({ answers, before: addedNone })

describe("db migrate", () => {
  it.effect("applies the migrations, then each seed, then writes a secret into a .dev.vars that has none", () =>
    ran({
      devVars: O.none(),
      answers: withLedger((args) => (isMigrations(args) ? twoApplied : answer({ code: 0, stdout: "", stderr: "" })))
    }).pipe(
      Effect.map((run) => {
        expect(run.runs).toEqual([
          twinRowsRun,
          applyRun,
          twinRowsRun,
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
      answers: withLedger((args) =>
        isMigrations(args)
          ? answer({ code: 0, stdout: "✅ No migrations to apply!", stderr: "" })
          : answer({ code: 0, stdout: "", stderr: "" })
      )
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
      answers: withLedger(() =>
        answer({ code: 1, stdout: "Migrations to be applied: 0009\n", stderr: "table item already exists\n" })
      )
    }).pipe(
      Effect.map((run) => {
        expect(A.length(run.runs)).toBe(2)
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
      answers: withLedger((args) =>
        isMigrations(args) ? twoApplied : answer({ code: 7, stdout: "", stderr: "no such table: organization\n" })
      )
    }).pipe(
      Effect.map((run) => {
        expect(A.length(run.runs)).toBe(4)
        expect(run.out).toEqual([appliedSentence(2)])
        expect(run.err).toBe("no such table: organization\n")
        expect(run.result).toEqual(Result.fail(ToolExited.make({ tool: "wrangler", code: 7 })))
      })
    )
  )
})

const quiet = withLedger((args: ReadonlyArray<string>) =>
  isMigrations(args) ? twoApplied : answer({ code: 0, stdout: "", stderr: "" })
)

/** Twin rows wrangler added, each by the name it added. */
const added = (names: ReadonlyArray<string>): ToolAnswer =>
  answer({
    code: 0,
    stdout: `[{"results":[${A.join(
      A.map(names, (name) => `{"name":"${name}"}`),
      ","
    )}],"success":true}]`,
    stderr: ""
  })

describe("db migrate, the local ledger's twin rows", () => {
  it.effect("adds the twin rows before it applies anything and again after, and says how many each time", () =>
    ran({
      devVars: O.some("BETTER_AUTH_SECRET=kept\n"),
      answers: withTwinRows({
        answers: quiet,
        before: addedAll,
        after: added(A.map(A.drop(rehousedFolders, 12), flatName))
      })
    }).pipe(
      Effect.map((run) => {
        expect(A.take(run.runs, 3)).toEqual([twinRowsRun, applyRun, twinRowsRun])
        expect(run.out).toEqual([addedSentence(14), appliedSentence(2), addedSentence(2), seededSentence])
        expect(run.result).toEqual(Result.succeed(undefined))
      })
    )
  )

  it.effect("goes on with nothing to say on a fresh database, where wrangler has made no ledger yet", () =>
    ran({
      devVars: O.some("BETTER_AUTH_SECRET=kept\n"),
      answers: withTwinRows({ answers: quiet, before: noLedgerYet })
    }).pipe(
      Effect.map((run) => {
        expect(A.length(run.runs)).toBe(5)
        expect(run.out).toEqual([appliedSentence(2), seededSentence])
        expect(run.err).toBe("")
        expect(run.result).toEqual(Result.succeed(undefined))
      })
    )
  )

  it.effect("stops before applying anything when wrangler refuses the twin rows for another reason", () =>
    ran({
      devVars: O.none(),
      answers: withTwinRows({
        answers: quiet,
        before: answer({ code: 1, stdout: '{"error":{"text":"database is locked"}}', stderr: "x\n" })
      })
    }).pipe(
      Effect.map((run) => {
        expect(run.runs).toEqual([twinRowsRun])
        expect(run.out).toEqual([])
        expect(run.err).toBe('{"error":{"text":"database is locked"}}x\n')
        expect(run.result).toEqual(Result.fail(ToolExited.make({ tool: "wrangler", code: 1 })))
        assertNone(run.devVars)
      })
    )
  )

  it.effect("stops before the seeds when wrangler refuses the twin rows after applying", () =>
    ran({
      devVars: O.none(),
      answers: withTwinRows({
        answers: quiet,
        before: addedNone,
        after: answer({ code: 1, stdout: '{"error":{"text":"database is locked"}}', stderr: "" })
      })
    }).pipe(
      Effect.map((run) => {
        expect(run.runs).toEqual([twinRowsRun, applyRun, twinRowsRun])
        expect(run.out).toEqual([appliedSentence(2)])
        expect(run.err).toBe('{"error":{"text":"database is locked"}}')
        expect(run.result).toEqual(Result.fail(ToolExited.make({ tool: "wrangler", code: 1 })))
        assertNone(run.devVars)
      })
    )
  )
})

describe("db migrate, its development secret", () => {
  it.effect("writes .dev.vars for its owner alone", () =>
    ran({ devVars: O.none(), answers: quiet }).pipe(
      Effect.map((run) => {
        expect(run.devVarsMode).toEqual(O.some(0o600))
        expect(run.err).toBe("")
      })
    )
  )

  it.effect("fills in a blank secret and says so, leaving the rest of the file", () =>
    ran({ devVars: O.some("A=1\nBETTER_AUTH_SECRET="), answers: quiet }).pipe(
      Effect.map((run) => {
        expect(run.out).toEqual([appliedSentence(2), seededSentence, secretSentence])
        expect(O.getOrUndefined(run.devVars)).toMatch(/^A=1\nBETTER_AUTH_SECRET=[A-Za-z0-9+/]{43}=$/)
        expect(run.result).toEqual(Result.succeed(undefined))
      })
    )
  )

  it.effect("adds the secret on a line of its own to a .dev.vars with no last line break", () =>
    ran({ devVars: O.some("A=1"), answers: quiet }).pipe(
      Effect.map((run) => {
        expect(run.out).toEqual([appliedSentence(2), seededSentence, secretSentence])
        expect(O.getOrUndefined(run.devVars)).toMatch(
          /^A=1\n# Written by `bun run dev` for local sign-in\.\nBETTER_AUTH_SECRET=[A-Za-z0-9+/]{43}=\n$/
        )
      })
    )
  )
})

describe("db reset", () => {
  it.effect("removes the local database, then migrates an empty one as db migrate does", () =>
    ran({
      devVars: O.none(),
      answers: quiet,
      args: ["db", "reset"],
      tree: { ".wrangler/state/v3/d1/db.sqlite": "rows" }
    }).pipe(
      Effect.map((run) => {
        expect(run.stateLeft).toBe(false)
        expect(run.runs).toEqual([
          twinRowsRun,
          applyRun,
          twinRowsRun,
          ["bun", wrangler, "d1", "execute", "--file", "seeds/organizations.sql", "DB", "--local"],
          ["bun", wrangler, "d1", "execute", "--file", "seeds/accounts.sql", "DB", "--local"]
        ])
        expect(run.out).toEqual([appliedSentence(2), seededSentence, secretSentence])
        expect(run.result).toEqual(Result.succeed(undefined))
      })
    )
  )
})

describe("db accounts", () => {
  it.effect(
    "prints the seed, each account's password hashed so Better Auth verifies it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const run = yield* ran({ devVars: O.none(), answers: quiet, args: ["db", "accounts"] })
      expect(run.result).toEqual(Result.succeed(undefined))
      expect(run.runs).toEqual([])
      const lines = A.flatMap(run.out, Str.split("\n"))
      expect(A.take(lines, 2)).toEqual([
        "-- Test accounts, written by `bun cli/src/bin.main.ts db accounts`. Applied locally by `bun run db:migrate`; never to production.",
        `-- Every account's password is '${testAccountPassword}'. Re-running it changes nothing (INSERT OR IGNORE, guarded UPDATE).`
      ])
      const hashes = A.filterMap(
        lines,
        Filter.fromPredicateOption((line) =>
          O.flatMap(O.fromNullOr(/'credential', '[^']*', '([^']+)'/.exec(line)), (found) => A.get(found, 1))
        )
      )
      expect(A.length(hashes)).toBe(A.length(seededAccounts))
      const verified = yield* Effect.forEach(
        hashes,
        (hash) => Effect.promise(() => verifyPassword({ hash, password: testAccountPassword })),
        { concurrency: 1 }
      )
      expect(A.every(verified, (ok) => ok)).toBe(true)
    })
  )
})

describe("db migrate's rules", () => {
  // As the script it replaced did (\s* reaches over the line break): an empty secret with a line after it reads as
  // one with a value, and is left empty. Kept so the port changed nothing; a fix is its own change.
  it("leaves an empty secret that has a line after it, as the script before it did", () => {
    assertNone(withSecret({ current: "BETTER_AUTH_SECRET=\nB=2\n", secret: Redacted.make("new") }))
  })

  it("counts the migrations wrangler marked applied, and none when it had none to apply", () => {
    expect(appliedCount(twoApplied.stdout)).toBe(2)
    expect(appliedCount("✅ No migrations to apply!")).toBe(0)
    // wrangler prints its table again after each migration, the ones applied so far marked again: each counts once.
    expect(
      appliedCount(
        "│ a/migration.sql │ ✅     │\n│ b/migration.sql │ 🕒️    │\n│ a/migration.sql │ ✅     │\n│ b/migration.sql │ ✅     │"
      )
    ).toBe(2)
  })

  it("adds the missing twin of each of the fourteen pairs' rows, either way, with its applied time", () => {
    expect(A.length(rehousedFolders)).toBe(14)
    expect(flatName("20261118191225_0001_init")).toBe("0001_init.sql")
    expect(folderName("20261118191225_0001_init")).toBe("20261118191225_0001_init/migration.sql")
    expect(
      Str.startsWith(
        "WITH pair(flat, folder) AS (VALUES ('0001_init.sql', '20261118191225_0001_init/migration.sql'), " +
          "('0002_column_moves.sql', '20261120112313_0002_column_moves/migration.sql'), "
      )(ledgerTwinRows)
    ).toBe(true)
    expect(
      Str.endsWith(
        "('0014_import_batch_rows.sql', '20261201022556_0014_import_batch_rows/migration.sql')), twin(name, " +
          "applied_at, source_id) AS (SELECT CASE ledger.name WHEN pair.flat THEN pair.folder ELSE pair.flat END, " +
          "ledger.applied_at, ledger.id FROM pair JOIN d1_migrations AS ledger ON ledger.name IN (pair.flat, " +
          "pair.folder)) INSERT INTO d1_migrations (name, applied_at) SELECT twin.name, twin.applied_at FROM twin " +
          "WHERE twin.name NOT IN (SELECT name FROM d1_migrations) ORDER BY twin.source_id RETURNING name"
      )(ledgerTwinRows)
    ).toBe(true)
    expect(Str.includes("UPDATE")(ledgerTwinRows)).toBe(false)
    expect(Str.includes("DELETE")(ledgerTwinRows)).toBe(false)
  })

  it.effect(
    "names the re-housed folders as migrations/ holds them, oldest first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, FileSystem.FileSystem | Path.Path> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const folder = yield* path.fromFileUrl(new URL("../../migrations", import.meta.url)).pipe(Effect.orDie)
      const listed = yield* fs.readDirectory(folder).pipe(Effect.orDie)
      expect(A.take(A.sort(listed, Order.String), 14)).toEqual(rehousedFolders)
    }, built(NodeServices.layer))
  )

  it("reads how many twin rows were added, none on a database with no ledger, and nothing from a refusal", () => {
    expect(addedRows(addedAll.stdout)).toEqual(O.some(14))
    expect(addedRows(addedNone.stdout)).toEqual(O.some(0))
    expect(addedRows(noLedgerYet.stdout)).toEqual(O.some(0))
    assertNone(addedRows('{"error":{"text":"database is locked"}}'))
    assertNone(addedRows("✘ [ERROR] something wrangler said"))
  })

  it("knows a database made by an earlier set of migrations from wrangler's words", () => {
    expect(madeByEarlierMigrations("SQLITE_ERROR: table `item` already exists")).toBe(true)
    expect(madeByEarlierMigrations("no such column: name")).toBe(false)
  })

  it("adds the secret once, fills in an empty one, and leaves the rest of the file as it is", () => {
    const file = { current: "  BETTER_AUTH_SECRET = kept", secret: Redacted.make("synthetic-migration-secret") }
    expect(Formatter.format(file)).toContain("<redacted>")
    expect(Formatter.format(file)).not.toContain("synthetic-migration-secret")
    assertNone(withSecret(file))
    assertSome(
      withSecret({ current: "A=1\nBETTER_AUTH_SECRET=", secret: Redacted.make("new") }),
      "A=1\nBETTER_AUTH_SECRET=new"
    )
    assertSome(
      withSecret({ current: "A=1", secret: Redacted.make("new") }),
      "A=1\n# Written by `bun run dev` for local sign-in.\nBETTER_AUTH_SECRET=new\n"
    )
    assertSome(
      withSecret({ current: "", secret: Redacted.make("new") }),
      "# Written by `bun run dev` for local sign-in.\nBETTER_AUTH_SECRET=new\n"
    )
  })
})
