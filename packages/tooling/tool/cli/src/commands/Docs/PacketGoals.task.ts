/**
 * Print packet membership and move the old inverse lists and their opening records to their asserting ends.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { MainBase } from "./AgainstMain.schema.ts"
import { againstMain } from "./AgainstMain.task.ts"
import { bodyOf, frontmatterOf, typeOf } from "./Corpus.rules.ts"
import type { Document, DocumentGraph } from "./Corpus.schema.ts"
import { Frontmatter } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"
import { readBody } from "./Markdown.rules.ts"
import type { GoalTable } from "./PacketGoals.rules.ts"
import {
  dropGoals,
  goalTables,
  goalsSentence,
  openingSource,
  packetCommandHistory,
  packetGoals,
  packetSweepHistory
} from "./PacketGoals.rules.ts"

const problem = (message: string) => RepoError.make({ path: Str.split(":")(message)[0] ?? "", message })
const packetOf = (doc: Document) => Str.replace(/\/README\.md$/, "")(doc.path)
const packets = (graph: DocumentGraph) =>
  graph.documents.pipe(
    HashMap.toValues,
    A.filter((doc) => O.contains(doc.type, "Exploration") && /^explorations\/[^/]+\/README\.md$/.test(doc.path)),
    A.sort(Order.mapInput(Order.String, (doc: Document) => doc.path))
  )

// A goal's SPEC.md whose frontmatter does not say it is a goal or does not name its origin.
const unreadableGoal = (doc: Document): boolean => {
  const mapping = doc.frontmatter
  return (
    /^goals\/[^/]+\/SPEC\.md$/.test(doc.path) &&
    (!Frontmatter.guards.Mapping(mapping) || !O.contains(doc.type, "Goal") || typeof mapping.fields.from !== "string")
  )
}

const incomplete = (graph: DocumentGraph) => [
  ...A.map(graph.unread, (doc) => doc.path + ": " + doc.reason),
  ...A.flatMap(HashMap.toValues(graph.documents), (doc) => {
    const mapping = doc.frontmatter
    if (Frontmatter.guards.Unparsed(mapping)) return [doc.path + ":" + mapping.line + " " + mapping.reason]
    if (/^explorations\/[^/]+\/README\.md$/.test(doc.path) && !O.contains(doc.type, "Exploration"))
      return [doc.path + ": cannot read the exploration metadata"]
    if (unreadableGoal(doc)) return [doc.path + ": cannot read the goal and its origin"]
    return []
  })
]

/**
 * Report the checked identifier, current goal status and actual source path.
 *
 * @category programs
 */
export const docsPacketLinks = Effect.fn("Docs.packetLinks")(function* (
  identifier: string
): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Corpus> {
  const graph = yield* (yield* Corpus).graph
  const problems = incomplete(graph)
  if (A.isReadonlyArrayNonEmpty(problems)) return A.map(problems, err)
  const goals = packetGoals({ graph, identifier })
  if (Result.isFailure(goals)) return [err(goals.failure)]
  return A.isReadonlyArrayEmpty(goals.success)
    ? [out("No goal names " + identifier + ".")]
    : A.map(goals.success, (one) => out(one.path + "  " + one.status))
})

const inheritedGoalList = ({
  prior,
  fields
}: {
  readonly prior: string
  readonly fields: Readonly<Record<string, unknown>>
}): boolean => {
  const before = frontmatterOf(prior)
  return (
    Frontmatter.guards.Mapping(before) &&
    O.contains(typeOf(before), "Exploration") &&
    R.has(fields, "goals") &&
    Eq.equals(before.fields.goals, fields.goals)
  )
}

