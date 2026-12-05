/**
 * What `docs/commands.md` is written from: the three CLIs' help (`@beep/cli-help`), the lines of the `package.json`
 * files it tables, and its own prose. Every row is generated: a command's cell is its line from the CLI's door, and
 * what it does is its `--help` description
 * (explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md). What a
 * line that runs a tool does is said in the page's prose
 * (explorations/ideal-architecture/decisions/2026-12-03-a-tool-lines-words-are-prose-on-the-commands-page.md).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { HelpTree } from "@beep/cli-help/HelpTree"

import { $I } from "../../internal/identity.ts"

/**
 * One generated row of docs/commands.md
 *
 * **Details**
 *
 * One row of a generated table: its two cells, in Markdown.
 *
 * @category models
 */
export class PageRow extends S.Opaque<PageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    command: S.NonEmptyString.pipe(S.annotateKey({ description: "The first cell: what is typed, in backticks" })),
    does: S.String.pipe(S.annotateKey({ description: "The second cell: what it does, from --help" }))
  }).pipe($I.annotate("PageRow", { description: "One generated row of docs/commands.md" }))
) {}
export declare namespace PageRow {
  /**
   * The encoded value of `PageRow`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly command: string
    readonly does: string
  }
}

/**
 * One section of docs/commands.md
 *
 * **Details**
 *
 * One section of the page: its heading, the words before its table, and the table, which may have no rows.
 *
 * @category models
 */
export class PageSection extends S.Opaque<PageSection, { readonly brand: unique symbol }>()(
  S.Struct({
    heading: S.String.pipe(S.annotateKey({ description: "The section's heading line in Markdown; empty for none" })),
    before: S.String.pipe(S.annotateKey({ description: "The words before the table, in Markdown; empty for none" })),
    columns: S.Tuple([S.NonEmptyString, S.NonEmptyString]).pipe(
      S.annotateKey({ description: "The headings of the table's two columns" })
    ),
    rows: S.Array(PageRow).pipe(S.annotateKey({ description: "The table's rows; none leaves the table out" })),
    after: S.String.pipe(S.annotateKey({ description: "The words after the table, in Markdown; empty for none" }))
  }).pipe($I.annotate("PageSection", { description: "One section of docs/commands.md" }))
) {}
export declare namespace PageSection {
  /**
   * The encoded value of `PageSection`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly heading: string
    readonly before: string
    readonly columns: readonly [string, string]
    readonly rows: ReadonlyArray<PageRow.Encoded>
    readonly after: string
  }
}

/**
 * A package.json the commands page tables
 *
 * **Details**
 *
 * A `package.json` whose lines the page tables, with the section's words.
 *
 * @category models
 */
export class ScriptsSource extends S.Opaque<ScriptsSource, { readonly brand: unique symbol }>()(
  S.Struct({
    folder: S.String.pipe(S.annotateKey({ description: "The package's folder from the root; empty for the root" })),
    heading: S.NonEmptyString.pipe(S.annotateKey({ description: "The section's heading line in Markdown" })),
    run: S.NonEmptyString.pipe(
      S.annotateKey({ description: "What is typed before a script's name: bun run, bun run --cwd apps/model" })
    ),
    before: S.String.pipe(S.annotateKey({ description: "The words before the table; empty for none" })),
    after: S.String.pipe(
      S.annotateKey({ description: "The words after the table, on the lines that run a tool; empty for none" })
    )
  }).pipe($I.annotate("ScriptsSource", { description: "A package.json the commands page tables" }))
) {}
export declare namespace ScriptsSource {
  /**
   * The encoded value of `ScriptsSource`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly folder: string
    readonly heading: string
    readonly run: string
    readonly before: string
    readonly after: string
  }
}

/**
 * A CLI a package.json line may run
 *
 * **Details**
 *
 * A CLI the page reaches through a `package.json` line: its entry from the root, the names a line may call it by, and
 * its help.
 *
 * @category models
 */
export class LineTarget extends S.Opaque<LineTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    entry: S.NonEmptyString.pipe(S.annotateKey({ description: "The CLI's bin.main.ts, from the root" })),
    bins: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The names a package's line may run it by: beep-cli" })
    ),
    // The CLI's help: a class schema keeps its brand here only without a key annotation.
    tree: HelpTree
  }).pipe($I.annotate("LineTarget", { description: "A CLI a package.json line may run" }))
) {}
export declare namespace LineTarget {
  /**
   * The encoded value of `LineTarget`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly entry: string
    readonly bins: ReadonlyArray<string>
    readonly tree: HelpTree.Encoded
  }
}

/**
 * What the commands page's check finds
 *
 * **Details**
 *
 * What the page's part of `docs check` finds: a law whose line runs no command of a CLI, or the page stale, written
 * or current.
 *
 * @category models
 */
export const CommandsPageFinding = S.TaggedUnion({
  LawUnresolved: {
    task: S.String.pipe(S.annotateKey({ description: "The law" })),
    line: S.String.pipe(S.annotateKey({ description: "Its line in the tooling package's package.json" }))
  },
  Stale: {
    file: S.String.pipe(S.annotateKey({ description: "The page, from the repository's root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The first line that differs, counted from 1" }))
  },
  Written: {
    file: S.String.pipe(S.annotateKey({ description: "The page, from the repository's root" })),
    rows: S.Int.pipe(S.annotateKey({ description: "How many rows its tables hold" }))
  },
  Current: {
    file: S.String.pipe(S.annotateKey({ description: "The page, from the repository's root" })),
    rows: S.Int.pipe(S.annotateKey({ description: "How many rows its tables hold" }))
  }
}).pipe($I.annotate("CommandsPageFinding", { description: "What the commands page's check finds" }))
export type CommandsPageFinding = typeof CommandsPageFinding.Type
/** Each case of `CommandsPageFinding`, and the encoded values written out. */
export declare namespace CommandsPageFinding {
  export type LawUnresolved = Extract<CommandsPageFinding, { readonly _tag: "LawUnresolved" }>
  export namespace LawUnresolved {
    export interface Encoded {
      readonly _tag: "LawUnresolved"
      readonly task: string
      readonly line: string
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
  export type Encoded = LawUnresolved.Encoded | Stale.Encoded | Written.Encoded | Current.Encoded
}
