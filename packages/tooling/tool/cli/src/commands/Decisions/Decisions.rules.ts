/**
 * The decisions' pure rules: which files are logs and which are decisions, what a decision's frontmatter says, and
 * how the entries a branch added to a frozen log are cut into files, word for word.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Frontmatter } from "../../Text.schema.ts"
import { Decision, DecisionFile, DecisionFileName, LogName } from "./Decisions.schema.ts"

/**
 * The file names of a log: a packet's decisions, and a goal's field verdicts.
 *
 * @category constants
 */
export const logNames: ReadonlyArray<string> = LogName.literals

/** What a log's entries become: the folder beside it they go to, and the type each file is given. */
const logEntries: (name: LogName) => { readonly folder: string; readonly type: string } = LogName.match({
  "DECISIONS.md": () => ({ folder: "decisions", type: "Decision" }),
  "VERDICTS.md": () => ({ folder: "verdicts", type: "Verdict" })
})

/**
 * What the entries of a log become, a decisions log's for a file of any other name.
 *
 * @category getters
 */
export const logEntriesOf = (log: string): { readonly folder: string; readonly type: string } =>
  O.match(S.decodeUnknownOption(LogName)(baseName(log)), {
    onNone: () => logEntries("DECISIONS.md"),
    onSome: logEntries
  })

/**
 * The last segment of a path.
 *
 * @category getters
 */
export const baseName = (file: string): string =>
  pipe(
    Str.split("/")(file),
    A.last,
    O.getOrElse(() => file)
  )

/**
 * The slug of a decision file, `<date>-<slug>.md`: its name without the date and `.md`, what a `decision:` pointer names.
 *
 * @category getters
 */
export const slugOfFile = (file: string): string =>
  pipe(baseName(file), Str.replace(/^\d{4}-\d{2}-\d{2}-/, ""), Str.replace(/\.md$/, ""))

/**
 * The folder of a path; "" for a file at the root.
 *
 * @category getters
 */
export const folderOf = (file: string): string => pipe(Str.split("/")(file), A.dropRight(1), A.join("/"))

/**
 * Whether the path is a log.
 *
 * @category predicates
 */
export const isLog = (file: string): boolean => A.contains(logNames, baseName(file))

/**
 * Whether the path is a file of a `decisions/` folder.
 *
 * @category predicates
 */
export const isDecisionFile = (file: string): boolean => S.is(DecisionFile)(file)

/**
 * Whether a decision file is named `<date>-<slug>.md`.
 *
 * @category predicates
 */
export const isNamed = (file: string): boolean => S.is(DecisionFileName)(baseName(file))

/**
 * The folder a log's entries go to: `decisions` beside `DECISIONS.md`, `verdicts` beside `VERDICTS.md`.
 *
 * @category getters
 */
export const folderFor = (log: string): string => {
  const folder = folderOf(log)
  const name = logEntriesOf(log).folder
  return Str.isEmpty(folder) ? name : `${folder}/${name}`
}

/**
 * The value of one field of a file's frontmatter (`Frontmatter`); none when the file has no frontmatter or no such field.
 *
 * @category getters
 */
export const field: (name: string) => (text: string) => O.Option<string> = (name) => (text) =>
  O.flatMap(S.decodeOption(Frontmatter)(text), R.get(name))

/**
 * A decision file's frontmatter, decoded as a `Decision`; none when a field is missing or its state is no state.
 *
 * @category getters
 */
export const decisionOf = (input: { readonly file: string; readonly text: string }): O.Option<Decision> =>
  O.flatMap(
    O.all({
      title: field("title")(input.text),
      date: field("date")(input.text),
      state: field("state")(input.text)
    }),
    (said) => S.decodeUnknownOption(Decision)({ file: input.file, ...said })
  )

/**
 * A title as a file's slug: lower case, a hyphen for each run of anything else, sixty characters at most.
 *
 * @category getters
 */
