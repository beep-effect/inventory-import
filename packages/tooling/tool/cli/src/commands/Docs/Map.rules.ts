/**
 * The pure rules of the map page: each kind's guide against the laws and the files there are, each document's row from
 * its frontmatter, each law and standard with no reach, and the page made of the rows.
 *
 * **Details**
 *
 * decision: each-law-and-standard-names-its-reach-on-itself
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Command from "effect/cli/Command"

import type { KindGuide } from "../Laws/KindGuides.schema.ts"
import { endingOf } from "../Laws/Kinds.schema.ts"
import { LawReach, Reach } from "../Laws/Reach.schema.ts"
import { frontmatterOf } from "./Corpus.rules.ts"
import { Frontmatter } from "./Corpus.schema.ts"
import { foldersSection, kindsBefore, lawsBefore, mapStart, standardsBefore } from "./Map.data.ts"
import type { KindRow } from "./Map.schema.ts"
import { DocumentRow, LawRow, MapFinding, StandardRow } from "./Map.schema.ts"
import { closingOf, numberedRules } from "./RuleChecks.rules.ts"
import { RuleClosing } from "./RuleChecks.schema.ts"

/**
 * What a guide names that is wrong: each law `bun run beep laws` does not have, then its file to copy when that is not
 * there or is of another kind.
 *
 * **Example** (Accepting a guide whose law exists and whose example file is present)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 * import * as O from "effect/Option"
 * import { KindGuide } from "../Laws/KindGuides.schema.ts"
 * import { guideFindings } from "./Map.rules.ts"
 *
 * const file = "packages/a/src/Thing.view.ts"
 * const guide = KindGuide.make({ copy: O.some(file), laws: ["block-files"] })
 * guideFindings({ kind: "view", guide, laws: HashSet.make("block-files"), present: HashSet.make(file) }) // => []
 * ```
 *
 * @category getters
 */
export const guideFindings = (input: {
  readonly kind: string
  readonly guide: KindGuide
  readonly laws: HashSet.HashSet<string>
  readonly present: HashSet.HashSet<string>
}): ReadonlyArray<MapFinding> => {
  const unknown = A.map(
    A.filter(input.guide.laws, (law) => !HashSet.has(input.laws, law)),
    (law) => MapFinding.cases.LawUnknown.make({ kind: input.kind, law })
  )
  const copied = O.match(input.guide.copy, {
    onNone: A.empty<MapFinding>,
    onSome: (file) => {
      if (!HashSet.has(input.present, file)) return [MapFinding.cases.CopyMissing.make({ kind: input.kind, file })]
      const ending = O.getOrElse(endingOf(file), () => "")
      return ending === input.kind
        ? A.empty<MapFinding>()
        : [MapFinding.cases.CopyOtherKind.make({ kind: input.kind, file, ending })]
    }
  })
  return A.appendAll(unknown, copied)
}

/** A frontmatter field's text: the value when it is text, empty otherwise. */
const fieldOf: {
  (key: string): (frontmatter: Frontmatter) => string
  (frontmatter: Frontmatter, key: string): string
} = dual(2, (frontmatter: Frontmatter, key: string): string =>
  Frontmatter.match(frontmatter, {
    Absent: () => "",
    Mapping: ({ fields }) =>
      R.get(fields, key).pipe(
        O.filter(P.isString),
        O.getOrElse(() => "")
      ),
    NotMapping: () => "",
    Unparsed: () => ""
  })
)

/**
 * A document's row from its file and frontmatter: its title, or the file's name when it has none, and its description.
 *
 * **Example** (Falling back to the filename when the document omits its title)
 *
 * ```ts
 * import { frontmatterOf } from "./Corpus.rules.ts"
 * import { documentRow } from "./Map.rules.ts"
 *
 * const frontmatter = frontmatterOf("---\ntype: Standard\ndescription: Shape rules\n---\n")
 * const row = documentRow({ file: "docs/standards/shapes.md", frontmatter })
 * const fields = [row.title, row.description]
 * fields // => ["shapes.md", "Shape rules"]
 * ```
 *
 * @category converting
 */
export const documentRow = (input: { readonly file: string; readonly frontmatter: Frontmatter }): DocumentRow =>
  DocumentRow.make({
    file: input.file,
    title: pipe(fieldOf(input.frontmatter, "title"), (title) =>
      Str.isEmpty(title) ? O.getOrElse(A.last(Str.split(input.file, "/")), () => input.file) : title
    ),
    description: fieldOf(input.frontmatter, "description")
  })

/**
 * A standard's row from its file and text: its document's row, and its numbered rules counted by how each ends. A rule
 * whose last closing line is of neither form is counted, and `docs check` refuses it.
 *
 * **Example** (Counting checked and judged rules separately)
 *
 * ```ts
 * import { standardRow } from "./Map.rules.ts"
 *
 * const text = "## SH-1. First\n\nCheck: `bun run beep laws shapes`\n\n## SH-2. Second\n\nJudged: the reviewer\n"
 * const row = standardRow({ file: "docs/standards/shapes.md", text })
 * const fields = [row.rules, row.checked, row.judged]
 * fields // => [2, 1, 1]
 * ```
 *
 * @category converting
 */
export const standardRow = (input: { readonly file: string; readonly text: string }): StandardRow => {
  const rules = numberedRules(input.text)
  const closings = A.filterMap(
    rules,
    Filter.fromPredicateOption((rule) => O.flatMap(A.last(rule.closings), (closing) => closingOf(closing.text)))
  )
  const frontmatter = frontmatterOf(input.text)
  return StandardRow.make({
    document: documentRow({ file: input.file, frontmatter }),
    reach: S.decodeUnknownOption(Reach)(fieldOf(frontmatter, "reach")),
    rules: A.length(rules),
    checked: A.length(A.filter(closings, RuleClosing.guards.Check)),
    judged: A.length(A.filter(closings, RuleClosing.guards.Judged))
  })
}

