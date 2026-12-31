/**
 * What the site holds of an offline draft that was shared, read from its database and not from a screen. Each drill
 * shares a file under a name of its own, so the name finds everything the file led to.
 *
 * @packageDocumentation
 */

import type { DatabaseSync } from "node:sqlite"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../../../../src/internal/identity.ts"
import { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { stepLimit } from "./Sample.task.ts"

/** One import as the site stores it. */
class StoredDraft extends S.Opaque<StoredDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "The import" }),
    organizationId: S.String.annotateKey({ description: "The organization it belongs to" })
  }).pipe($I.annotate("StoredDraft", { description: "An import that a shared file became" }))
) {}

/** One fact of an import's history. A match or an edit names who made it, and an edit its row and values. */
class StoredFact extends S.Opaque<StoredFact, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.String.annotateKey({ description: "What the history keeps it as" }),
    payload: S.fromJsonString(
      S.Struct({
        _tag: S.optionalKey(S.String).annotateKey({ description: "What happened" }),
        by: S.optionalKey(S.String).annotateKey({ description: "The member who did it" }),
        row: S.optionalKey(S.String).annotateKey({ description: "The row it is about" }),
        flags: S.optionalKey(S.String).annotateKey({ description: "The decision, as text" })
      })
    ).annotateKey({ description: "What happened, as the import keeps it" })
  }).pipe($I.annotate("StoredFact", { description: "One fact of an import's history" }))
) {}

/** What the import holds for one row now. */
class StoredDecision extends S.Opaque<StoredDecision, { readonly brand: unique symbol }>()(
  S.Struct({
    row: S.String.annotateKey({ description: "The row" }),
    decision: S.String.annotateKey({ description: "The decision in force, as text" }),
    by: S.String.annotateKey({ description: "The member who made it" })
  }).pipe($I.annotate("StoredDecision", { description: "The decision in force on one row" }))
) {}

