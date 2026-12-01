/**
 * What `docs/commands.md` is written from: one row of one of its tables, kept beside the command it describes as an
 * annotation of that command (`CommandsRows`), or, for a `package.json` line that runs a tool and no command of this
 * CLI, in the page's own data (`CommandsPage.data.ts`).
 *
 * The page was one file every lane edited: each new law added its words to the one row of `bun run check`, and two
 * lanes that each added one conflicted (explorations/merge-conflicts/decisions/2026-12-01-commands-page-generated.md).
 * A row now changes in the file of its command, and the page is generated.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $RepoCliId.create("commands/Docs/CommandsPage.schema")

/**
 * The table a row is in: the root's commands, the root tasks of `bun run check`, the app's commands, or the model
 * Worker's.
 *
 * @category schemas
 */
export const CommandsTable = LiteralKit(["root", "check", "app", "model"]).pipe(
  $I.annoteSchema("CommandsTable", {
    description: "The root's commands, the root tasks of bun run check, the app's commands or the model Worker's"
  })
)

/**
 * The decoded value of `CommandsTable`.
 *
 * @category models
 */
export type CommandsTable = typeof CommandsTable.Type

/**
 * `CommandsTable` as it is written.
 *
 * @category models
 */
export declare namespace CommandsTable {
  export type Encoded = "root" | "check" | "app" | "model"
}

/**
 * One row of the page: its table, the command as its first cell shows it, and what the command does, both Markdown.
 *
 * @category schemas
 */
export class CommandsRow extends S.Class<CommandsRow, { readonly brand: unique symbol }>($I`CommandsRow`)(
  {
    table: CommandsTable.pipe(S.annotateKey({ description: "The table the row is in" })),
    command: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The first cell: the command as it is typed, in Markdown (`bun run check`)" })
    ),
    does: S.NonEmptyString.pipe(S.annotateKey({ description: "The second cell: what it does, in Markdown" }))
  },
  $I.annote("CommandsRow", { description: "One row of docs/commands.md: its table, the command and what it does" })
) {}

/**
 * `CommandsRow` as it is written.
 *
 * @category models
 */
export declare namespace CommandsRow {
  export interface Encoded {
    readonly table: CommandsTable.Encoded
    readonly command: string
    readonly does: string
  }
}

/**
 * The rows a command gives the page, as an annotation of the command (`Command.annotate(CommandsRows, [...])`); a
 * command with none gives none.
 *
 * @category annotations
 */
export const CommandsRows = Context.Reference<ReadonlyArray<CommandsRow>>($I`CommandsRows`, {
  defaultValue: () => []
})

/**
 * What `docs check` and `docs commands` find in the page: a root task of `turbo.json` with no row, a row of the check
 * table that names no root task, a page that differs from what is generated (and its first differing line), the page
 * written, or the page as generated.
 *
 * @category schemas
 */
export const CommandsPageFinding = S.TaggedUnion({
  TaskUndescribed: {
    task: S.String.pipe(S.annotateKey({ description: "The root task of turbo.json the check table has no row for" }))
  },
  RowWithoutTask: {
    command: S.String.pipe(S.annotateKey({ description: "The check table's first cell, which names no root task" }))
  },
  Stale: {
    file: S.String.pipe(S.annotateKey({ description: "The page, from the repository's root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The first line that differs, counted from 1" }))
  },
  Written: {
    file: S.String.pipe(S.annotateKey({ description: "The page, from the repository's root" })),
    rows: S.Int.pipe(S.annotateKey({ description: "How many rows it holds" }))
  },
  Current: {
    file: S.String.pipe(S.annotateKey({ description: "The page, from the repository's root" })),
    rows: S.Int.pipe(S.annotateKey({ description: "How many rows it holds" }))
  }
}).pipe(
  $I.annoteSchema("CommandsPageFinding", {
    description: "A root task with no row, a row with no task, a stale page, the page written, or the page current"
  })
)

/**
 * The decoded value of `CommandsPageFinding`.
 *
 * @category models
 */
export type CommandsPageFinding = typeof CommandsPageFinding.Type

/**
 * `CommandsPageFinding` as it is written.
 *
 * @category models
 */
export declare namespace CommandsPageFinding {
  export type TaskUndescribed = Extract<CommandsPageFinding, { readonly _tag: "TaskUndescribed" }>
  export namespace TaskUndescribed {
    export interface Encoded {
      readonly _tag: "TaskUndescribed"
      readonly task: string
    }
  }
  export type RowWithoutTask = Extract<CommandsPageFinding, { readonly _tag: "RowWithoutTask" }>
  export namespace RowWithoutTask {
    export interface Encoded {
      readonly _tag: "RowWithoutTask"
      readonly command: string
    }
  }
  export type Stale = Extract<CommandsPageFinding, { readonly _tag: "Stale" }>
  export namespace Stale {
    export interface Encoded {
      readonly _tag: "Stale"
      readonly file: string
      readonly line: number
    }
  }
  export type Written = Extract<CommandsPageFinding, { readonly _tag: "Written" }>
  export namespace Written {
    export interface Encoded {
      readonly _tag: "Written"
      readonly file: string
      readonly rows: number
    }
  }
  export type Current = Extract<CommandsPageFinding, { readonly _tag: "Current" }>
  export namespace Current {
    export interface Encoded {
      readonly _tag: "Current"
      readonly file: string
      readonly rows: number
    }
  }
  export type Encoded =
    | TaskUndescribed.Encoded
    | RowWithoutTask.Encoded
    | Stale.Encoded
    | Written.Encoded
    | Current.Encoded
}

/**
 * One table of the page: which rows it holds, its two headings, and the words before it (none when empty).
 *
 * @category schemas
 */
export class CommandsPageTable extends S.Class<CommandsPageTable, { readonly brand: unique symbol }>(
  $I`CommandsPageTable`
)(
  {
    table: CommandsTable.pipe(S.annotateKey({ description: "Which rows the table holds" })),
    heading: S.Tuple([S.NonEmptyString, S.NonEmptyString]).pipe(
      S.annotateKey({ description: "The headings of its two columns, in Markdown" })
    ),
    before: S.String.pipe(S.annotateKey({ description: "The words before the table, in Markdown; empty for none" }))
  },
  $I.annote("CommandsPageTable", { description: "One table of docs/commands.md: its rows, headings and lead-in" })
) {}

/**
 * `CommandsPageTable` as it is written.
 *
 * @category models
 */
export declare namespace CommandsPageTable {
  export interface Encoded {
    readonly table: CommandsTable.Encoded
    readonly heading: readonly [string, string]
    readonly before: string
  }
}
