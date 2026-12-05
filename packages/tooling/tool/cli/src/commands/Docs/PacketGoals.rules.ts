/**
 * Derive an exploration's goals and identify the tables that used to carry their opening records.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { bodyOf } from "./Corpus.rules.ts"
import type { DocumentGraph } from "./Corpus.schema.ts"
import { Edge, FieldTarget, Frontmatter } from "./Corpus.schema.ts"
import { resolveIdentifier } from "./FieldLinks.rules.ts"
import { GoalStatus } from "./FrontmatterValue.schema.ts"
import { readBody, visibleLines } from "./Markdown.rules.ts"

/**
 * The history entry for the command that derives a packet’s goal list.
 *
 * @category constants
 */
export const packetCommandHistory = "goals/documents-graph/history/2026-12-03-step-7-packet-command.md"
/**
 * The history entry for the migration to generated packet goal lists.
 *
 * @category constants
 */
export const packetSweepHistory = "goals/documents-graph/history/2026-12-03-step-7-packet-sweep.md"

/**
 * The stable inverse, computed solely from resolved forward links.
 *
 * @category getters
 */
export const packetGoals = (input: { readonly graph: DocumentGraph; readonly identifier: string }) => {
  const { graph, identifier } = input
  const target = resolveIdentifier({ value: identifier, targets: ["Exploration"], byPath: graph.documents })
  if (!FieldTarget.guards.Resolved(target)) return Result.fail(identifier + ": " + target.reason)
  const uses: Array<{ readonly path: string; readonly status: string }> = []
  for (const edge of graph.edges) {
    if (
      !Edge.guards.Field(edge) ||
      edge.field !== "from" ||
      !FieldTarget.guards.Resolved(edge.target) ||
      edge.target.path !== target.path
    )
      continue
    const source = HashMap.get(graph.documents, edge.from)
    if (O.isNone(source) || !O.contains(source.value.type, "Goal") || !/^goals\/[^/]+\/SPEC\.md$/.test(edge.from))
      continue
    const mapping = source.value.frontmatter
    if (!Frontmatter.guards.Mapping(mapping) || !S.is(GoalStatus)(mapping.fields.status))
      return Result.fail(edge.from + ": expected the status of this goal")
    uses.push({ path: edge.from, status: mapping.fields.status })
  }
  return Result.succeed(
    A.sort(
      uses,
      Order.mapInput(Order.String, (one: (typeof uses)[number]) => one.path)
    )
  )
}

/**
 * A multiline search restricted to the opening YAML mapping.
 *
 * @category getters
 */
export const goalsSearch = (packet: string): string =>
  String.raw`\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?` +
  packet +
  String.raw`[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$`

/**
 * Markdown retained in a packet in place of its inverse list.
 *
 * @category formatting
 */
export const goalsSentence = (packet: string): string =>
  "List this packet’s goals and their status with `bun run beep docs links " +
  packet +
  "`, or find their specifications with `rg -lUP '" +
  goalsSearch(packet) +
  "' goals/*/SPEC.md`."

const cells = (line: string): ReadonlyArray<string> =>
  A.map(Str.split(Str.replace(/^\s*\||\|\s*$/g, "")(line), "|"), Str.trim)

/**
 * A goal table with its parsed cells and the source interval to replace when rendering it.
 *
 * @category models
 */
export interface GoalTable {
  readonly first: number
  readonly end: number
  readonly header: ReadonlyArray<string>
  readonly rows: ReadonlyArray<ReadonlyArray<string>>
  readonly raw: string
}

/**
 * Goal membership tables outside fenced examples, indented code and quoted text.
 *
 * @category getters
 */
