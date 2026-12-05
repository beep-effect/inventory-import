/**
 * The page `docs/commands.md`, written from the three CLIs' help and the `package.json` files it tables: a section
 * for each CLI (its root's commands, then a table for each group), a table for each `package.json` (each line with
 * what the command it runs does), and the table of the laws of `bun run check`. Every cell is generated; the page's
 * own words sit before and after the tables (`CommandsPage.data.ts`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { CommandHelp, HelpTree } from "@beep/cli-help/HelpTree"
import { commandLine } from "@beep/cli-help/HelpTree"

import type { LineTarget, ScriptsSource } from "./CommandsPage.schema.ts"
import { PageRow, PageSection } from "./CommandsPage.schema.ts"

/** What a part of a line runs: the CLI's help, the command and the line as a person types it from the CLI's door. */
type Runs = { readonly tree: HelpTree; readonly command: CommandHelp; readonly typed: string }

/**
 * The scripts of each tabled `package.json`, by its folder from the root (empty for the root).
 *
 * @category models
 */
export type Manifests = R.ReadonlyRecord<string, R.ReadonlyRecord<string, string>>

/** The words of a line, without empty ones. */
const wordsOf = (line: string): ReadonlyArray<string> => A.filter(Str.split(Str.trim(line), " "), Str.isNonEmpty)

/** A path from a package's folder, from the root. */
const fromRoot = (options: { readonly folder: string; readonly path: string }): string =>
  Str.isEmpty(options.folder) ? options.path : `${options.folder}/${options.path}`

/** The command of a tree reached by the longest run of words that names one, and those words' count. */
const commandAt = (options: {
  readonly tree: HelpTree
  readonly words: ReadonlyArray<string>
}): O.Option<{ readonly command: CommandHelp; readonly used: number }> =>
  pipe(
    A.filterMap(
      options.tree.commands,
      Filter.fromPredicateOption((command) => {
        const after = A.drop(command.path, 1)
        return A.isReadonlyArrayEmpty(after) ||
          A.makeEquivalence(Str.Equivalence)(A.take(options.words, after.length), after)
          ? O.some({ command, used: after.length })
          : O.none()
      })
    ),
    A.match({
      onEmpty: () => O.none(),
      onNonEmpty: (found) =>
        O.some(
          A.max(
            found,
            Order.mapInput(Order.Number, (each) => each.used)
          )
        )
    })
  )

/** What a CLI is given, read from the words after its entry: the command and the words a person types. */
const runsIn = (options: { readonly target: LineTarget; readonly words: ReadonlyArray<string> }): O.Option<Runs> => {
  const words = A.filter(options.words, (word) => word !== "--")
  return O.map(commandAt({ tree: options.target.tree, words }), ({ command }): Runs => ({
    tree: options.target.tree,
    command,
    typed: A.join([options.target.tree.door, ...words], " ")
  }))
}

/** What one part of a line (between `&&`s) runs, when it runs a command of a CLI. */
const partRuns = (options: {
  readonly part: string
  readonly folder: string
  readonly targets: ReadonlyArray<LineTarget>
  readonly manifests: Manifests
}): O.Option<Runs> => {
  const words = wordsOf(options.part)
  const byBin = A.findFirst(options.targets, (target) => A.some(target.bins, (bin) => O.contains(A.head(words), bin)))
  if (O.isSome(byBin)) return runsIn({ target: byBin.value, words: A.drop(words, 1) })
  if (!O.contains(A.head(words), "bun")) return O.none()
  const afterBun = O.contains(A.get(words, 1), "run") ? A.drop(words, 2) : A.drop(words, 1)
  if (O.contains(A.head(afterBun), "--cwd"))
    return pipe(
      O.all([A.get(afterBun, 1), A.get(afterBun, 2)]),
      O.flatMap(([folder, script]) =>
        pipe(
          R.get(options.manifests, folder),
          O.flatMap((scripts) => R.get(scripts, script)),
          O.flatMap((line) => lineRuns({ line, folder, targets: options.targets, manifests: options.manifests })),
          O.filter((parts) => parts.length === 1),
          O.flatMap(A.head),
          O.flatten
        )
      )
    )
  return pipe(
    A.head(afterBun),
    O.flatMap((entry) =>
      A.findFirst(options.targets, (target) => target.entry === fromRoot({ folder: options.folder, path: entry }))
    ),
    O.flatMap((target) => runsIn({ target, words: A.drop(afterBun, 1) }))
  )
}

