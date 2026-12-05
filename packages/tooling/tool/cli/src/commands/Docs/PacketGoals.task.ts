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
  A.sort(
    A.filter(
      HashMap.toValues(graph.documents),
      (doc) => O.contains(doc.type, "Exploration") && /^explorations\/[^/]+\/README\.md$/.test(doc.path)
    ),
    Order.mapInput(Order.String, (doc: Document) => doc.path)
  )

const incomplete = (graph: DocumentGraph) => [
  ...A.map(graph.unread, (doc) => doc.path + ": " + doc.reason),
  ...A.flatMap(HashMap.toValues(graph.documents), (doc) => {
    const mapping = doc.frontmatter
    if (Frontmatter.guards.Unparsed(mapping)) return [doc.path + ":" + mapping.line + " " + mapping.reason]
    if (/^explorations\/[^/]+\/README\.md$/.test(doc.path) && !O.contains(doc.type, "Exploration"))
      return [doc.path + ": cannot read the exploration metadata"]
    if (
      /^goals\/[^/]+\/SPEC\.md$/.test(doc.path) &&
      (!Frontmatter.guards.Mapping(mapping) || !O.contains(doc.type, "Goal") || typeof mapping.fields.from !== "string")
    )
      return [doc.path + ": cannot read the goal and its origin"]
    return []
  })
]

/** Report the checked identifier, current goal status and actual source path. */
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

