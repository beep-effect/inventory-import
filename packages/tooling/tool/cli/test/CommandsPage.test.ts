/**
 * `docs commands` and its part of `docs check`: the rows a command tree carries, the page written from them sorted and
 * escaped, a stale page refused with its first differing line, the page written and then current, and the table of
 * root tasks held to `turbo.json`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import { rootCommand } from "@beep/repo-cli/Root"

import type { RepoError } from "../src/Cli.errors.ts"
import type { Repo } from "../src/Repo.service.ts"
import { commandsPage } from "../src/commands/Docs/CommandsPage.check.ts"
import { scriptRows } from "../src/commands/Docs/CommandsPage.data.ts"
import { commandRows, firstDifferingLine, renderPage, tableRows } from "../src/commands/Docs/CommandsPage.rules.ts"
import { CommandsPageFinding, CommandsRow, CommandsRows } from "../src/commands/Docs/CommandsPage.schema.ts"
import { inTree, json } from "./support/tree.ts"

const lawRow = CommandsRow.make({ table: "check", command: "`law:check`", does: "No `a || b` left" })
const zRow = CommandsRow.make({ table: "root", command: "`bun run z`", does: "Last by name" })
const aRow = CommandsRow.make({ table: "root", command: "`bun run a`", does: "First by name,\non one line" })

const tree = Command.make("beep").pipe(
  Command.annotate(CommandsRows, [zRow]),
  Command.withSubcommands([
    Command.make("law").pipe(Command.annotate(CommandsRows, [lawRow])),
    Command.make("plain"),
    Command.make("a").pipe(Command.annotate(CommandsRows, [aRow]))
  ])
)

/** `turbo.json` naming the test law and every root task the page's own data describes. */
const turbo = json({
  tasks: {
    "//#law:check": {},
    ...R.fromEntries(A.map(tableRows(scriptRows, "check"), (row) => [`//#${Str.replaceAll("`", "")(row.command)}`, {}]))
  }
})

/** A finding's case, as a word. */
const kind = CommandsPageFinding.match({
  TaskUndescribed: () => "TaskUndescribed",
  RowWithoutTask: () => "RowWithoutTask",
  Stale: () => "Stale",
  Written: () => "Written",
  Current: () => "Current"
})

describe("docs commands", () => {
  it("reads every row of the tree, the root's first, and none from a command that has none", () => {
    expect(commandRows(tree)).toEqual([zRow, lawRow, aRow])
  })

  it("sorts each table by its first cell and keeps each row on one line, its pipes escaped", () => {
    const page = tree.pipe(commandRows, renderPage)
    expect(page).toContain("| `bun run a` | First by name, on one line |\n| `bun run z` | Last by name |")
    expect(page).toContain("| `law:check` | No `a \\|\\| b` left |")
    expect(Str.endsWith("\n")(page)).toBe(true)
  })

  it("names the first line two texts differ on", () => {
    expect(firstDifferingLine("a\nb\nc", "a\nB\nc")).toBe(2)
    expect(firstDifferingLine("a\nb", "a\nb\nc")).toBe(3)
  })

  it("gives every command of the CLI's own tree one row at most per first cell of a table", () => {
    const rows = commandRows(rootCommand)
    const keys = A.map(rows, (row) => `${row.table} ${row.command}`)
    expect(A.length(A.dedupe(keys))).toBe(A.length(keys))
  })

  it.effect(
    "refuses a missing page, writes it, then holds it, and holds the root tasks to turbo.json",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const run = Effect.fnUntraced(function* (): Effect.fn.Return<
        ReadonlyArray<ReadonlyArray<string>>,
        RepoError,
        Repo
      > {
        const stale = yield* commandsPage({ root: tree, write: false })
        const written = yield* commandsPage({ root: tree, write: true })
        const current = yield* commandsPage({ root: tree, write: false })
        return A.map([stale, written, current], A.map(kind))
      })
      const runs = yield* inTree({ "turbo.json": turbo }, run())
      expect(runs).toEqual([["Stale"], ["Written"], ["Current"]])
      const missing = yield* inTree(
        { "turbo.json": json({ tasks: { "//#other:check": {} } }) },
        commandsPage({ root: tree, write: false })
      )
      expect(A.map(missing, kind)).toContain("TaskUndescribed")
      expect(A.map(missing, kind)).toContain("RowWithoutTask")
    })
  )
})