const goalListDifferences = ({
  graph,
  doc,
  list
}: {
  readonly graph: DocumentGraph
  readonly doc: Document
  readonly list: unknown
}): ReadonlyArray<Line> => {
  if (!A.isArray(list)) return []
  const actual = packetGoals({ graph, identifier: packetOf(doc) })
  if (Result.isFailure(actual)) return []
  const expected = A.map(actual.success, (goal) => Str.replace(/(?:^goals\/|\/SPEC\.md$)/g, "")(goal.path))
  const stated = A.map(A.filter(list, P.isString), Str.replace(/^goals\//, ""))
  return [
    ...A.map(A.difference(expected, stated), (slug) =>
      out(doc.path + ": goals/" + slug + " names this packet but its hand-written list omits it")
    ),
    ...A.map(A.difference(stated, expected), (slug) =>
      out(doc.path + ": its hand-written list names goals/" + slug + " but that goal does not name this packet")
    )
  ]
}

const changedGoalTable = ({
  prior,
  tables,
  doc
}: {
  readonly prior: string
  readonly tables: ReadonlyArray<GoalTable>
  readonly doc: Document
}): O.Option<Line> => {
  const old = A.map(goalTables(prior), (table) => table.raw)
  if (tables.length <= old.length && A.every(tables, (table) => A.contains(old, table.raw))) return O.none()
  return O.some(
    err(
      doc.path +
        ":" +
        ((tables[0]?.first ?? 0) + 1) +
        " is a hand-written goals table. Use bun run beep docs links " +
        packetOf(doc) +
        "."
    )
  )
}

/**
 * Only the inverse data already on main may await the command.
 *
 * @category programs
 */
export const packetInverseCheck = Effect.fn("Docs.packetInverseCheck")(function* (): Effect.fn.Return<
  {
    readonly inherited: HashSet.HashSet<string>
    readonly findings: ReadonlyArray<Line>
  },
  RepoError,
  Corpus | Repo
> {
  const graph = yield* (yield* Corpus).graph
  const repo = yield* Repo
  let base = O.none<string>()
  if (HashMap.has(graph.documents, packetCommandHistory) && !HashMap.has(graph.documents, packetSweepHistory)) {
    const comparison = yield* againstMain()
    if (MainBase.guards.Found(comparison)) {
      const closed = yield* repo.run("git", ["cat-file", "-e", comparison.base + ":" + packetSweepHistory])
      if (closed.code !== 0) base = O.some(comparison.base)
    }
  }
  const priorPacket = Effect.fnUntraced(function* (path: string): Effect.fn.Return<string, RepoError> {
    if (O.isNone(base)) return ""
    const held = yield* repo.run("git", ["show", base.value + ":" + path])
    return held.code === 0 ? held.stdout : ""
  })
  const outcomes = yield* Effect.forEach(
    packets(graph),
    Effect.fnUntraced(function* (doc): Effect.fn.Return<
      O.Option<{ readonly path: string; readonly inherited: boolean; readonly findings: ReadonlyArray<Line> }>,
      RepoError
    > {
      const mapping = doc.frontmatter
      if (!Frontmatter.guards.Mapping(mapping)) return O.none()
      const text = yield* repo.text(repo.join(repo.root, doc.path))
      const tables = goalTables(text)
      if (A.isReadonlyArrayEmpty(tables) && !R.has(mapping.fields, "goals")) return O.none()
      const prior = yield* priorPacket(doc.path)
      const inherited = inheritedGoalList({ prior, fields: mapping.fields })
      const differences = inherited ? goalListDifferences({ graph, doc, list: mapping.fields.goals }) : []
      const findings = A.appendAll(differences, O.toArray(changedGoalTable({ prior, tables, doc })))
      return O.some({ path: doc.path, inherited, findings })
    }),
    { concurrency: 1 }
  )
  const checked = A.getSomes(outcomes)
  return {
    inherited: HashSet.fromIterable(
      Iterable.map(
        Iterable.filter(checked, (doc) => doc.inherited),
        (doc) => doc.path
      )
    ),
    findings: A.flatMap(checked, (doc) => doc.findings)
  }
})

interface Edit {
  readonly path: string
  readonly before: string
  readonly after: string
}

interface EditLink {
  readonly edit: Edit
  readonly previous: O.Option<EditLink>
}

interface PacketEdits {
  readonly specs: O.Option<EditLink>
  readonly readmes: O.Option<EditLink>
  readonly seen: HashSet.HashSet<string>
}

const orderedEdits = (last: O.Option<EditLink>): ReadonlyArray<Edit> =>
  A.reverse(Iterable.unfold(last, (next) => O.map(next, ({ edit, previous }) => [edit, previous])))

const receiptText = A.join(
  [
    "---",
    "type: History",
    "title: The exploration goal lists migrated",
    "description: Packet membership is printed from the goals and opening facts are recorded on the goal specifications.",
    "---",
    "",
    "The command `bun run beep docs migrate-packet-goals --write` moved the packet opening facts to their goal specifications and replaced the inverse lists with the query and its search.",
    ""
  ],
  "\n"
)

interface GoalRow {
  readonly slug: string
  readonly path: string
  readonly fact: string
  readonly status: string
}

const goalRow = (cells: ReadonlyArray<string>): O.Option<GoalRow> => {
  if (cells.length !== 3) return O.none()
  const [link, fact, status] = cells
  const named = /^\[([^\]]+)\]\(\.\.\/\.\.\/goals\/([a-z0-9-]+)\/SPEC\.md\)$/.exec(link ?? "")
  const slug = named?.[2]
  if (slug === undefined || named?.[1] !== slug) return O.none()
  const details = O.all([
    O.filter(O.fromUndefinedOr(fact), Str.isNonEmpty),
    O.filter(O.fromUndefinedOr(status), Str.isNonEmpty)
  ])
  return O.map(details, ([fact, status]) => ({ slug, path: "goals/" + slug + "/SPEC.md", fact, status }))
}

const checkedGoalList = ({
  fields,
  members
}: {
  readonly fields: Readonly<Record<string, unknown>>
  readonly members: HashSet.HashSet<string>
}): boolean => {
  const list = fields.goals
  if (!R.has(fields, "goals")) return true
  return (
    A.isArray(list) &&
    A.every(
      list,
      (value) =>
        P.isString(value) &&
        HashSet.has(members, (Str.startsWith("goals/")(value) ? value : "goals/" + value) + "/SPEC.md")
    )
  )
}

const withoutGoalList = (input: Parameters<typeof dropGoals>[0]) =>
  Result.flatMap(dropGoals(input), (dropped) => {
    const after = frontmatterOf(dropped)
    return Frontmatter.guards.Mapping(after) && Eq.equals(R.remove(input.mapping.fields, "goals"), after.fields)
      ? Result.succeed(dropped)
      : Result.fail("cannot remove just the goals field")
  })

const tableKind = ({
  table,
  packet,
  source,
  graph
}: {
  readonly table: GoalTable
  readonly packet: string
  readonly source: string
  readonly graph: DocumentGraph
}): Result.Result<"Overview" | "Opening", string> => {
  const matches = A.makeEquivalence(Str.Equivalence)
  if (matches(table.header, ["Goal", "Opened from", "Status"])) return Result.succeed("Opening")
  if (!matches(table.header, ["Goal", "What it is", "Waits on"])) return Result.fail("unrecognized goals table columns")
  return HashMap.has(graph.documents, packet + "/BRIEF.md") && Str.includes("came from the brief")(source)
    ? Result.succeed("Overview")
    : Result.fail("the opening brief is not established")
}

const placeGoalsSentence = ({
  source,
  lines,
  sentence,
  newline
}: {
  readonly source: string
  readonly lines: ReadonlyArray<string>
  readonly sentence: string
  readonly newline: string
}): string => {
  if (A.contains(lines, sentence)) return source
  const heading = A.findFirst(readBody(bodyOf(source)).headings, (one) => one.text === "Goals")
  if (O.isNone(heading))
    return (
      Str.replace(/(?:\r?\n)*$/, "")(source) + newline + newline + "## Goals" + newline + newline + sentence + newline
    )
  const at = heading.value.line + (/^ *(?:-+|=+) *$/.test(lines[heading.value.line] ?? "") ? 1 : 0)
  return A.join([...A.take(lines, at), "", sentence, ...A.drop(lines, at)], newline)
}

const retireTableProse = ({
  packet,
  newline,
  source
}: {
  readonly packet: string
  readonly newline: string
  readonly source: string
}): string => {
  let after = source
  if (packet === "explorations/ideal-architecture") {
    after = Str.replace(
      /^next: its goals carry the work \(the table "Goals" below\);/m,
      "next: its goals carry the work (see Goals below);"
    )(after)
    after = Str.replace(
      A.join(
        [
          "Eighteen goals name this packet in their `from:`. Eight came from a brief Benjamin said matches; the other ten were",
          'opened by a request of his or by a logged decision, which their SPEC cites (DECISIONS.md, "goals without a brief").',
          "Status as of 2026-11-29; each goal's SPEC is the current word."
        ],
        newline
      ) +
        newline +
        newline,
      ""
    )(after)
  }
  if (packet === "explorations/agent-metrics")
    after = Str.replace(
      " All four came from the brief, are built in this order," + newline + "and none is started.",
      ""
    )(after)
  if (packet === "explorations/knowledge-format") after = Str.replace(" All three came from the brief.", "")(after)
  return after
}

/** Check the new history's location even on a preview, before the first edit can be installed. */
const checkPacketHistory = Effect.fn("Docs.checkPacketHistory")(function* (
  root: string
): Effect.fn.Return<void, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const file = repo.join(root, packetSweepHistory)
  const parent = repo.dirname(file)
  const existing = yield* fs.lstat(file).pipe(Effect.option)
  if ((yield* fs.realPath(parent)) !== parent || O.isSome(existing))
    return yield* problem(packetSweepHistory + ": cannot create the migration history in its regular directory")
  const ignored = yield* repo.run("git", ["check-ignore", "-q", "--", packetSweepHistory])
  if (ignored.code !== 1) return yield* problem(packetSweepHistory + ": the history must belong to the Git corpus")
})