/** Everything the site holds that came from one shared file. */
class StoredFile extends S.Opaque<StoredFile, { readonly brand: unique symbol }>()(
  S.Struct({
    uploads: S.Int.annotateKey({ description: "Uploads that have not become an import" }),
    pieces: S.Int.annotateKey({ description: "Pieces those uploads hold" }),
    drafts: S.Array(StoredDraft).annotateKey({ description: "Imports the file became" }),
    facts: S.Array(StoredFact).annotateKey({ description: "What happened to those imports, oldest first" }),
    decisions: S.Array(StoredDecision).annotateKey({ description: "The decisions in force" }),
    items: S.Int.annotateKey({ description: "Items stored from those imports" })
  }).pipe($I.annotate("StoredFile", { description: "What the site holds of one shared file" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/**
 * What the site holds of one shared file.
 *
 * @category models
 */
export interface SharedFile extends Pick<StoredFile, "decisions" | "drafts" | "items" | "pieces" | "uploads"> {
  /** The column matches members made, each time one reached the import. */
  readonly matches: number
  /** The edits members made, each time one reached the import. The undo of one that had reached it is one more. */
  readonly edits: number
}

const summary = ({ facts, ...rest }: StoredFile): SharedFile => ({
  ...rest,
  matches: A.countBy(facts, ({ payload }) => payload._tag === "Matched" && payload.by !== undefined),
  edits: A.countBy(facts, ({ payload }) => payload._tag === "Own")
})

/**
 * Whether the decision in force on a row holds a text.
 *
 * @category predicates
 */
export const decided = (input: { readonly file: SharedFile; readonly row: string; readonly text: string }): boolean =>
  A.some(input.file.decisions, ({ row, decision }) => row === input.row && Str.includes(input.text)(decision))

const read = (fileName: string) => (db: DatabaseSync) => {
  const count = (sql: string) => db.prepare(sql).get(fileName)?.["n"]
  const all = (sql: string) => db.prepare(sql).all(fileName)
  const mine = "importId IN (SELECT id FROM importDraft WHERE fileName = ?)"
  return {
    uploads: count("SELECT count(*) AS n FROM importUpload WHERE fileName = ?"),
    pieces: count(
      "SELECT count(*) AS n FROM importUploadChunk WHERE uploadId IN (SELECT id FROM importUpload WHERE fileName = ?)"
    ),
    drafts: all("SELECT id, organizationId FROM importDraft WHERE fileName = ?"),
    facts: all(`SELECT kind, payload FROM importDraftFact WHERE ${mine} ORDER BY importId, seq, position`),
    decisions: all(
      `SELECT rowId AS row, decisionJson AS decision, decidedById AS by FROM importDecision WHERE ${mine} ORDER BY rowId`
    ),
    items: count(`SELECT count(*) AS n FROM itemRow WHERE ${mine}`)
  }
}

/**
 * A read of the site's own database.
 *
 * @category models
 */
export type ReadStore = <Out>(query: (db: DatabaseSync) => Out) => Effect.Effect<Out, JourneyFailed | StepThrew>

/**
 * Read what the site holds of the file with this name.
 *
 * @category programs
 */
export const sharedFile = (store: ReadStore) => (fileName: string) =>
  store(read(fileName)).pipe(
    Effect.flatMap(StoredFile.decodeUnknownEffect),
    Effect.map(summary),
    Effect.catchTag("SchemaError", StepThrew.fromCause)
  )

/**
 * Wait until the site holds of a file what a request that was already answered led to. The answer goes out a moment
 * before the tables show the change.
 *
 * @category programs
 */
export const fileShows = (store: ReadStore) =>
  Effect.fnUntraced(function* (input: {
    readonly fileName: string
    readonly what: string
    readonly enough: (file: SharedFile) => boolean
  }): Effect.fn.Return<SharedFile, JourneyFailed | StepThrew> {
    const { fileName, what, enough } = input
    const found = yield* sharedFile(store)(fileName).pipe(
      Effect.repeat({ schedule: Schedule.spaced("100 millis"), until: enough }),
      Effect.timeoutOption(stepLimit)
    )
    if (O.isSome(found)) return found.value
    const now = yield* sharedFile(store)(fileName)
    return yield* JourneyFailed.make({ message: `${what}: the site holds ${Formatter.formatJson(now)}.` })
  })

/**
 * Every stored item of an organization with its fields and version, as text to compare with a later reading.
 *
 * @category programs
 */
export const inventoryOf = (store: ReadStore) => (organization: string) =>
  store((db) =>
    db.prepare("SELECT item, fields, version FROM itemRow WHERE organizationId = ? ORDER BY item").all(organization)
  ).pipe(Effect.map((rows) => Formatter.formatJson(rows)))

/**
 * The unit cost an organization stores for an item, as its digits.
 *
 * @category programs
 */
export const storedCost =
  (store: ReadStore) =>
  ({ organization, sku }: { readonly organization: string; readonly sku: string }) =>
    store(
      (db) =>
        db
          .prepare(
            "SELECT json_extract(fields, '$.unitCost') AS cost FROM itemRow WHERE organizationId = ? AND json_extract(fields, '$.sku') = ?"
          )
          .get(organization, sku)?.["cost"]
    ).pipe(Effect.map(String))

/**
 * The one import the file became, once the tables show it. A second one is a fault of its own.
 *
 * @category programs
 */
export const oneImport = (store: ReadStore) =>
  Effect.fnUntraced(function* (fileName: string): Effect.fn.Return<StoredDraft, JourneyFailed | StepThrew> {
    const { drafts } = yield* fileShows(store)({
      fileName,
      what: "A finished upload",
      enough: (file) => A.isReadonlyArrayNonEmpty(file.drafts)
    })
    const [draft] = drafts
    if (drafts.length !== 1 || draft === undefined)
      return yield* JourneyFailed.make({ message: `${fileName} became ${drafts.length} imports.` })
    return draft
  })