/** Only the inverse data already on main may await the command. */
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
  const outcomes = yield* Effect.forEach(
    packets(graph),
    (doc) =>
      Effect.gen(function* () {
        const mapping = doc.frontmatter
        if (!Frontmatter.guards.Mapping(mapping)) return O.none()
        const text = yield* repo.text(repo.join(repo.root, doc.path))
        const tables = goalTables(text)
        if (A.isReadonlyArrayEmpty(tables) && !R.has(mapping.fields, "goals")) return O.none()
        const held = O.isSome(base) ? yield* repo.run("git", ["show", base.value + ":" + doc.path]) : undefined
        const prior = held?.code === 0 ? held.stdout : ""
        const before = frontmatterOf(prior)
        const inherited =
          Frontmatter.guards.Mapping(before) &&
          O.contains(typeOf(before), "Exploration") &&
          R.has(mapping.fields, "goals") &&
          Eq.equals(before.fields.goals, mapping.fields.goals)
        const list = mapping.fields.goals
        const actual = inherited && A.isArray(list) ? packetGoals({ graph, identifier: packetOf(doc) }) : undefined
        const differences =
          actual !== undefined && Result.isSuccess(actual) && A.isArray(list)
            ? (() => {
                const expected = A.map(actual.success, (goal) =>
                  Str.replace(/(?:^goals\/|\/SPEC\.md$)/g, "")(goal.path)
                )
                const stated = A.flatMap(list, (entry: unknown) =>
                  typeof entry === "string" ? [Str.replace(/^goals\//, "")(entry)] : []
                )
                return [
                  ...A.map(A.difference(expected, stated), (slug) =>
                    out(doc.path + ": goals/" + slug + " names this packet but its hand-written list omits it")
                  ),
                  ...A.map(A.difference(stated, expected), (slug) =>
                    out(
                      doc.path +
                        ": its hand-written list names goals/" +
                        slug +
                        " but that goal does not name this packet"
                    )
                  )
                ]
              })()
            : []
        const old = A.map(goalTables(prior), (table) => table.raw)
        const changed = tables.length > old.length || !A.every(tables, (table) => A.contains(old, table.raw))
        const findings = changed
          ? A.append(
              differences,
              err(
                doc.path +
                  ":" +
                  ((tables[0]?.first ?? 0) + 1) +
                  " is a hand-written goals table. Use bun run beep docs links " +
                  packetOf(doc) +
                  "."
              )
            )
          : differences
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

/** Build the complete rewrite before applying any edits. */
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
  const planned = yield* Effect.reduce(
    packets(graph),
    (): PacketEdits => ({ specs: O.none(), readmes: O.none(), seen: HashSet.empty() }),
    (state, doc) =>
      Effect.gen(function* () {
        const packet = packetOf(doc)
        const before = yield* repo.text(repo.join(root, doc.path))
        const mapping = doc.frontmatter
        if (!Frontmatter.guards.Mapping(mapping)) return yield* problem(doc.path + ": expected exploration metadata")
        const goals = packetGoals({ graph, identifier: packet })
        if (Result.isFailure(goals)) return yield* problem(goals.failure)
        const members = HashSet.fromIterable(A.map(goals.success, (one) => one.path))
        if (R.has(mapping.fields, "goals")) {
          const list = mapping.fields.goals
          if (
            !A.isArray(list) ||
            !A.every(
              list,
              (value) =>
                typeof value === "string" &&
                HashSet.has(members, (Str.startsWith("goals/")(value) ? value : "goals/" + value) + "/SPEC.md")
            )
          )
            return yield* problem(doc.path + ": cannot place a goals entry in this packet")
        }
        const dropped = dropGoals({ text: before, mapping })
        if (Result.isFailure(dropped)) return yield* problem(doc.path + ": " + dropped.failure)
        const afterMapping = frontmatterOf(dropped.success)
        if (
          !Frontmatter.guards.Mapping(afterMapping) ||
          !Eq.equals(R.remove(mapping.fields, "goals"), afterMapping.fields)
        )
          return yield* problem(doc.path + ": cannot remove just the goals field")
        const newline = Str.includes("\r\n")(before) ? "\r\n" : "\n"
        let lines: ReadonlyArray<string> = Str.split(/\r?\n/)(dropped.success)
        const tables = goalTables(dropped.success)
        if (tables.length > 1) return yield* problem(doc.path + ": multiple goals tables cannot be placed")
        const sentence = goalsSentence(packet)
        const first = A.head(tables)
        let rows = state
        if (O.isSome(first)) {
          const table = first.value
          const opened = A.makeEquivalence(Str.Equivalence)(table.header, ["Goal", "Opened from", "Status"])
          const overview = A.makeEquivalence(Str.Equivalence)(table.header, ["Goal", "What it is", "Waits on"])
          if (!opened && !overview) return yield* problem(doc.path + ": unrecognized goals table columns")
          if (
            overview &&
            (!HashMap.has(graph.documents, packet + "/BRIEF.md") || !Str.includes("came from the brief")(before))
          )
            return yield* problem(doc.path + ": the opening brief is not established")
          rows = yield* Effect.reduce(
            table.rows,
            () => state,
            (plan, cells) =>
              Effect.gen(function* () {
                const named = /^\[([^\]]+)\]\(\.\.\/\.\.\/goals\/([a-z0-9-]+)\/SPEC\.md\)$/.exec(cells[0] ?? "")
                const slug = named?.[2]
                const fact = cells[1]
                if (
                  cells.length !== 3 ||
                  slug === undefined ||
                  named?.[1] !== slug ||
                  fact === undefined ||
                  Str.isEmpty(fact) ||
                  cells[2] === undefined ||
                  Str.isEmpty(cells[2])
                )
                  return yield* problem(doc.path + ": cannot place goals row " + A.join(cells, " | "))
                const path = "goals/" + slug + "/SPEC.md"
                if (!HashSet.has(members, path) || HashSet.has(plan.seen, path))
                  return yield* problem(doc.path + ": repeated or wrong-packet goal " + path)
                const seen = HashSet.add(plan.seen, path)
                const relative = (target: string) => repo.relative(target, repo.dirname(path))
                let statement = ""
                if (overview)
                  statement =
                    "Opened from [the packet brief](" +
                    relative(packet + "/BRIEF.md") +
                    "). " +
                    fact +
                    ". Waits on: " +
                    cells[2] +
                    "."
                else {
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
                  if (bad) return yield* problem(doc.path + ": cannot place opening link for " + slug)
                  if (linked) statement = (Str.startsWith("from ")(text) ? "Opened " : "Opened from ") + text + "."
                  else {
                    const record = openingSource[slug]
                    const target = record?.source
                    if (
                      packet !== "explorations/ideal-architecture" ||
                      record?.fact !== fact ||
                      target === undefined ||
                      !HashMap.has(graph.documents, target)
                    )
                      return yield* problem(doc.path + ": cannot place opening source for " + slug)
                    statement = "Opened from " + fact + ". [Opening record](" + relative(target) + ")."
                  }
                }
                const original = yield* repo.text(repo.join(root, path))
                if (A.contains(Str.split(/\r?\n/)(original), statement)) return { ...plan, seen }
                const eol = Str.includes("\r\n")(original) ? "\r\n" : "\n"
                const edit = {
                  path,
                  before: original,
                  after: Str.replace(/(?:\r?\n)*$/, "")(original) + eol + eol + statement + eol
                }
                return { ...plan, specs: O.some({ edit, previous: plan.specs }), seen }
              })
          )
          lines = [...A.take(lines, table.first), sentence, ...A.drop(lines, table.end)]
        }
        let after = A.join(lines, newline)
        if (packet === "explorations/ideal-architecture" && A.isReadonlyArrayNonEmpty(tables)) {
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
        if (A.isReadonlyArrayNonEmpty(tables) && packet === "explorations/agent-metrics")
          after = Str.replace(
            " All four came from the brief, are built in this order," + newline + "and none is started.",
            ""
          )(after)
        if (A.isReadonlyArrayNonEmpty(tables) && packet === "explorations/knowledge-format")
          after = Str.replace(" All three came from the brief.", "")(after)
        if (!A.contains(lines, sentence)) {
          const heading = A.findFirst(readBody(bodyOf(after)).headings, (one) => one.text === "Goals")
          if (O.isSome(heading)) {
            const at = heading.value.line + (/^ *(?:-+|=+) *$/.test(lines[heading.value.line] ?? "") ? 1 : 0)
            after = A.join([...A.take(lines, at), "", sentence, ...A.drop(lines, at)], newline)
          } else
            after =
              Str.replace(/(?:\r?\n)*$/, "")(after) +
              newline +
              newline +
              "## Goals" +
              newline +
              newline +
              sentence +
              newline
        }
        if (after === before) return rows
        const edit = { path: doc.path, before, after }
        return { ...rows, readmes: O.some({ edit, previous: rows.readmes }) }
      })
  )
  const edits = [...orderedEdits(planned.specs), ...orderedEdits(planned.readmes)]
  const close = HashMap.has(graph.documents, packetCommandHistory) && !HashMap.has(graph.documents, packetSweepHistory)
  if (close) {
    const file = repo.join(root, packetSweepHistory)
    const parent = repo.dirname(file)
    const existing = yield* fs.lstat(file).pipe(Effect.option)
    if ((yield* fs.realPath(parent)) !== parent || O.isSome(existing))
      return yield* problem(packetSweepHistory + ": cannot create the migration history in its regular directory")
    const ignored = yield* repo.run("git", ["check-ignore", "-q", "--", packetSweepHistory])
    if (ignored.code !== 1) return yield* problem(packetSweepHistory + ": the history must belong to the Git corpus")
  }
  if (write) {
    for (const edit of edits) {
      const absolute = repo.join(root, edit.path)
      const bytes = yield* fs.readFile(absolute)
      if ((yield* fs.realPath(absolute)) !== absolute || !Eq.equals(bytes, new TextEncoder().encode(edit.before)))
        return yield* problem(edit.path + ": document changed during migration; rerun")
    }
    for (const edit of edits) {
      const absolute = repo.join(root, edit.path)
      const temp = yield* fs.makeTempFileScoped({ directory: repo.dirname(absolute), prefix: ".packet-goals-" })
      yield* fs.writeFileString(temp, edit.after)
      yield* fs.chmod(temp, (yield* fs.stat(absolute)).mode)
      const bytes = yield* fs.readFile(absolute)
      if ((yield* fs.realPath(absolute)) !== absolute || !Eq.equals(bytes, new TextEncoder().encode(edit.before)))
        return yield* problem(edit.path + ": document changed before write; rerun")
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
  }
  return [
    ...A.map(edits, (edit) => out(edit.path)),
    ...(close ? [out(packetSweepHistory)] : []),
    out(
      "docs migrate-packet-goals  " +
        (edits.length + (close ? 1 : 0)) +
        (write ? " documents changed" : " documents would change")
    )
  ]
}, Effect.scoped)