export const slugOf = (title: string): string => {
  const whole = pipe(Str.toLowerCase(title), Str.replace(/[^a-z0-9]+/g, "-"), Str.replace(/^-+|-+$/g, ""))
  const words = Str.split("-")(whole)
  const fitting = A.filter(
    A.map(words, (_, index) => A.join(A.take(words, index + 1), "-")),
    (start) => Str.length(start) <= 60
  )
  return pipe(
    A.last(fitting),
    O.filter(Str.isNonEmpty),
    O.getOrElse(() => "entry")
  )
}

/**
 * An entry a branch added to a log: its heading's words, its day when the heading names one, and its lines.
 *
 * @category models
 */
export interface DecisionEntry {
  readonly title: string
  readonly date: O.Option<string>
  readonly body: ReadonlyArray<string>
}

/**
 * What was added to a log: whole entries, the rows added to a table above them, and the first added line that is
 * neither, when there is one.
 *
 * @category models
 */
export interface Added {
  readonly entries: ReadonlyArray<DecisionEntry>
  readonly rows: ReadonlyArray<string>
  readonly stray: O.Option<string>
}

/** Whether the line is a row of a table, its heading and the rule under it included. */
const isRow = (line: string): boolean => Str.startsWith("|")(Str.trim(line))

/** The line under a table's heading: `| --- | :-: |`. */
const isRule = (line: string): boolean => /^\|(\s*:?-+:?\s*\|)+$/.test(Str.trim(line))

/** A row's cells, trimmed, a `\|` read as the bar it stands for. */
const cellsOf = (row: string): ReadonlyArray<string> => {
  const line = Str.trim(row)
  const parts = A.drop(Str.split(/(?<!\\)\|/)(line), 1)
  return A.map(Str.endsWith("|")(line) ? A.dropRight(parts, 1) : parts, (cell) =>
    Str.trim(Str.replaceAll("\\|", "|")(cell))
  )
}

/**
 * A row a branch added to a table of a log, as an entry: its title is the row's first cell, its day the first one the
 * row names, and its body each cell that holds something under its column's heading, word for word. None when the
 * log has no such row under a heading and its rule, when the row has more or fewer cells than the heading, or when
 * its first cell is empty: such a row is not one decision.
 *
 * **Example** (Reading a decision and its owner from a table row)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { rowEntry } from "./Decisions.rules.ts"
 *
 * const log = "| Decision | Who decided |\n| --- | --- |\n| Sure fixes | same |\n"
 * const entry = rowEntry(log)("| Sure fixes | same |")
 * O.map(entry, (value) => value.body) // => O.some(["**Decision:** Sure fixes", "", "**Who decided:** same"])
 * ```
 *
 * @category getters
 */
export const rowEntry: (log: string) => (row: string) => O.Option<DecisionEntry> = (log) => {
  const lines = Str.split("\n")(log)
  return (row) =>
    pipe(
      A.findFirstIndex(lines, (line) => line === row),
      O.flatMap((index) => {
        const above = A.takeWhile(A.reverse(A.take(lines, index)), isRow)
        const ruled = pipe(A.get(above, A.length(above) - 2), O.exists(isRule))
        return ruled ? A.last(above) : O.none()
      }),
      O.map(cellsOf),
      O.flatMap((headings) => {
        const cells = cellsOf(row)
        const title = pipe(
          A.head(cells),
          O.getOrElse(() => "")
        )
        if (A.length(cells) !== A.length(headings) || Str.isEmpty(title)) return O.none()
        const said = A.filter(A.zip(headings, cells), ([, cell]) => Str.isNonEmpty(cell))
        return O.some<DecisionEntry>({
          title,
          date: O.fromNullishOr(/\d{4}-\d{2}-\d{2}/.exec(row)?.[0]),
          body: A.intersperse(
            A.map(said, ([heading, cell]) => `**${heading}:** ${cell}`),
            ""
          )
        })
      })
    )
}