/** Check all originals first, then recheck each before replacing it. Publish the history after the edits. */
const writePacketEdits = Effect.fn("Docs.writePacketEdits")(function* ({
  root,
  edits,
  close
}: {
  readonly root: string
  readonly edits: ReadonlyArray<Edit>
  readonly close: boolean
}): Effect.fn.Return<void, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem | Scope.Scope> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const encoder = new TextEncoder()
  const checkOriginal = Effect.fnUntraced(function* ({
    edit,
    absolute,
    message
  }: {
    readonly edit: Edit
    readonly absolute: string
    readonly message: string
  }): Effect.fn.Return<void, RepoError | PlatformError.PlatformError> {
    const bytes = yield* fs.readFile(absolute)
    if ((yield* fs.realPath(absolute)) !== absolute || !Eq.equals(bytes, encoder.encode(edit.before)))
      return yield* problem(edit.path + ": " + message)
  })
  for (const edit of edits) {
    yield* checkOriginal({
      edit,
      absolute: repo.join(root, edit.path),
      message: "document changed during migration; rerun"
    })
  }
  for (const edit of edits) {
    const absolute = repo.join(root, edit.path)
    const temp = yield* fs.makeTempFileScoped({ directory: repo.dirname(absolute), prefix: ".packet-goals-" })
    yield* fs.writeFileString(temp, edit.after)
    yield* fs.chmod(temp, (yield* fs.stat(absolute)).mode)
    yield* checkOriginal({ edit, absolute, message: "document changed before write; rerun" })
    yield* fs.rename(temp, absolute)
  }
  if (close) {
    const file = repo.join(root, packetSweepHistory)
    const parent = repo.dirname(file)
    if ((yield* fs.realPath(parent)) !== parent)
      return yield* problem(packetSweepHistory + ": expected a regular history directory")
    const temp = yield* fs.makeTempFileScoped({ directory: parent, prefix: ".packet-goals-" })
    yield* fs.writeFileString(temp, receiptText)
    yield* fs.chmod(temp, 0o644)
    yield* fs.link(temp, file)
  }
})

