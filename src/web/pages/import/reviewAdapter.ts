// Turns the domain's review into what the review region takes, and back. The region holds no record words; this file
// holds no rules. The one thing a reader must not break: a row's `problem` is always the first thing still open
// *given the decisions so far*, because the region re-checks a row only after the person types, not after they
// accept a fix.
import type {
  Choice,
  Fix,
  Problem as RegionProblem,
  ProblemKind,
  ReviewColumn,
  ReviewRow
} from "../../components/review/types.ts"
import { Option } from "effect"
import { readCents, units } from "../../../domain/Record.ts"
import {
  type ColumnMatch,
  dollars,
  type Field,
  fieldLabels,
  type Problem,
  problemKinds,
  type Proposal,
  requiredFields,
  type Review,
  type ReviewedRow,
  rowPlace,
  type SavedDecisions,
  type StagedColumn,
  type StagedTable
} from "../../../domain/RecordImport.ts"

/** The problem kinds in the region's shape, in the order their headings show. */
export const regionKinds: ReadonlyArray<ProblemKind> = problemKinds.map((kind) => ({
  id: kind.id,
  label: kind.label,
  tone: kind.tone
}))

// Spaces round a code end in a different value on every row (" BRK-100" is "BRK-100", "ST-150 " is "ST-150"), so the
// rule's own groups would be one row each. One group per column, named by what the fix does, settles them all at once;
// each row still shows its own old and new value and is given its own.
const trimLabel = "the value without its spaces"

const toFix = (proposal: Proposal, reason?: string): Fix => ({
  ...(reason === undefined ? {} : { reason }),
  column: proposal.field,
  to: proposal.to,
  by: proposal.by,
  confidence: proposal.confidence,
  kind: proposal.kind,
  ...(proposal.kind === "spaces" ? { group: `${proposal.field}:trim`, label: trimLabel } : { group: proposal.group }),
  why: {
    basis: proposal.basis,
    ...(proposal.alternatives.length === 0 ? {} : { alternatives: proposal.alternatives })
  }
})

/** How many rows of the file give each listed unit, as the file has it: the evidence behind a suggested unit. */
export type UnitCounts = { readonly rows: number; readonly byUnit: Readonly<Record<string, number>> }

/** Counts the listed units the file's rows give, before any decision. */
export const unitCounts = (current: Review): UnitCounts => {
  const byUnit: Record<string, number> = {}
  for (const row of current.rows) {
    if ((units as ReadonlyArray<string>).includes(row.file.unit))
      byUnit[row.file.unit] = (byUnit[row.file.unit] ?? 0) + 1
  }
  return { rows: current.rows.length, byUnit }
}

/**
 * The values a person picks from when a cell is not on its closed list and no rule has a reading of it: the listed
 * units. None is proposed in the cell. A blank unit suggests the unit most rows of the file give, with its count, and
 * only says so: it is never picked for the person.
 */
const choicesFor = (
  problem: Problem,
  counts: UnitCounts | undefined
): { readonly ask: string; readonly choices: ReadonlyArray<Choice> } | undefined => {
  if (problem.proposal !== null || problem.field === null || problem.kind === "column") return undefined
  if (problem.field !== "unit") return undefined
  const ranked = Object.entries(counts?.byUnit ?? {}).sort((a, b) => b[1] - a[1])
  const top = problem.kind === "missing" ? ranked[0] : undefined
  return {
    ask: "Choose a unit",
    choices: units.map((unit) =>
      unit === top?.[0]
        ? { value: unit, label: unit, note: `as ${top[1]} of ${counts?.rows ?? 0} rows say`, suggested: true }
        : { value: unit, label: unit }
    )
  }
}

/**
 * A domain problem as the region shows it. Its proposal rides along as the fix; a value with no proposal that has to
 * be one of a short list is a pick between equal buttons (`choices`) instead of a box to type in.
 */
export const toRegionProblem = (
  problem: Problem,
  options: { readonly withoutRivals?: boolean; readonly units?: UnitCounts } = {}
): RegionProblem => {
  const pick = choicesFor(problem, options.units)
  return {
    kind: problem.kind,
    // The domain's sentence names the column and the value: every row says why, with a fix or without one.
    reason: problem.message,
    ...(problem.field === null ? {} : { column: problem.field }),
    ...(pick !== undefined
      ? { ask: pick.ask, choices: pick.choices }
      : problem.ask === null
        ? {}
        : { ask: problem.ask }),
    ...(problem.note === null ? {} : { note: problem.note }),
    ...(problem.proposal === null ? {} : { fix: toFix(problem.proposal) }),
    ...(problem.rivals.length === 0 || options.withoutRivals === true ? {} : { rivals: problem.rivals })
  }
}