export const goalTables = (text: string): ReadonlyArray<GoalTable> => {
  const body = bodyOf(text)
  const lines = A.map(visibleLines(body.text), (line) => (Str.includes("|")(line) ? line : ""))
  const offset = body.first - 1
  const markdown = readBody(body)
  const found: Array<GoalTable> = []
  for (let i = 0; i + 1 < lines.length; i++) {
    const first = i
    const header = cells(lines[i] ?? "")
    const divider = cells(lines[i + 1] ?? "")
    if (divider.length !== header.length || !A.every(divider, (cell) => /^:?-{3,}:?$/.test(cell))) continue
    let section = 0
    for (const heading of markdown.headings) {
      if (heading.line > offset + first + 1) break
      if (section >= heading.level) section = 0
      if (/^goals$/i.test(heading.text)) section = heading.level
    }
    const inGoals = section > 0
    const named = A.some(header, (cell) => /^goals?$/i.test(cell))
    i += 2
    while (i < lines.length && Str.isNonEmpty(lines[i] ?? "")) i++
    const namesSpecs = A.some(
      markdown.links,
      (link) =>
        link.line >= offset + first + 3 &&
        link.line <= offset + i &&
        /(?:^|\/)goals\/[a-z0-9-]+\/SPEC\.md(?:#[^ ]*)?$/.test(link.destination)
    )
    if (!(inGoals && (named || namesSpecs)) && !(named && (namesSpecs || A.contains(header, "Opened from")))) {
      i--
      continue
    }
    found.push({
      first: first + offset,
      end: i + offset,
      header,
      rows: A.map(A.take(A.drop(lines, first + 2), i - first - 2), cells),
      raw: A.join(A.take(A.drop(lines, first), i - first), "\n")
    })
    i--
  }
  return found
}

/**
 * The repository records behind the original prose-only opening cells.
 *
 * @category getters
 */
export const openingSource: Readonly<Record<string, { readonly fact: string; readonly source: string }>> = {
  "workspace-and-strictness": {
    fact: 'steps 0 to 2; accepted as opened ("packets")',
    source: "explorations/ideal-architecture/DECISIONS.md"
  },
  "defaults-at-boundaries": {
    fact: 'decision "the defaults law" (2026-11-23)',
    source: "explorations/ideal-architecture/DECISIONS.md"
  },
  "defaults-closeout": { fact: "the work defaults-at-boundaries left", source: "goals/defaults-at-boundaries/SPEC.md" },
  "focus-and-friction": { fact: "his request of 2026-11-26", source: "explorations/ideal-architecture/DECISIONS.md" },
  "person-session": { fact: "step 3 of focus-and-friction, on his answer", source: "goals/focus-and-friction/PLAN.md" },
  "ci-speed": {
    fact: "his request of 2026-11-26 for an audit",
    source: "explorations/ideal-architecture/DECISIONS.md"
  },
  "ci-cache": {
    fact: "ci-speed's step 9, moved by his decision of 2026-11-29",
    source: "explorations/ideal-architecture/decisions/2026-11-29-ci-speed-step-9-moves-to-a-goal-of-its-own.md"
  },
  "change-classification": {
    fact: 'his request of 2026-11-29, the decision "change classification, round two"',
    source:
      "explorations/ideal-architecture/decisions/2026-11-29-change-classification-round-two-what-a-document-is-what-it.md"
  },
  "shape-rules": { fact: "his six rules of 2026-11-29", source: "explorations/ideal-architecture/DECISIONS.md" },
  "idiom-rules": { fact: "his three rules of 2026-11-29", source: "explorations/ideal-architecture/DECISIONS.md" },
  "import-organization": {
    fact: "his rules of 2026-11-29, IM-1 to IM-8",
    source: "explorations/ideal-architecture/DECISIONS.md"
  },
  "create-package": {
    fact: 'his request of 2026-11-29, the decisions "`beep create-package`, rounds one to three"',
    source: "explorations/ideal-architecture/decisions/2026-11-29-create-package-round-one.md"
  }
}

/**
 * Remove a list without serializing the enclosing YAML or Markdown again.
 *
 * @category combinators
 */
export const dropGoals = (input: {
  readonly text: string
  readonly mapping: Frontmatter.Mapping
}): Result.Result<string, string> => {
  const { text, mapping } = input
  if (!R.has(mapping.fields, "goals")) return Result.succeed(text)
  const lines = Str.split("\n")(text)
  const start = (mapping.keys.goals ?? 0) - 1
  if (!/^goals\s*:/.test(lines[start] ?? "")) return Result.fail("cannot locate the goals key in the source")
  let end = start + 1
  while (end < lines.length && /^\s*-\s+/.test(lines[end] ?? "")) end++
  return Result.succeed(A.join([...A.take(lines, start), ...A.drop(lines, end)], "\n"))
}