/** How deep a heading is; 0 for a line that is not one. */
const depth = (line: string): number => Str.length(/^#{1,6}(?= )/.exec(line)?.[0] ?? "")

/** A heading's words: without its marks, a number it starts with, and the day it names. */
const titleOf = (heading: string): string =>
  pipe(
    heading,
    Str.replace(/^#+ +/, ""),
    Str.replace(/^\d+[a-z]?\. +/, ""),
    Str.replace(/^\d{4}-\d{2}-\d{2}\s*[—–:-]\s*/, ""),
    Str.replace(/[ ,]*\(?\d{4}-\d{2}-\d{2}\)?(?=[^0-9]*$)/, ""),
    Str.trim
  )

/** The lines without the blank ones they start and end with. */
const trimmedLines = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
  pipe(
    A.dropWhile(lines, (line) => Str.isEmpty(Str.trim(line))),
    A.reverse,
    A.dropWhile((line) => Str.isEmpty(Str.trim(line))),
    A.reverse
  )

/**
 * Cuts the lines a branch added to a log into entries: an entry starts at a heading as deep as the first added
 * heading, or shallower, and runs to the next. A line that is not blank before the first heading belongs to no entry.
 *
 * @category getters
 */
export const entriesOf = (added: ReadonlyArray<string>): Added => {
  const level = pipe(
    A.findFirst(added, (line) => depth(line) > 0),
    O.map(depth),
    O.getOrElse(() => 0)
  )
  const starts = (line: string): boolean => depth(line) > 0 && depth(line) <= level
  const before = A.takeWhile(added, (line) => !starts(line))
  const groups = A.reduce(A.drop(added, A.length(before)), A.empty<ReadonlyArray<string>>(), (sofar, line) =>
    starts(line)
      ? A.append(sofar, A.of(line))
      : pipe(
          A.last(sofar),
          O.match({
            onNone: () => sofar,
            onSome: (group) => A.append(A.dropRight(sofar, 1), A.append(group, line))
          })
        )
  )
  const aRow = (line: string): boolean => isRow(line) && !isRule(line)
  return {
    rows: A.filter(before, aRow),
    stray: A.findFirst(before, (line) => Str.isNonEmpty(Str.trim(line)) && !aRow(line)),
    entries: A.flatMap(groups, (group) =>
      pipe(
        A.head(group),
        O.map((heading): DecisionEntry => ({
          title: titleOf(heading),
          date: O.fromNullishOr(/\d{4}-\d{2}-\d{2}/.exec(heading)?.[0]),
          body: trimmedLines(A.drop(group, 1))
        })),
        O.toArray
      )
    )
  }
}

/**
 * The lines a unified diff with no context adds, and the first line it takes away, when it takes one. A line taken
 * away and added again as it was is neither: git shows a last line so when it had no line break and has one now.
 *
 * @category getters
 */
export const diffLines = (
  diff: string
): { readonly added: ReadonlyArray<string>; readonly removed: O.Option<string> } => {
  const lines = A.dropWhile(Str.split("\n")(diff), (line) => !Str.startsWith("@@")(line))
  const taken = A.map(A.filter(lines, Str.startsWith("-")), Str.slice(1))
  const given = A.flatMap(lines, (line) =>
    Str.startsWith("+")(line) ? A.of(Str.slice(1)(line)) : Str.startsWith("@@")(line) ? A.of("") : A.empty<string>()
  )
  const settled = A.reduce(taken, { added: given, removed: A.empty<string>() }, (sofar, line) =>
    pipe(
      A.findFirstIndex(sofar.added, (other) => other === line),
      O.match({
        onNone: () => ({ added: sofar.added, removed: A.append(sofar.removed, line) }),
        onSome: (index) => ({ added: A.remove(sofar.added, index), removed: sofar.removed })
      })
    )
  )
  return { added: settled.added, removed: A.head(settled.removed) }
}

/**
 * A decision or verdict file's text: its frontmatter, then the entry's own lines, word for word.
 *
 * @category getters
 */
export const fileText = (file: {
  readonly entry: DecisionEntry
  readonly date: string
  readonly type: string
}): string => {
  const title = pipe(file.entry.title, Str.replaceAll("\\", "\\\\"), Str.replaceAll('"', '\\"'))
  return `${A.join(
    A.appendAll(
      ["---", `type: ${file.type}`, `title: "${title}"`, `date: ${file.date}`, "state: answered", "---", ""],
      file.entry.body
    ),
    "\n"
  )}\n`
}