const toRegionRow = (row: ReviewedRow, decisions: SavedDecisions, counts: UnitCounts): ReviewRow => {
  // One of several records on its line is named with the file's word for it ("8 · Feb") in the region's sentences.
  const where = {
    id: row.id,
    line: row.rowNumber,
    ...(row.partLabel === undefined ? {} : { label: rowPlace({ rowNumber: row.rowNumber, label: row.partLabel }) })
  }
  // Already stored: nothing to decide and nothing written; the region counts it apart under All with its tag.
  if (row.status === "already") return { ...where, cells: row.file, stored: true }
  const accepted = decisions[row.id]?.accepted ?? []
  // A lossless rule fix is always offered through `applied` (the region holds it back or puts it in force from
  // the decisions). A fix the person accepted joins them, so the region shows it in force and moves on.
  // Each carries the domain's sentence for the value it changes, so a fix held back for the person says why too.
  const applied = row.proposals
    .filter((proposal) => proposal.lossless || accepted.includes(proposal.field))
    .map((proposal) => toFix(proposal, row.problems.find((problem) => problem.field === proposal.field)?.message))
  const open = row.problems.find((problem) => problem.proposal === null || !problem.proposal.lossless)
  // The region settles a row with rivals by itself once the row is kept or a rival's code was typed. The server is
  // stricter (only the first kept row wins, and a typed code can collide again), so where the two would differ the
  // problem is handed over without its rivals and stays open until the domain says it is settled.
  const stricter =
    open !== undefined &&
    (decisions[row.id]?.kept === true || open.rivals.some((id) => decisions[id]?.edits?.code !== undefined))
  return {
    ...where,
    cells: row.file,
    ...(applied.length === 0 ? {} : { applied }),
    ...(open === undefined ? {} : { problem: toRegionProblem(open, { withoutRivals: stricter, units: counts }) })
  }
}

/**
 * The rows the person reviews: every record row of the file, the ones whose code is already stored as `stored` rows
 * (counted apart, nothing to decide), so the tabs add up to the file and a second load of the same file says so.
 * `counts` is the file's units before any decision (`unitCounts`), so a suggestion keeps its evidence.
 */
export const toRegionRows = (
  current: Review,
  decisions: SavedDecisions,
  counts: UnitCounts = unitCounts(current)
): ReadonlyArray<ReviewRow> => current.rows.map((row) => toRegionRow(row, decisions, counts))

/**
 * A price as the rest of the app shows money ("1.2" as "$1.20"), read from the digits; text that is not an amount
 * stays as the file has it, so the person sees what is wrong with it.
 *
 * @example moneyText("31.4") // "$31.40"
 * @example moneyText("12.345") // "12.345"
 */
export const moneyText = (text: string): string =>
  Option.match(readCents(text), {
    onNone: () => text,
    onSome: (cents) => (cents === null ? text : dollars({ cents }))
  })

// The name and the note are sentences: they share the room and end in an ellipsis, whole on hover. Every other column
// is as wide as its longest value, measured by the region, and never cut; short of room the lowest priority moves into
// the row's detail and the code under the name.
const layout: Record<Field, Omit<ReviewColumn, "id" | "label" | "match">> = {
  name: { size: "fill", width: 200, core: true },
  code: { search: true, under: true, context: true, code: true, priority: 2 },
  quantity: { align: "right", core: true, priority: 3 },
  unit: { core: true, facet: true, context: true, priority: 3 },
  // Shown as money, as the Records page shows it; the file's text is what the checks and the edits see.
  price: { align: "right", priority: 2, display: moneyText },
  date: { priority: 1 },
  note: { size: "fill", width: 200, hidden: true }
}

const order: ReadonlyArray<Field> = ["name", "code", "quantity", "unit", "price", "date", "note"]

/** Three values of a file column, for the person choosing which column feeds a field. */
const samplesOf = (table: StagedTable, index: number): ReadonlyArray<string> => {
  const seen: Array<string> = []
  for (const row of table.rows) {
    const cell = row.cells[index]
    const text = (cell?.shown ?? cell?.text ?? "").trim()
    if (text !== "" && !seen.includes(text)) seen.push(text)
    if (seen.length === 3) break
  }
  return seen
}

/**
 * Our fields as the region's columns, the name first, each saying which file column fed it. A required field with
 * no column is marked unmatched with the unused file columns as candidates: the region then asks for it before
 * anything can be imported.
 */
export const regionColumns = (
  mapping: ReadonlyArray<ColumnMatch>,
  unused: ReadonlyArray<StagedColumn>,
  table: StagedTable
): ReadonlyArray<ReviewColumn> =>
  order.map((field) => {
    const match = mapping.find((candidate) => candidate.field === field)
    const missing = match !== undefined && match.header === null && requiredFields.includes(field) && unused.length > 0
    return {
      id: field,
      label: fieldLabels[field],
      ...layout[field],
      ...(match === undefined || match.header === null
        ? missing
          ? {
              match: {
                state: "unmatched" as const,
                candidates: unused.map((column) => ({ source: column.label, samples: samplesOf(table, column.index) }))
              }
            }
          : {}
        : {
            match: {
              state: "matched" as const,
              source: match.header,
              by: "name" as const,
              samples: match.examples
            }
          })
    }
  })
