/**
 * Admit inherited origin fields during their migration and apply the ruled changes to the Markdown files.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import { frozenLogs } from "../Decisions/Decisions.check.ts"
import { MainBase } from "./AgainstMain.schema.ts"
import { againstMain } from "./AgainstMain.task.ts"
import { frontmatterOf } from "./Corpus.rules.ts"
import type { Document, DocumentGraph } from "./Corpus.schema.ts"
import { FieldTarget, Frontmatter } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"
import { resolveIdentifier } from "./FieldLinks.rules.ts"
import {
  carriedExploration,
  commandHistory,
  originAction,
  ruledCarry,
  sweepHistory,
  verdictsOrigin
} from "./Origins.rules.ts"

const receipt = [
  "---",
  "type: History",
  "title: The document origin sweep",
  "description: Completion of the origin migration and enforcement of the new fields throughout the corpus.",
  "---",
  "",
  "The command `bun run beep docs migrate-origins --write` migrated the corpus. Only a goal names its exploration in `from`. A carried goal names its predecessor and a reference or note may name its subject. The check now refuses inherited legacy fields too.",
  ""
]

/** The original documents with an origin to change, in a repeatable order. */
const originals = (graph: DocumentGraph) =>
  A.flatMap(
    graph.documents.pipe(HashMap.toValues, A.sort(Order.mapInput(Order.String, (doc: Document) => doc.path))),
    (doc: Document) => {
      const mapping = doc.frontmatter
      if (!Frontmatter.guards.Mapping(mapping) || !R.has(mapping.fields, "from")) return []
      const action = originAction({ type: mapping.fields.type, value: mapping.fields.from })
      return action === undefined ? [] : [{ path: doc.path, mapping, action }]
    }
  )

/** Whether the original target and each prospective target are present and agree with the rulings. */
const canMigrate = ({
  graph,
  original
}: {
  readonly graph: DocumentGraph
  readonly original: ReturnType<typeof originals>[number]
}) => {
  const { path, mapping, action } = original
  const { from } = mapping.fields
  if (typeof from !== "string" || R.has(mapping.fields, "about") || R.has(mapping.fields, "carriedFrom")) return false
  const resolved = (value: string) => (targets: ReadonlyArray<string>) =>
    FieldTarget.guards.Resolved(resolveIdentifier({ value, targets, byPath: graph.documents }))
  return action === "carry"
    ? ruledCarry({ path, from }) && resolved(from)(["Goal"]) && resolved(carriedExploration)(["Exploration"])
    : resolved(from)(["Goal", "Exploration"])
}

/** Whether main's frontmatter holds the same origin, of the same type, and none of the fields the sweep writes. */
const unchangedOrigin = ({
  old,
  mapping
}: {
  readonly old: ReturnType<typeof frontmatterOf>
  readonly mapping: Frontmatter.Mapping
}): boolean =>
  Frontmatter.guards.Mapping(old) &&
  old.fields.type === mapping.fields.type &&
  old.fields.from === mapping.fields.from &&
  !R.has(old.fields, "about") &&
  !R.has(old.fields, "carriedFrom")

/**
 * Only an unchanged origin already on main at this path and type may await the sweep.
 *
 * @category programs
 */
export const inheritedOrigins = Effect.fn("Docs.inheritedOrigins")(function* (): Effect.fn.Return<
  HashSet.HashSet<string>,
  RepoError,
  Corpus | Repo
> {
  const corpus = yield* Corpus
  const graph = yield* corpus.graph
  if (!HashMap.has(graph.documents, commandHistory) || HashMap.has(graph.documents, sweepHistory))
    return HashSet.empty<string>()
  const candidates = A.filter(originals(graph), (original) => canMigrate({ graph, original }))
  if (A.isReadonlyArrayEmpty(candidates)) return HashSet.empty<string>()
  const base = yield* againstMain()
  if (!MainBase.guards.Found(base)) return HashSet.empty<string>()
  const changed = HashSet.fromIterable(base.changed)
  const repo = yield* Repo
  if (HashSet.has(changed, sweepHistory)) {
    const closed = yield* repo.run("git", ["cat-file", "-e", base.base + ":" + sweepHistory])
    if (closed.code === 0) return HashSet.empty<string>()
  }
  const inherited = yield* Effect.forEach(
    candidates,
    Effect.fnUntraced(function* ({ path, mapping }): Effect.fn.Return<O.Option<string>, RepoError> {
      if (!HashSet.has(changed, path)) return O.some(path)
      const answer = yield* repo.run("git", ["show", base.base + ":" + path])
      if (answer.code !== 0) return O.none<string>()
      return unchangedOrigin({ old: frontmatterOf(answer.stdout), mapping }) ? O.some(path) : O.none<string>()
    }),
    { concurrency: 4 }
  )
  return HashSet.fromIterable(A.getSomes(inherited))
})