/**
 * What a `package.json` line runs, part by part (`a && b` has two): each part the command of a CLI it runs, or none
 * for a part that runs a tool. A line that is a single `bun run --cwd <folder> <script>` runs what that script runs,
 * when it is one part.
 *
 * **Details**
 *
 * `options.line` — The line.
 *
 * `options.folder` — Its package's folder from the root; empty for the root.
 *
 * `options.targets` — The CLIs a line may run.
 *
 * `options.manifests` — The scripts of the packages a line may hand on to.
 *
 * Returns each part's command, or none; no parts when the line runs no command of a CLI at all.
 *
 *
 * @category getters
 */
export const lineRuns = (options: {
  readonly line: string
  readonly folder: string
  readonly targets: ReadonlyArray<LineTarget>
  readonly manifests: Manifests
}): O.Option<ReadonlyArray<O.Option<Runs>>> => {
  const parts = A.map(Str.split(options.line, "&&"), (part) =>
    partRuns({ part, folder: options.folder, targets: options.targets, manifests: options.manifests })
  )
  return A.some(parts, O.isSome) ? O.some(parts) : O.none()
}

/** What a command does, as its help says it; empty when it says nothing. */
const saysOf = (command: CommandHelp): string => O.getOrElse(command.description, () => "")

/** A cell of what a line does: each command it runs with what that command does, or the line itself. */
const doesOf = (options: { readonly line: string; readonly runs: O.Option<ReadonlyArray<O.Option<Runs>>> }): string =>
  O.match(options.runs, {
    onNone: () => `Runs \`${Str.trim(options.line)}\``,
    onSome: (parts) =>
      A.join(
        A.zipWith(parts, Str.split(options.line, "&&"), (runs, part) =>
          O.match(runs, {
            onNone: () => `\`${Str.trim(part)}\``,
            onSome: ({ typed, command }) => `\`${typed}\`: ${saysOf(command)}`
          })
        ),
        "; then "
      )
  })

/** Rows by their first cell. */
const byCommand: Order.Order<PageRow> = Order.mapInput(Str.Order, (row: PageRow) => row.command)

/**
 * A `package.json`'s section: each script, sorted by name, with what it does.
 *
 * **Details**
 *
 * `options.source` — The package and the section's words.
 *
 * `options.targets` — The CLIs a line may run.
 *
 * `options.manifests` — Every tabled package's scripts, this one's among them.
 *
 * Returns the section.
 *
 *
 * @category converting
 */
export const scriptsSection = (options: {
  readonly source: ScriptsSource
  readonly targets: ReadonlyArray<LineTarget>
  readonly manifests: Manifests
}): PageSection =>
  PageSection.make({
    heading: options.source.heading,
    before: options.source.before,
    columns: ["Script", "What it does"],
    rows: A.sort(
      A.map(
        R.toEntries(O.getOrElse(R.get(options.manifests, options.source.folder), R.empty<string, string>)),
        ([name, line]) =>
          PageRow.make({
            command: `\`${options.source.run} ${name}\``,
            does: doesOf({
              line,
              runs: lineRuns({
                line,
                folder: options.source.folder,
                targets: options.targets,
                manifests: options.manifests
              })
            })
          })
      ),
      byCommand
    ),
    after: options.source.after
  })

/**
 * The laws of `bun run check`, each with what the command its line runs holds, and each law whose line runs no
 * command of a CLI.
 *
 * **Details**
 *
 * `options.laws` — Each law's name and its line in the tooling package's `package.json`.
 *
 * `options.folder` — The tooling package's folder.
 *
 * `options.targets` — The CLIs a line may run.
 *
 * `options.before` — The section's words.
 *
 * Returns the section, and the laws whose line was not read.
 *
 *
 * @category converting
 */
export const lawsSection = (options: {
  readonly laws: ReadonlyArray<readonly [string, string]>
  readonly folder: string
  readonly targets: ReadonlyArray<LineTarget>
  readonly heading: string
  readonly before: string
}): { readonly section: PageSection; readonly unresolved: ReadonlyArray<readonly [string, string]> } => {
  const read = A.map(options.laws, ([task, line]) => ({
    task,
    line,
    runs: partRuns({ part: line, folder: options.folder, targets: options.targets, manifests: {} })
  }))
  return {
    section: PageSection.make({
      heading: options.heading,
      before: options.before,
      columns: ["Law of `bun run check`", "What it holds"],
      rows: A.sort(
        A.filterMap(
          read,
          Filter.fromPredicateOption(({ task, runs }) =>
            O.map(runs, ({ command }) => PageRow.make({ command: `\`${task}\``, does: saysOf(command) }))
          )
        ),
        byCommand
      ),
      after: ""
    }),
    unresolved: A.filterMap(
      read,
      Filter.fromPredicateOption(({ task, line, runs }) =>
        O.isNone(runs) ? O.some<readonly [string, string]>([task, line]) : O.none()
      )
    )
  }
}

