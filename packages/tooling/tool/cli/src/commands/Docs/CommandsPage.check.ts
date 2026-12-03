/**
 * The part of `docs check` that holds `docs/commands.md` to what is generated, and `docs commands --write`, which
 * writes it: the page is written from the commands' own rows (`CommandsPage.rules.ts`), every law (a task of the
 * tooling package's `turbo.json`, or a root task of the root's) has a row in the table of laws, and every row of that
 * table names one.
 *
 * Lanes no longer edit the page; each changes its command's row beside the command
 * (explorations/merge-conflicts/decisions/2026-12-01-commands-page-generated.md).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Command from "effect/cli/Command"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { taskNameOf } from "../../Turbo.schema.ts"
import { rootLaws } from "../Check/CheckLaws.command.ts"
import { firstDifferingLine, pageRows, renderPage, rowTask, tableRows } from "./CommandsPage.rules.ts"
import { CommandsPageFinding } from "./CommandsPage.schema.ts"

/** The page, from the repository's root. */
const page = "docs/commands.md"

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const commandsPageSentence: (finding: CommandsPageFinding) => Line = CommandsPageFinding.match({
  TaskUndescribed: ({ task }) =>
    err(
      `docs:check FAIL  the law ${task} has no row in ${page}'s table of the laws of bun run check. Give its command a\n` +
        `    row of the table "check" (Command.annotate(CommandsRows, [...]) beside the command), then run\n` +
        "    bun run beep docs commands --write."
    ),
  RowWithoutTask: ({ command }) =>
    err(
      `docs:check FAIL  the row ${command} of ${page}'s table of the laws of bun run check names no law. Name the\n` +
        "    task in backticks, or move the row to the table it belongs to."
    ),
  Stale: ({ file, line }) =>
    err(
      `docs:check FAIL  ${file} is not what the commands' own words make of it, from line ${line}. It is generated:\n` +
        "    run bun run beep docs commands --write, and change a command's words beside the command, never the page."
    ),
  Written: ({ file, rows }) => out(`docs commands: wrote ${file}, ${rows} rows`),
  Current: ({ file, rows }) => out(`docs:check OK  ${file} is what its ${rows} rows make, each beside its command`)
})

/**
 * The page against what is generated from the tree's rows, and the table of laws against the laws; with
 * `write`, the page is written when it differs.
 *
 * @param input - The CLI's root command, and whether to write the page.
 * @returns The findings: a task or row out of place, then the page stale, written or current.
 * @category rules
 */
export const commandsPage = Effect.fn("CommandsPage.check")(function* (input: {
  readonly root: Command.Command.Any
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<CommandsPageFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const rows = pageRows(input.root)
  const laws = yield* rootLaws()
  const tasks = A.map(laws, taskNameOf)
  const named = A.map(tableRows(rows, "check"), rowTask)
  const placement = A.appendAll(
    A.map(
      A.filter(A.dedupe(tasks), (task) => !A.contains(named, task)),
      (task) => CommandsPageFinding.cases.TaskUndescribed.make({ task })
    ),
    A.map(
      A.filter(tableRows(rows, "check"), (row) => !A.contains(tasks, rowTask(row))),
      (row) => CommandsPageFinding.cases.RowWithoutTask.make({ command: row.command })
    )
  )
  const generated = renderPage(rows)
  const file = repo.join(repo.root, page)
  const present = yield* repo.exists(file)
  const committed = present ? yield* repo.text(file) : ""
  const counted = A.length(rows)
  if (committed === generated) {
    return A.append(placement, CommandsPageFinding.cases.Current.make({ file: page, rows: counted }))
  }
  if (input.write) {
    yield* repo.write(file, generated)
    return A.append(placement, CommandsPageFinding.cases.Written.make({ file: page, rows: counted }))
  }
  return A.append(
    placement,
    CommandsPageFinding.cases.Stale.make({ file: page, line: firstDifferingLine(committed, generated) })
  )
})
