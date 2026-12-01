/**
 * The page `docs/commands.md`, written from its rows: every row a command of the tree carries (`CommandsRows`), with
 * the page's own rows, each table sorted by its first cell. Sorted, two lanes that each add a row add it at two
 * places, and the generated page merges as the commands' files do.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"
import type * as Command from "effect/cli/Command"

import { pageEnd, pageStart, pageTables, scriptRows } from "./CommandsPage.data.ts"
import type { CommandsRow, CommandsTable } from "./CommandsPage.schema.ts"
import { CommandsRows } from "./CommandsPage.schema.ts"

/**
 * Every row a command and the commands under it carry, the command's own first.
 *
 * @param command - The root of the tree.
 * @returns The rows, in the tree's order.
 * @category rules
 */
export const commandRows = (command: Command.Command.Any): ReadonlyArray<CommandsRow> =>
  A.appendAll(
    Context.get(command.annotations, CommandsRows),
    A.flatMap(command.subcommands, (group) => A.flatMap(group.commands, commandRows))
  )

/** A row's order in its table: by its first cell. */
const byCommand: Order.Order<CommandsRow> = Order.mapInput(Str.Order, (row: CommandsRow) => row.command)

/**
 * The rows of one table, the tree's and the page's own, sorted by their first cell.
 *
 * @param rows - Every row.
 * @param table - The table.
 * @returns That table's rows, sorted.
 * @category rules
 */
export const tableRows: {
  (table: CommandsTable): (rows: ReadonlyArray<CommandsRow>) => ReadonlyArray<CommandsRow>
  (rows: ReadonlyArray<CommandsRow>, table: CommandsTable): ReadonlyArray<CommandsRow>
} = dual(2, (rows: ReadonlyArray<CommandsRow>, table: CommandsTable): ReadonlyArray<CommandsRow> =>
  pipe(
    rows,
    A.filter((row) => row.table === table),
    A.sort(byCommand)
  )
)

/** A cell's text with its line breaks made spaces and its pipes escaped, so a row stays one line of the table. */
const cell = (text: string): string => pipe(text, Str.replaceAll("\n", " "), Str.replaceAll(/(?<!\\)\|/g, "\\|"))

/** One table: its heading row, its rule, and a line per row. */
const renderTable: {
  (heading: readonly [string, string]): (rows: ReadonlyArray<CommandsRow>) => string
  (rows: ReadonlyArray<CommandsRow>, heading: readonly [string, string]): string
} = dual(2, (rows: ReadonlyArray<CommandsRow>, heading: readonly [string, string]): string =>
  A.join(
    A.appendAll(
      [`| ${heading[0]} | ${heading[1]} |`, "| --- | --- |"],
      A.map(rows, (row) => `| ${cell(row.command)} | ${cell(row.does)} |`)
    ),
    "\n"
  )
)

/**
 * Every row of the page: the tree's and the page's own.
 *
 * @param root - The CLI's root command.
 * @returns Every row.
 * @category rules
 */
export const pageRows = (root: Command.Command.Any): ReadonlyArray<CommandsRow> =>
  A.appendAll(commandRows(root), scriptRows)

/**
 * The page as it is generated from its rows: the start, each table with the words before it, then the end.
 *
 * @param rows - Every row of the page.
 * @returns The page's text, ending in one line break.
 * @category rules
 */
export const renderPage = (rows: ReadonlyArray<CommandsRow>): string =>
  A.join(
    [
      pageStart,
      ...A.map(pageTables, (table) =>
        A.join(
          A.filter([table.before, renderTable(tableRows(rows, table.table), table.heading)], Str.isNonEmpty),
          "\n\n"
        )
      ),
      pageEnd
    ],
    "\n\n"
  ) + "\n"

/**
 * The first line, counted from 1, where two texts differ; past the shorter one's last line when one is the start of
 * the other.
 *
 * @param committed - The page as committed.
 * @param generated - The page as generated.
 * @returns The line number.
 * @category rules
 */
export const firstDifferingLine: {
  (generated: string): (committed: string) => number
  (committed: string, generated: string): number
} = dual(2, (committed: string, generated: string): number => {
  const left = Str.split(committed, "\n")
  const right = Str.split(generated, "\n")
  return pipe(
    A.zip(left, right),
    A.findFirstIndex(([a, b]) => a !== b),
    O.match({
      onNone: () => Math.min(A.length(left), A.length(right)) + 1,
      onSome: (index) => index + 1
    })
  )
})

/**
 * The root tasks a row of the check table names: its first cell's text in backticks.
 *
 * @param row - A row of the check table.
 * @returns The task it names.
 * @category rules
 */
export const rowTask = (row: CommandsRow): string => pipe(row.command, Str.replaceAll("`", ""), Str.trim)