/** Whether `inner`'s path starts with `outer`'s and is longer. */
const isUnder: {
  (outer: CommandHelp): (inner: CommandHelp) => boolean
  (inner: CommandHelp, outer: CommandHelp): boolean
} = dual(
  2,
  (inner: CommandHelp, outer: CommandHelp): boolean =>
    inner.path.length > outer.path.length &&
    A.makeEquivalence(Str.Equivalence)(A.take(inner.path, outer.path.length), outer.path)
)

/** A command's row: its line from the door, and what it does. */
const commandRow = (options: { readonly tree: HelpTree; readonly command: CommandHelp }): PageRow =>
  PageRow.make({ command: `\`${commandLine(options)}\``, does: saysOf(options.command) })

/**
 * A CLI's sections: its root's commands, then, for each of them that holds commands, a section listing every command
 * under it, each in the order its `--help` lists them.
 *
 * **Details**
 *
 * `tree` — The CLI's help.
 *
 * Returns the sections.
 *
 *
 * @category converting
 */
export const cliSections = (tree: HelpTree): ReadonlyArray<PageSection> =>
  A.match(tree.commands, {
    onEmpty: () => [],
    onNonEmpty: (commands) => {
      const root = A.headNonEmpty(commands)
      const top = A.filter(commands, (command) => command.path.length === 2)
      const groups = A.filter(top, (group) => A.some(commands, isUnder(group)))
      return [
        PageSection.make({
          heading: `## \`${tree.door}\``,
          before: saysOf(root),
          columns: ["Command", "What it does"],
          rows: A.map(top, (command) => commandRow({ tree, command })),
          after: ""
        }),
        ...A.map(groups, (group) =>
          PageSection.make({
            heading: `### \`${commandLine({ tree, command: group })}\``,
            before: saysOf(group),
            columns: ["Command", "What it does"],
            rows: A.map(A.filter(commands, isUnder(group)), (command) => commandRow({ tree, command })),
            after: ""
          })
        )
      ]
    }
  })

/** A cell's text with its line breaks made spaces and its pipes escaped, so a row stays one line of the table. */
const cell = (text: string): string => pipe(text, Str.replaceAll("\n", " "), Str.replaceAll(/(?<!\\)\|/g, "\\|"))

/** A section as Markdown: its heading, its words, its table when it has rows, and its closing words. */
const renderSection = (section: PageSection): string =>
  A.join(
    A.filter(
      [
        section.heading,
        section.before,
        A.isReadonlyArrayEmpty(section.rows)
          ? ""
          : A.join(
              [
                `| ${section.columns[0]} | ${section.columns[1]} |`,
                "| --- | --- |",
                ...A.map(section.rows, (row) => `| ${cell(row.command)} | ${cell(row.does)} |`)
              ],
              "\n"
            ),
        section.after
      ],
      Str.isNonEmpty
    ),
    "\n\n"
  )

/**
 * The page: its start, each section, then its end.
 *
 * **Details**
 *
 * `options.start` — The words before the first section.
 *
 * `options.sections` — The sections, in order.
 *
 * `options.end` — The words after the last.
 *
 * Returns the page's text, ending in one line break.
 *
 *
 * @category converting
 */
export const renderPage = (options: {
  readonly start: string
  readonly sections: ReadonlyArray<PageSection>
  readonly end: string
}): string => A.join([options.start, ...A.map(options.sections, renderSection), options.end], "\n\n") + "\n"

/**
 * How many rows the page's tables hold.
 *
 * **Details**
 *
 * `sections` — The sections.
 *
 * Returns the count.
 *
 *
 * @category getters
 */
export const rowCount = (sections: ReadonlyArray<PageSection>): number =>
  A.reduce(sections, 0, (sum, section) => sum + section.rows.length)

/**
 * The first line, counted from 1, where two texts differ; past the shorter one's last line when one is the start of
 * the other.
 *
 * **Details**
 *
 * `committed` — The page as committed.
 *
 * `generated` — The page as generated.
 *
 * Returns the line number.
 *
 *
 * @category getters
 */
export const firstDifferingLine: {
  /**
   * Data-last. Locating a newly appended line.
   *
   * **Example** (Locating a newly appended line)
   *
   * ```ts
   * import { firstDifferingLine } from "./CommandsPage.rules.ts"
   *
   * firstDifferingLine("run\nnext")("run") // => 2
   * ```
   */
  (generated: string): (committed: string) => number
  /**
   * Data-first. Locating the first edited line.
   *
   * **Example** (Locating the first edited line)
   *
   * ```ts
   * import { firstDifferingLine } from "./CommandsPage.rules.ts"
   *
   * firstDifferingLine("run\nold", "run\nnew") // => 2
   * ```
   */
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
