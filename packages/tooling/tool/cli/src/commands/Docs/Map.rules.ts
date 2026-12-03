/**
 * The pure rules of `docs/map.md` (goals/reference-grade, step 10): each kind's guide against the laws and the files
 * there are, each document's row from its frontmatter, and the page made of the rows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { KindGuide } from "../Laws/KindGuides.schema.ts"
import { endingOf } from "../Laws/Kinds.schema.ts"
import { frontmatterOf } from "./Corpus.rules.ts"
import { Frontmatter } from "./Corpus.schema.ts"
import { foldersBefore, kindsBefore, mapStart, standardsBefore } from "./Map.data.ts"
import type { KindRow } from "./Map.schema.ts"
import { ArchiveStatus, DocumentRow, MapFinding, StandardRow } from "./Map.schema.ts"
import { closingOf, numberedRules } from "./RuleChecks.rules.ts"
import { RuleClosing } from "./RuleChecks.schema.ts"

/**
 * What a guide names that is wrong: each law `bun run beep laws` does not have, then its file to copy when that is not
 * there or is of another kind.
 *
 * @example guideFindings({ kind: "id", guide, laws, present }) // [] when every law and the file are right
 * @category rules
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
    Mapping: ({ fields }) => O.getOrElse(O.filter(R.get(fields, key), P.isString), () => ""),
    NotMapping: () => "",
    Unparsed: () => ""
  })
)

/**
 * A document's row from its file and frontmatter: its title, or the file's name when it has none, its description and
 * its status.
 *
 * @example documentRow({ file: "goals/x/SPEC.md", frontmatter }) // DocumentRow { file, title, description, status }
 * @category rules
 */
export const documentRow = (input: { readonly file: string; readonly frontmatter: Frontmatter }): DocumentRow =>
  DocumentRow.make({
    file: input.file,
    title: pipe(fieldOf(input.frontmatter, "title"), (title) =>
      Str.isEmpty(title) ? O.getOrElse(A.last(Str.split(input.file, "/")), () => input.file) : title
    ),
    description: fieldOf(input.frontmatter, "description"),
    status: fieldOf(input.frontmatter, "status")
  })

/**
 * A standard's row from its file and text: its document's row, and its numbered rules counted by how each ends. A rule
 * whose last closing line is of neither form is counted, and `docs check` refuses it.
 *
 * @example standardRow({ file: "docs/standards/shapes.md", text }) // StandardRow { document, rules: 3, checked: 3, judged: 0 }
 * @category rules
 */
export const standardRow = (input: { readonly file: string; readonly text: string }): StandardRow => {
  const rules = numberedRules(input.text)
  const closings = A.getSomes(
    A.map(rules, (rule) => O.flatMap(A.last(rule.closings), (closing) => closingOf(closing.text)))
  )
  return StandardRow.make({
    document: documentRow({ file: input.file, frontmatter: frontmatterOf(input.text) }),
    rules: A.length(rules),
    checked: A.length(A.filter(closings, RuleClosing.guards.Check)),
    judged: A.length(A.filter(closings, RuleClosing.guards.Judged))
  })
}

/**
 * Whether a goal's or an exploration's folder is archive: its status is done, dropped or graduated.
 *
 * @example isArchive(DocumentRow.make({ file, title, description, status: "done" })) // true
 * @category rules
 */
export const isArchive = (row: DocumentRow): boolean => S.is(ArchiveStatus)(row.status)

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

/** A document's link from `docs/`, its text its folder: `goals/reference-grade/` for its SPEC. */
const folderLink = (file: string): string =>
  O.match(A.init(Str.split(file, "/")), {
    onNone: () => linkFromDocs(file),
    onSome: (parts) => `[\`${A.join(parts, "/")}/\`](../${file})`
  })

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

/** What a standard's rules cell says: how many numbered rules, and how each kind of closing line counts. */
const rulesCell = (row: StandardRow): string =>
  row.rules === 0 ? "none numbered yet" : `${row.rules}: ${row.checked} checked by a command, ${row.judged} judged`

/** The standards' table. */
const standardsTable = (rows: ReadonlyArray<StandardRow>): string =>
  tableOf(
    ["Standard", "What it covers", "Numbered rules"],
    A.map(rows, (row) => [
      `[${cellOf(row.document.title)}](${Str.replace("docs/", "")(row.document.file)})`,
      cellOf(row.document.description),
      rulesCell(row)
    ])
  )

/** The goals' and explorations' tables: the active, then the archive with each status. */
const foldersTables = (rows: ReadonlyArray<DocumentRow>): string => {
  const archive = A.filter(rows, isArchive)
  const active = A.filter(rows, (row) => !isArchive(row))
  return A.join(
    [
      "### Active",
      "",
      tableOf(
        ["Folder", "Status", "What it is"],
        A.map(active, (row) => [folderLink(row.file), row.status, cellOf(row.description)])
      ),
      "",
      "### Archive",
      "",
      tableOf(
        ["Folder", "Status", "What it is"],
        A.map(archive, (row) => [folderLink(row.file), row.status, cellOf(row.description)])
      )
    ],
    "\n"
  )
}

/**
 * The page: its opening, the module kinds, the standards, then the goals and explorations, active and archive.
 *
 * @example renderMap({ kinds, standards, folders }) // "---\ntype: Reference\n..."
 * @category rules
 */
export const renderMap = (input: {
  readonly kinds: ReadonlyArray<KindRow>
  readonly standards: ReadonlyArray<StandardRow>
  readonly folders: ReadonlyArray<DocumentRow>
}): string =>
  A.join(
    [
      mapStart,
      kindsBefore,
      kindsTable(input.kinds),
      standardsBefore,
      standardsTable(input.standards),
      foldersBefore,
      foldersTables(input.folders)
    ],
    "\n\n"
  ) + "\n"