/** The origin a document's `from` line can be rewritten to: its value, its line and the sweep's action for it. */
interface OriginLine {
  readonly value: string
  readonly line: number
  readonly action: "drop" | "about" | "carry"
}

/** Whether a document already holds a field the sweep writes, or carries a goal no ruling names. */
const settledElsewhere = ({
  path,
  fields,
  origin
}: {
  readonly path: string
  readonly fields: Frontmatter.Mapping["fields"]
  readonly origin: OriginLine
}): boolean =>
  R.has(fields, "about") ||
  R.has(fields, "carriedFrom") ||
  (origin.action === "carry" && !ruledCarry({ path, from: origin.value }))

/** The `from` line a document's origin can be rewritten from, when the sweep has an action for it. */
const originLineOf = (input: {
  readonly path: string
  readonly mapping: Frontmatter.Mapping
}): O.Option<OriginLine> => {
  const { fields, keys } = input.mapping
  const value = fields.from
  const action = originAction({ type: fields.type, value })
  const line = keys.from
  if (typeof value !== "string" || line === undefined || action === undefined) return O.none()
  const origin = { value, line, action }
  return settledElsewhere({ path: input.path, fields, origin }) ? O.none() : O.some(origin)
}

/** The lines that replace a `from` line: `about`, a carried goal's two, or a dropped line's comment if it had one. */
const replacementFor = ({
  action,
  written,
  parts: [indent, separator, quote, suffix, cr]
}: {
  readonly action: OriginLine["action"]
  readonly written: string
  readonly parts: ReadonlyArray<string | undefined>
}): ReadonlyArray<string> => {
  if (action === "about") return [Str.replace("from", "about")(written)]
  if (action === "carry")
    return [
      `${indent}from${separator}${quote}${carriedExploration}${quote}${cr}`,
      Str.replace("from", "carriedFrom")(written)
    ]
  return suffix !== undefined && Str.includes("#")(suffix) ? [`${indent}${Str.trimStart(suffix)}${cr}`] : []
}

/** The fields a rewritten document must hold: the others unchanged, and the origin where its action puts it. */
const wantedFields = ({
  fields,
  origin
}: {
  readonly fields: Frontmatter.Mapping["fields"]
  readonly origin: OriginLine
}) => {
  const expected = R.remove(fields, "from")
  if (origin.action === "about") return { ...expected, about: origin.value }
  if (origin.action === "carry") return { ...expected, from: carriedExploration, carriedFrom: origin.value }
  return expected
}

/**
 * A rewrite of a single physical origin line, with every other frontmatter value checked again afterwards.
 *
 * @category programs
 */