/**
 * The laws of a `laws` group, in its order: each command's name, what it checks (its short description, or its
 * description) and the reach its `LawReach` annotation carries.
 *
 * **Example** (Including a registered law in the map)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { lawsCommand } from "../Laws/Laws.command.ts"
 * import { lawRows } from "./Map.rules.ts"
 *
 * lawsCommand.pipe(lawRows, A.some(law => law.name === "block-files")) // => true
 * ```
 *
 * @category converting
 */
export const lawRows = (laws: Command.Command.Any): ReadonlyArray<LawRow> =>
  A.flatMap(laws.subcommands, (group) =>
    A.map(group.commands, (command) =>
      LawRow.make({
        name: command.name,
        checks: pipe(
          O.fromNullishOr(command.shortDescription),
          O.orElse(() => O.fromNullishOr(command.description)),
          O.getOrElse(() => "")
        ),
        reach: command.annotations.pipe(
          Context.getOption(LawReach),
          O.map((found) => found.reach)
        )
      })
    )
  )

/**
 * Each law and each standard that names no reach, laws first.
 *
 * **Example** (Reporting a law whose scope is missing)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { LawRow, MapFinding } from "./Map.schema.ts"
 * import { reachFindings } from "./Map.rules.ts"
 *
 * const law = LawRow.make({ name: "example", checks: "Example checks", reach: O.none() })
 * reachFindings({ laws: [law], standards: [] }) // => [MapFinding.cases.LawReachMissing.make({ law: "example" })]
 * ```
 *
 * @category getters
 */
export const reachFindings = (input: {
  readonly laws: ReadonlyArray<LawRow>
  readonly standards: ReadonlyArray<StandardRow>
}): ReadonlyArray<MapFinding> =>
  A.appendAll(
    A.map(
      A.filter(input.laws, (law) => O.isNone(law.reach)),
      (law) => MapFinding.cases.LawReachMissing.make({ law: law.name })
    ),
    A.map(
      A.filter(input.standards, (standard) => O.isNone(standard.reach)),
      (standard) => MapFinding.cases.StandardReachMissing.make({ file: standard.document.file })
    )
  )

/** A reach cell: the word, or that there is none. */
const reachCell = (reach: O.Option<Reach>): string => O.getOrElse(reach, () => "none")

/** A table cell's text: one line, its pipes escaped. */
const cellOf = (text: string): string =>
  pipe(text, Str.replaceAll(/\s*\n\s*/g, " "), Str.replaceAll("|", "\\|"), Str.trim)

/** A table: its heading row, its rule and its rows, each a list of cells. */
const tableOf: {
  (rows: ReadonlyArray<ReadonlyArray<string>>): (headings: ReadonlyArray<string>) => string
  (headings: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>): string
} = dual(2, (headings: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>): string => {
  const line = (cells: ReadonlyArray<string>): string => `| ${A.join(cells, " | ")} |`
  return A.join([line(headings), line(A.map(headings, () => "---")), ...A.map(rows, line)], "\n")
})

/** A link from `docs/` to a file from the repository's root, its text the path in code. */
const linkFromDocs = (file: string): string => `[\`${file}\`](../${file})`

/** The module kinds' table. */
const kindsTable = (rows: ReadonlyArray<KindRow>): string =>
  tableOf(
    ["Ending", "What it holds", "Layers", "Copy", "Laws"],
    A.map(rows, (row) => [
      `\`${row.ending}\``,
      cellOf(row.declares),
      A.join(row.layers, ", "),
      O.match(row.copy, { onNone: () => "none yet", onSome: linkFromDocs }),
      A.join(
        A.map(row.laws, (law) => `\`${law}\``),
        ", "
      )
    ])
  )

/** The laws' table. */
const lawsTable = (rows: ReadonlyArray<LawRow>): string =>
  tableOf(
    ["Law", "What it checks", "Reach"],
    A.map(rows, (row) => [`\`${row.name}\``, cellOf(row.checks), reachCell(row.reach)])
  )

/** What a standard's rules cell says: how many numbered rules, and how each kind of closing line counts. */
const rulesCell = (row: StandardRow): string =>
  row.rules === 0 ? "none numbered yet" : `${row.rules}: ${row.checked} checked by a command, ${row.judged} judged`

/** The standards' table. */
const standardsTable = (rows: ReadonlyArray<StandardRow>): string =>
  tableOf(
    ["Standard", "What it covers", "Numbered rules", "Reach"],
    A.map(rows, (row) => [
      `[${cellOf(row.document.title)}](${Str.replace("docs/", "")(row.document.file)})`,
      cellOf(row.document.description),
      rulesCell(row),
      reachCell(row.reach)
    ])
  )

/**
 * The page: its opening, the module kinds, the laws, the standards, then where the goals and explorations are
 * described.
 *
 * **Example** (Writing reference frontmatter even for an empty map)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { renderMap } from "./Map.rules.ts"
 *
 * Str.startsWith("---\ntype: Reference\n")(renderMap({ kinds: [], laws: [], standards: [] })) // => true
 * ```
 *
 * @category converting
 */
export const renderMap = (input: {
  readonly kinds: ReadonlyArray<KindRow>
  readonly laws: ReadonlyArray<LawRow>
  readonly standards: ReadonlyArray<StandardRow>
}): string =>
  A.join(
    [
      mapStart,
      kindsBefore,
      kindsTable(input.kinds),
      lawsBefore,
      lawsTable(input.laws),
      standardsBefore,
      standardsTable(input.standards),
      foldersSection
    ],
    "\n\n"
  ) + "\n"