/**
 * Build the complete rewrite before applying any edits.
 *
 * @category programs
 */
export const docsMigratePacketGoals = Effect.fn("Docs.migratePacketGoals")(function* (
  write: boolean
): Effect.fn.Return<
  ReadonlyArray<Line>,
  RepoError | PlatformError.PlatformError,
  Corpus | FileSystem.FileSystem | Repo | Scope.Scope
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.realPath(repo.root)
  const graph = yield* (yield* Corpus).graph
  const problems = incomplete(graph)
  if (A.isReadonlyArrayNonEmpty(problems)) return yield* problem(A.join(problems, "\n"))
  const recordedOpening = ({
    packet,
    row: { slug, fact },
    relative
  }: {
    readonly packet: string
    readonly row: GoalRow
    readonly relative: (target: string) => string
  }): Result.Result<string, string> => {
    const record = openingSource[slug]
    const target = record?.source
    if (packet !== "explorations/ideal-architecture" || record?.fact !== fact || target === undefined)
      return Result.fail("cannot place opening source for " + slug)
    return HashMap.has(graph.documents, target)
      ? Result.succeed("Opened from " + fact + ". [Opening record](" + relative(target) + ").")
      : Result.fail("cannot place opening source for " + slug)
  }
  const openingStatement = ({
    packet,
    row,
    kind
  }: {
    readonly packet: string
    readonly row: GoalRow
    readonly kind: "Overview" | "Opening"
  }): Result.Result<string, string> => {
    const { slug, path, fact, status } = row
    const relative = (target: string) => repo.relative(target, repo.dirname(path))
    if (kind === "Overview")
      return Result.succeed(
        "Opened from [the packet brief](" +
          relative(packet + "/BRIEF.md") +
          "). " +
          fact +
          ". Waits on: " +
          status +
          "."
      )
    const { bad, linked, text } = Iterable.reduce(
      Str.matchAll(/\]\(([^)]+)\)/g)(fact),
      { bad: false, linked: false, text: fact },
      (current, match) => {
        const [file, anchor] = Str.split("#")(match[1] ?? "")
        const target = repo.join(packet, file)
        return {
          bad: !HashMap.has(graph.documents, target) || current.bad,
          linked: true,
          text: Str.replace(
            match[0],
            "](" + relative(target) + (anchor === undefined ? "" : "#" + anchor) + ")"
          )(current.text)
        }
      }
    )
    if (bad) return Result.fail("cannot place opening link for " + slug)
    if (linked) return Result.succeed((Str.startsWith("from ")(text) ? "Opened " : "Opened from ") + text + ".")
    return recordedOpening({ packet, row, relative })
  }
  const placeTable = Effect.fnUntraced(function* ({
    state,
    table,
    originalLines,
    sentence,
    before,
    packet,
    newline,
    doc,
    members
  }: {
    readonly state: PacketEdits
    readonly table: GoalTable
    readonly originalLines: ReadonlyArray<string>
    readonly sentence: string
    readonly before: string
    readonly packet: string
    readonly newline: string
    readonly doc: Document
    readonly members: HashSet.HashSet<string>
  }): Effect.fn.Return<
    {
      readonly lines: ReadonlyArray<string>
      readonly rows: PacketEdits
      readonly source: string
    },
    RepoError
  > {
    const kind = tableKind({ table, packet, source: before, graph })
    if (Result.isFailure(kind)) return yield* problem(doc.path + ": " + kind.failure)
    const rows = yield* Effect.reduce(
      table.rows,
      () => state,
      Effect.fnUntraced(function* (plan, cells): Effect.fn.Return<PacketEdits, RepoError> {
        const found = goalRow(cells)
        if (O.isNone(found)) return yield* problem(doc.path + ": cannot place goals row " + A.join(cells, " | "))
        const { path } = found.value
        if (!HashSet.has(members, path) || HashSet.has(plan.seen, path))
          return yield* problem(doc.path + ": repeated or wrong-packet goal " + path)
        const seen = HashSet.add(plan.seen, path)
        const statement = openingStatement({ packet, row: found.value, kind: kind.success })
        if (Result.isFailure(statement)) return yield* problem(doc.path + ": " + statement.failure)
        const original = yield* repo.text(repo.join(root, path))
        if (A.contains(Str.split(/\r?\n/)(original), statement.success)) return { ...plan, seen }
        const eol = Str.includes("\r\n")(original) ? "\r\n" : "\n"
        const edit = {
          path,
          before: original,
          after: Str.replace(/(?:\r?\n)*$/, "")(original) + eol + eol + statement.success + eol
        }
        return { ...plan, specs: O.some({ edit, previous: plan.specs }), seen }
      })
    )
    const lines = [...A.take(originalLines, table.first), sentence, ...A.drop(originalLines, table.end)]
    return { lines, rows, source: retireTableProse({ packet, newline, source: A.join(lines, newline) }) }
  })
  const preparePacket = Effect.fnUntraced(function* ({
    doc,
    before
  }: {
    readonly doc: Document
    readonly before: string
  }): Effect.fn.Return<
    {
      readonly members: HashSet.HashSet<string>
      readonly source: string
      readonly tables: ReadonlyArray<GoalTable>
    },
    RepoError
  > {
    const mapping = doc.frontmatter
    if (!Frontmatter.guards.Mapping(mapping)) return yield* problem(doc.path + ": expected exploration metadata")
    const goals = packetGoals({ graph, identifier: packetOf(doc) })
    if (Result.isFailure(goals)) return yield* problem(goals.failure)
    const members = HashSet.fromIterable(A.map(goals.success, (one) => one.path))
    if (!checkedGoalList({ fields: mapping.fields, members }))
      return yield* problem(doc.path + ": cannot place a goals entry in this packet")
    const dropped = withoutGoalList({ text: before, mapping })
    if (Result.isFailure(dropped)) return yield* problem(doc.path + ": " + dropped.failure)
    const tables = goalTables(dropped.success)
    if (tables.length > 1) return yield* problem(doc.path + ": multiple goals tables cannot be placed")
    return { members, source: dropped.success, tables }
  })
  const planned = yield* Effect.reduce(
    packets(graph),
    (): PacketEdits => ({ specs: O.none(), readmes: O.none(), seen: HashSet.empty() }),
    Effect.fnUntraced(function* (state, doc): Effect.fn.Return<PacketEdits, RepoError> {
      const packet = packetOf(doc)
      const before = yield* repo.text(repo.join(root, doc.path))
      const { members, source: dropped, tables } = yield* preparePacket({ doc, before })
      const sentence = goalsSentence(packet)
      const newline = Str.includes("\r\n")(before) ? "\r\n" : "\n"
      const originalLines = Str.split(/\r?\n/)(dropped)
      const table = A.head(tables)
      const { lines, rows, source } = O.isSome(table)
        ? yield* placeTable({
            state,
            table: table.value,
            originalLines,
            sentence,
            before,
            packet,
            newline,
            doc,
            members
          })
        : { lines: originalLines, rows: state, source: A.join(originalLines, newline) }
      const after = placeGoalsSentence({ source, lines, sentence, newline })
      if (after === before) return rows
      const edit = { path: doc.path, before, after }
      return { ...rows, readmes: O.some({ edit, previous: rows.readmes }) }
    })
  )
  const edits = [...orderedEdits(planned.specs), ...orderedEdits(planned.readmes)]
  const close = HashMap.has(graph.documents, packetCommandHistory) && !HashMap.has(graph.documents, packetSweepHistory)
  if (close) yield* checkPacketHistory(root)
  if (write) yield* writePacketEdits({ root, edits, close })
  const paths = [...A.map(edits, (edit) => edit.path), ...(close ? [packetSweepHistory] : [])]
  return [
    ...A.map(paths, out),
    out("docs migrate-packet-goals  " + paths.length + (write ? " documents changed" : " documents would change"))
  ]
}, Effect.scoped)