export const migrateOrigin = (input: {
  readonly path: string
  readonly text: string
  readonly mapping: Frontmatter.Mapping
}): O.Option<string> => {
  const found = originLineOf(input)
  if (O.isNone(found)) return O.none()
  const origin = found.value
  const lines = Str.split("\n")(input.text)
  const written = lines[origin.line - 1] ?? ""
  const match = /^([ \t]*)from([ \t]*:[ \t]*)(["']?)([a-z0-9/-]+)\3([ \t]*(?:#.*)?)(\r?)$/.exec(written)
  if (match === null || match[4] !== origin.value) return O.none()
  const [, indent, separator, quote, , suffix, cr] = match
  const replacement = replacementFor({ action: origin.action, written, parts: [indent, separator, quote, suffix, cr] })
  const text = A.join([...A.take(lines, origin.line - 1), ...replacement, ...A.drop(lines, origin.line)], "\n")
  const checked = frontmatterOf(text)
  return Frontmatter.guards.Mapping(checked) &&
    Eq.equals(checked.fields, wantedFields({ fields: input.mapping.fields, origin }))
    ? O.some(text)
    : O.none()
}

/** One origin edit: the document, its text before and after, the action taken and the line of its `from`. */
interface OriginEdit {
  readonly path: string
  readonly absolute: string
  readonly before: string
  readonly after: string
  readonly action: string
  readonly line: number | undefined
}

/** Whether a `from` names the exploration of the goal specification it is written in. */
const namesGoalExploration = ({
  graph,
  doc,
  from
}: {
  readonly graph: DocumentGraph
  readonly doc: Document
  readonly from: unknown
}): boolean =>
  O.contains(doc.type, "Goal") &&
  typeof from === "string" &&
  /^goals\/[^/]+\/SPEC\.md$/.test(doc.path) &&
  FieldTarget.guards.Resolved(resolveIdentifier({ value: from, targets: ["Exploration"], byPath: graph.documents }))

/** Refuse a document whose frontmatter cannot be read, or whose `from` the sweep has no action for and is not a goal's. */
const checkOrigin = ({
  graph,
  doc
}: {
  readonly graph: DocumentGraph
  readonly doc: Document
}): Effect.Effect<void, RepoError> => {
  const mapping = doc.frontmatter
  if (Frontmatter.guards.NotMapping(mapping))
    return Effect.fail(
      RepoError.make({ path: doc.path, message: doc.path + ":" + mapping.line + ": frontmatter must be a mapping" })
    )
  if (Frontmatter.guards.Unparsed(mapping))
    return Effect.fail(
      RepoError.make({ path: doc.path, message: doc.path + ":" + mapping.line + ": " + mapping.reason })
    )
  if (
    !Frontmatter.guards.Mapping(mapping) ||
    !R.has(mapping.fields, "from") ||
    originAction({ type: mapping.fields.type, value: mapping.fields.from }) !== undefined
  )
    return Effect.void
  return namesGoalExploration({ graph, doc, from: mapping.fields.from })
    ? Effect.void
    : Effect.fail(
        RepoError.make({
          path: doc.path,
          message: doc.path + ": from must name the exploration of a goal specification"
        })
      )
}

/** Refuse frozen verdicts whose bytes are not the authorized ones: before the sweep, after it, or as the manifest holds. */
const checkVerdicts = Effect.fnUntraced(function* ({
  graph,
  root,
  close
}: {
  readonly graph: DocumentGraph
  readonly root: string
  readonly close: boolean
}): Effect.fn.Return<void, RepoError, Repo> {
  if (!HashMap.has(graph.documents, verdictsOrigin.path)) return
  const repo = yield* Repo
  const bytes = yield* repo.bytes(repo.join(root, verdictsOrigin.path))
  const hash = yield* repo.sha256(bytes)
  // After the origin sweep the freeze manifest owns later authorized changes to the verdicts.
  const expected = HashMap.has(graph.documents, sweepHistory)
    ? (yield* frozenLogs())[verdictsOrigin.path]
    : verdictsOrigin.after
  if (hash !== expected && !(close && hash === verdictsOrigin.before))
    return yield* RepoError.make({
      path: verdictsOrigin.path,
      message: verdictsOrigin.path + ": frozen verdicts differ from the authorized bytes"
    })
})

/** Write one edit through a temporary file, refusing a document changed since it was read. */
const writeEdit = Effect.fnUntraced(function* (
  edit: OriginEdit
): Effect.fn.Return<void, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem | Scope.Scope> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const bytes = yield* fs.readFile(edit.absolute)
  if ((yield* fs.realPath(edit.absolute)) !== edit.absolute || !Eq.equals(bytes, new TextEncoder().encode(edit.before)))
    return yield* RepoError.make({
      path: edit.path,
      message: edit.path + ": changed before write; rerun for remaining documents"
    })
  const temp = yield* fs.makeTempFileScoped({ directory: repo.dirname(edit.absolute), prefix: ".origin-" })
  yield* fs.writeFileString(temp, edit.after)
  yield* fs.chmod(temp, (yield* fs.stat(edit.absolute)).mode)
  yield* fs.rename(temp, edit.absolute)
}, Effect.scoped)

/** Record the sweep's completion, never through a symbolic link. */
const recordSweep = Effect.fnUntraced(function* (
  root: string
): Effect.fn.Return<void, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem | Scope.Scope> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const path = repo.join(root, sweepHistory)
  const parent = repo.dirname(path)
  if ((yield* fs.realPath(parent)) !== parent)
    return yield* RepoError.make({ path, message: "cannot write the sweep history through a symbolic link" })
  const temp = yield* fs.makeTempFileScoped({ directory: parent, prefix: ".origin-" })
  yield* fs.writeFileString(temp, A.join(receipt, "\n"))
  yield* fs.chmod(temp, 0o644)
  yield* fs.link(temp, path)
})

/** What the sweep did, or would do. */
const sweepReport = ({
  edits,
  close,
  write
}: {
  readonly edits: ReadonlyArray<OriginEdit>
  readonly close: boolean
  readonly write: boolean
}): ReadonlyArray<Line> => [
  ...A.map(edits, (e) => out(`docs migrate-origins  ${e.path}:${e.line}  ${e.action}`)),
  ...(close
    ? [out(`docs migrate-origins  ${sweepHistory}  ${write ? "recorded" : "would record"} sweep completion`)]
    : []),
  out(`docs migrate-origins  ${edits.length} documents ${write ? "changed" : "would change"}`)
]

/**
 * Preview or apply every origin edit, checking all inputs before the first write.
 *
 * @category programs
 */
export const docsMigrateOrigins = Effect.fn("Docs.migrateOrigins")(function* (
  write: boolean
): Effect.fn.Return<
  ReadonlyArray<Line>,
  RepoError | PlatformError.PlatformError,
  Corpus | Repo | FileSystem.FileSystem | Scope.Scope
> {
  const graph = yield* (yield* Corpus).graph
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.realPath(repo.root)
  for (const unread of graph.unread)
    return yield* RepoError.make({ path: unread.path, message: unread.path + ": " + unread.reason })
  const documents = HashMap.values(graph.documents)
  yield* Effect.forEach(documents, (doc) => checkOrigin({ graph, doc }), { concurrency: 1, discard: true })
  const close = HashMap.has(graph.documents, commandHistory) && !HashMap.has(graph.documents, sweepHistory)
  yield* checkVerdicts({ graph, root, close })
  const edits = yield* Effect.forEach(
    originals(graph),
    Effect.fnUntraced(function* (original): Effect.fn.Return<OriginEdit, RepoError | PlatformError.PlatformError> {
      const { path, mapping, action } = original
      const absolute = repo.join(root, path)
      const fail = (message: string) => RepoError.make({ path, message: path + ": " + message })
      if ((yield* fs.realPath(absolute)) !== absolute) return yield* fail("cannot migrate through a symbolic link")
      if (!canMigrate({ graph, original }))
        return yield* fail(
          "origin conflicts with its replacement, has no ruled predecessor, or names an invalid target"
        )
      const bytes = yield* fs.readFile(absolute)
      const before = yield* Effect.try({
        try: () => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes),
        catch: () => fail("invalid UTF-8")
      })
      if (!Eq.equals(frontmatterOf(before), mapping)) return yield* fail("frontmatter changed during preflight; rerun")
      const next = migrateOrigin({ path, text: before, mapping })
      if (O.isNone(next)) return yield* fail("cannot rewrite the origin without changing other fields")
      if (
        path === verdictsOrigin.path &&
        (yield* repo.sha256(new TextEncoder().encode(next.value))) !== verdictsOrigin.after
      )
        return yield* fail("rewritten verdicts differ from the authorized hash")
      return { path, absolute, before, after: next.value, action, line: mapping.keys.from }
    }),
    { concurrency: 1 }
  )
  if (write) yield* Effect.forEach(edits, writeEdit, { concurrency: 1, discard: true })
  if (write && close) yield* recordSweep(root)
  return sweepReport({ edits, close, write })
})
