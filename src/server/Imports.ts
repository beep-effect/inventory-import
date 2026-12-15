// Storage for imports: the staged file, what each confirm did with each row, the records it created, and taking a
// confirm back. SQL lives here only; every statement filters on the organization, and goes through a Schema both ways
// (`SqlSchema` for a read, `statement` from ./Sql.ts for a write). The rules not to break: a confirm is the only
// statement that writes to `record`, and a take-back the only one that deletes from it; each is one atomic batch whose
// every statement checks the same condition (the import is still open; the confirm is still in force), so a second
// press, a retry or another tab writes nothing.
import { D1Client } from "@effect/sql-d1"
import { Array as Arr, Context, DateTime, Effect, Layer, Option, Order, Record as Rec, Result, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { SqlClient, SqlSchema, type Statement } from "effect/sql"
import {
  ChangedRecord,
  ChangeRecord,
  changedRecordsShown,
  type DecisionDelta,
  ImportEvent,
  RowOutcome,
  type TakeBackState
} from "../api/v1/Api.ts"
import { type Member, MemberId, OrganizationId } from "../domain/Identity.ts"
import { type FileProblem, fileProblem } from "../domain/FileProblem.ts"
import { codeKey, type RecordFields, RecordFields as RecordFieldsSchema, StoredRecord, Unit } from "../domain/Record.ts"
import {
  Change,
  MappingChoice,
  RowDecision,
  type SavedDecisions,
  StagedHead,
  StagedRow,
  type StagedTable
} from "../domain/RecordImport.ts"
import { abandonedAfterMinutes, chunkRows, maxChunkChars } from "../domain/Upload.ts"
import { batchOn, NoRows, run, statement } from "./Sql.ts"

/** An import as stored, without its rows. */
export const Draft = Schema.Struct({
  id: Schema.String,
  fileName: Schema.String,
  headJson: Schema.String,
  rowCount: Schema.Int,
  status: Schema.Literals(["open", "imported", "takenBack"]),
  actorName: Schema.String,
  createdAt: Schema.String,
  importedBy: Schema.NullOr(Schema.String),
  importedAt: Schema.NullOr(Schema.String),
  revision: Schema.Int,
  needsAtStart: Schema.Int,
  choicesJson: Schema.String
}).annotate({ description: "An import as stored, without its rows" })
/** The decoded value of `Draft`: an import as stored, without its rows. */
export type Draft = typeof Draft.Type

/** What the commit is told about one record of the file: the review's verdict, and the record when it is ready. */
export type CommitRow = {
  readonly rowNumber: number
  /** Which of its row's records it is: 0 when the row is one record, 1, 2, ... when it holds several. */
  readonly part: number
  readonly code: string
  readonly name: string
  readonly status: "ready" | "already" | "notImported"
  readonly reason: string
  readonly decidedBy: "person" | "nobody" | null
  /** Who left the row out, when someone did. */
  readonly decidedByName: string | null
  readonly record: RecordFields | null
  /** The values that differ from the file, for a row that is ready. */
  readonly changes: ReadonlyArray<Change & { readonly decidedByName: string | null }>
}

/** The saved draft of a review, and who last decided each row. */
export type StoredDecisions = {
  readonly decisions: SavedDecisions
  readonly authors: Readonly<Record<string, string>>
}

/** What saving the column choices did: saved them, found them already so (nothing written), or found the import closed. */
export type ChoicesSaved = "saved" | "same" | "closed"

const textOf = (record: RecordFields | null): number =>
  record === null ? 0 : record.code.length + record.name.length + (record.note ?? "").length

/** An upload that has not finished: who started it, what file, and how many rows in how many pieces will follow. */
export const Upload = Schema.Struct({
  id: Schema.String,
  fileName: Schema.String,
  headJson: Schema.String,
  rowCount: Schema.Int,
  chunkCount: Schema.Int
}).annotate({ description: "An unfinished upload, without its pieces" })
/** The decoded value of `Upload`: an upload that has not finished. */
export type Upload = typeof Upload.Type

/**
 * Splits rows into groups for one statement each: at most `chunkRows` rows and about 600,000 characters of text,
 * so the JSON a statement carries stays well under D1's 2 MB limit on a value however long the cells are.
 */
const bySize = <A>(rows: ReadonlyArray<A>, size: (row: A) => number): ReadonlyArray<ReadonlyArray<A>> => {
  const groups: Array<Array<A>> = []
  let current: Array<A> = []
  let weight = 0
  for (const row of rows) {
    const cost = size(row) + 200
    if (current.length > 0 && (current.length >= chunkRows || weight + cost > 600_000)) {
      groups.push(current)
      current = []
      weight = 0
    }
    current.push(row)
    weight += cost
  }
  if (current.length > 0) groups.push(current)
  return groups
}

/**
 * A record as SQLite stores it, decoded by the services that read `record` (here and `Records`). The unit is checked
 * against the list on the way out, as the Schema checked it on the way in.
 */
export const RecordRow = Schema.Struct({ ...StoredRecord.fields, unit: Unit }).annotate({
  description: "A record row as SQLite stores it"
})

/** The columns of `record` that `RecordRow` reads, in one place for every query that answers records. */
export const recordColumns = (sql: SqlClient.SqlClient) =>
  sql`id, code, name, quantity, unit, priceCents, date, note, createdAt, createdBy, revision`

const HeadJson = Schema.fromJsonString(StagedHead)
const RowsJson = Schema.fromJsonString(Schema.Array(StagedRow))
const DecisionJson = Schema.fromJsonString(RowDecision)
const ChoicesJson = Schema.fromJsonString(Schema.Array(MappingChoice))
const IdList = Schema.fromJsonString(Schema.Array(Schema.String)).annotate({
  description: "Ids or keys bound as one JSON parameter and read with json_each"
})

const Scope = Schema.Struct({ org: OrganizationId, id: Schema.String }).annotate({
  description: "One row of one organization, by id"
})
const Ids = Schema.Array(Schema.Struct({ id: Schema.String })).annotate({ description: "The ids a write returned" })
const Count = Schema.Array(Schema.Struct({ n: Schema.Int })).annotate({ description: "One COUNT(*)" })
/** Who is acting and where: every write is scoped to the actor's organization and names them in the audit line. */
const Acting = { org: OrganizationId, actor: MemberId, name: Schema.String }

// One decision as it travels to SQL: the row it is for, and the decision as the JSON `importDecision` stores.
const DecisionEntry = Schema.Struct({ rowId: Schema.String, json: DecisionJson })
const DecisionEntries = Schema.fromJsonString(Schema.Array(DecisionEntry))

// One record a confirm writes, as it travels to SQL, with the key that makes the code unique.
const RecordInsert = Schema.Struct({
  ...RecordFieldsSchema.fields,
  id: Schema.String,
  rowNumber: Schema.Int,
  part: Schema.Int,
  codeKey: Schema.String
}).annotate({ description: "A record a confirm writes, as the JSON one statement reads with json_each" })
const RecordInserts = Schema.fromJsonString(Schema.Array(RecordInsert))

// What a confirm records for one record of the file.
const OutcomeInsert = Schema.Struct({
  rowNumber: Schema.Int,
  part: Schema.Int,
  code: Schema.String,
  name: Schema.String,
  status: Schema.Literals(["ready", "already", "notImported"]),
  reason: Schema.String,
  decidedBy: Schema.NullOr(Schema.Literals(["person", "nobody"])),
  decidedByName: Schema.NullOr(Schema.String)
}).annotate({ description: "The review's verdict on one row, before the confirm knows whether its record landed" })
const OutcomeInserts = Schema.fromJsonString(Schema.Array(OutcomeInsert))

// One changed value a confirm records.
const ChangeInsert = Schema.Struct({
  ...Change.fields,
  rowNumber: Schema.Int,
  part: Schema.Int,
  code: Schema.String,
  decidedByName: Schema.NullOr(Schema.String)
}).annotate({ description: "One value a confirm writes that differs from the file" })
const ChangeInserts = Schema.fromJsonString(Schema.Array(ChangeInsert))

const ChangeRow = Schema.Struct({
  ...ChangeRecord.fields,
  part: Schema.Int,
  takenBack: Schema.BooleanFromBit
}).annotate({
  description:
    "A changed value as stored, with its part (0 for a row that is one record) and whether its record was taken back as 0 or 1"
})

// What a confirm stored for one record of the file, its part as stored: 0 for a row that is one record.
const OutcomeRow = Schema.Struct({ ...RowOutcome.fields, part: Schema.Int }).annotate({
  description: "What the confirms did with one record of the file, as stored"
})

/** A part as the API says it: left out for a row that is one record (stored as 0), so those answers are as before. */
const partOf = (part: number): { readonly part?: number } => (part === 0 ? {} : { part })

// A confirm as `importBatch` stores it: what it did, and the take-back that reversed it, if one did.
const BatchRow = Schema.Struct({
  id: Schema.String,
  confirmedByName: Schema.String,
  confirmedAt: Schema.String,
  created: Schema.Int,
  already: Schema.Int,
  notImported: Schema.Int,
  takenBackByName: Schema.NullOr(Schema.String),
  takenBackAt: Schema.NullOr(Schema.String),
  removed: Schema.Int,
  kept: Schema.Int
}).annotate({ description: "One confirm of an import, and its take-back when there was one" })

const ChangedRecordRow = Schema.Struct({
  code: Schema.String,
  name: Schema.String,
  changedBy: Schema.NullOr(Schema.String),
  changedAt: Schema.NullOr(Schema.String)
}).annotate({ description: "A record someone changed after the import, with who and when as stored" })

/** Data access for imports and the records they create. */
export class Imports extends Context.Service<
  Imports,
  {
    /**
     * Starts an upload: stores the file's head and how many rows will follow, and answers its id. A begin with a key
     * the same person already used answers that upload instead of starting a second. Deletes the organization's
     * uploads that were left unfinished for over an hour. A head too large to store is the file's problem, answered
     * as one (`tooLarge`), and nothing is stored.
     */
    beginUpload(
      actor: Member,
      key: string,
      head: StagedHead,
      counts: { readonly rowCount: number; readonly chunkCount: number }
    ): Effect.Effect<Result.Result<string, FileProblem>>
    /** The caller's own unfinished upload with this id. Another member's, or one that finished, is none. */
    findUpload(actor: Member, id: string): Effect.Effect<Option.Option<Upload>>
    /**
     * Stores one piece of an upload. Storing the same piece again stores nothing (the first stays), and a piece for
     * an upload that is gone (cancelled meanwhile) stores nothing either. A piece too large to store is the file's
     * problem, answered as one (`tooLarge`), and nothing is stored.
     */
    putChunk(
      actor: Member,
      upload: Upload,
      seq: number,
      rows: ReadonlyArray<StagedRow>
    ): Effect.Effect<Result.Result<void, FileProblem>>
    /** Every piece of an upload that has arrived, in order. */
    uploadChunks(
      actor: Member,
      upload: Upload
    ): Effect.Effect<ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<StagedRow> }>>
    /**
     * Turns an upload into an import with the same id, in one batch: the import, its chunks, the audit line, and the
     * upload deleted. Writes no record. Returns false when the upload was gone, in which case nothing was written.
     */
    finishUpload(actor: Member, upload: Upload, needsAtStart: number): Effect.Effect<boolean>
    /** Deletes an unfinished upload and its pieces. Returns false when there was none (finished, or already gone). */
    discardUpload(actor: Member, id: string): Effect.Effect<boolean>
    /** One import of the organization, without its rows. */
    find(organizationId: OrganizationId, id: string): Effect.Effect<Option.Option<Draft>>
    /**
     * The organization's open imports, newest first, at most `limit` of them, and how many are open in all, so the
     * first screen can say how many it left out.
     */
    listOpen(
      organizationId: OrganizationId,
      limit: number
    ): Effect.Effect<{ readonly drafts: ReadonlyArray<Draft>; readonly total: number }>
    /**
     * Removes an import that has no record in force, with everything that hangs off it (its confirms and what they
     * noted, once every one was taken back), and records who removed it, in one atomic batch. Returns false, having
     * written nothing, when the import is gone, is not open, or still has records: those must stay.
     */
    remove(actor: Member, draft: Draft): Effect.Effect<boolean>
    /** The saved draft: each row's decision, and who made it. */
    decisions(organizationId: OrganizationId, importId: string): Effect.Effect<StoredDecisions>
    /**
     * Saves what changed in the draft, row by row, under the member's name, and answers the draft's revision. A
     * delta that changes nothing (the same save sent again) writes nothing and leaves the revision as it is. None when
     * the import is no longer open (nothing is saved then).
     */
    decide(actor: Member, draft: Draft, delta: DecisionDelta): Effect.Effect<Option.Option<number>>
    /** The columns people chose for fields, as stored with the draft. */
    choices(draft: Draft): Effect.Effect<ReadonlyArray<MappingChoice>>
    /**
     * Points fields at file columns (or at none), with its audit line. Choices that are already so write nothing,
     * and an import that is no longer open writes nothing either.
     */
    setChoices(
      actor: Member,
      draft: Draft,
      choices: ReadonlyArray<MappingChoice>,
      detail: string
    ): Effect.Effect<ChoicesSaved>
    /**
     * The records of the file an earlier confirm of this import created and still has, by row and part (0 when the
     * row is one record).
     */
    createdRows(
      organizationId: OrganizationId,
      importId: string
    ): Effect.Effect<ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>>
    /**
     * Replaces the stored decision of rows that already have one, keeping who made them. Used when the app itself
     * has to take back an acceptance (the proposal behind it changed), which is not a decision by the person acting.
     */
    rewriteDecisions(actor: Member, draft: Draft, set: SavedDecisions): Effect.Effect<void>
    /**
     * Opens a confirmed or taken-back import again for its rows to be decided. Records it created and still has are
     * untouched. Opening one that is open already writes nothing.
     */
    reopen(actor: Member, draft: Draft): Effect.Effect<void>
    /** Every changed value the organization's imports wrote, newest import first. */
    changes(organizationId: OrganizationId): Effect.Effect<ReadonlyArray<ChangeRecord>>
    /** The staged file, rows included, exactly as it was sent. */
    table(organizationId: OrganizationId, draft: Draft): Effect.Effect<StagedTable>
    /** Which of these code keys the organization already has. Never another organization's records. */
    storedAmong(organizationId: OrganizationId, keys: ReadonlyArray<string>): Effect.Effect<ReadonlyArray<string>>
    /**
     * Records a confirm and writes its ready records, each row's outcome, the changed values and the audit line, in
     * one atomic batch. Returns false when the import was no longer open, in which case nothing was written.
     */
    commit(actor: Member, draft: Draft, rows: ReadonlyArray<CommitRow>): Effect.Effect<boolean>
    /**
     * Takes back the import's confirms named in `confirms` that are still in force, in one atomic batch: removes
     * their records that nobody has changed since (revision 1), keeps the ones someone changed, marks the rows of
     * the removed records, records who took them back with the counts, and writes the audit line. Returns false, having
     * written nothing, when none of those confirms is in force any more (taken back already: a second press).
     */
    takeBack(actor: Member, draft: Draft, confirms: ReadonlyArray<string>): Effect.Effect<boolean>
    /** Every confirm and take-back of the import, oldest first, with the numbers they stored. */
    history(organizationId: OrganizationId, importId: string): Effect.Effect<ReadonlyArray<ImportEvent>>
    /** What taking the import back would do now, read from the records and confirms as stored. */
    takeBackState(organizationId: OrganizationId, importId: string): Effect.Effect<TakeBackState>
    /** What the confirms did with each row of the file, by row. */
    outcomes(organizationId: OrganizationId, importId: string): Effect.Effect<ReadonlyArray<RowOutcome>>
    /** Every record of the organization, by code. */
    records(organizationId: OrganizationId): Effect.Effect<ReadonlyArray<StoredRecord>>
  }
>()("outside-grade/server/Imports") {
  static readonly layer = Layer.effect(
    Imports,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const d1 = yield* D1Client.D1Client
      const batch = batchOn(d1)
      const random = yield* SecureRandom.SecureRandom
      const now = DateTime.now.pipe(Effect.map(DateTime.formatIso))
      const acting = (actor: Member) => ({ org: actor.organizationId, actor: actor.id, name: actor.name })

      // -- Reads ---------------------------------------------------------------------------------------------------

      const draftColumns = sql`id, fileName, headJson, rowCount, status, actorName, createdAt, importedBy, importedAt,
        revision, needsAtStart, choicesJson`
      const findDraft = SqlSchema.findOneOption({
        Request: Scope,
        Result: Draft,
        execute: ({ org, id }) =>
          sql`SELECT ${draftColumns} FROM importDraft WHERE organizationId = ${org} AND id = ${id}`
      })
      const findOpen = SqlSchema.findAll({
        Request: Schema.Struct({ org: OrganizationId, limit: Schema.Int }),
        Result: Draft,
        execute: ({ org, limit }) =>
          sql`SELECT ${draftColumns} FROM importDraft WHERE organizationId = ${org} AND status = 'open'
            ORDER BY createdAt DESC, rowid DESC LIMIT ${limit}`
      })
      const countOpen = SqlSchema.findOne({
        Request: OrganizationId,
        Result: Schema.Struct({ n: Schema.Int }),
        execute: (org) => sql`SELECT COUNT(*) AS n FROM importDraft WHERE organizationId = ${org} AND status = 'open'`
      })
      const findDecisions = SqlSchema.findAll({
        Request: Scope,
        Result: Schema.Struct({ rowId: Schema.String, decisionJson: Schema.String, decidedByName: Schema.String }),
        execute: ({ org, id }) =>
          sql`SELECT rowId, decisionJson, decidedByName FROM importDecision
            WHERE organizationId = ${org} AND importId = ${id}`
      })
      // A value counts as taken back when its confirm was taken back and the record it went into is gone with it; a
      // record that was kept because someone had changed it still holds the value.
      const findChanges = SqlSchema.findAll({
        Request: OrganizationId,
        Result: ChangeRow,
        execute: (org) =>
          sql`SELECT c.importId, d.fileName, c.rowNumber, c.code, c.field, c.fromValue AS "from", c.toValue AS "to",
              c.source, c.decidedBy, c.decidedByName, c.how, c.basis, c.confidence, c.createdAt,
              c.part, (b.takeBackId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM record i
                WHERE i.organizationId = c.organizationId AND i.batchId = c.batchId AND i.sourceRow = c.rowNumber
                  AND i.sourcePart = c.part)) AS takenBack
            FROM importChange c
            JOIN importDraft d ON d.organizationId = c.organizationId AND d.id = c.importId
            JOIN importBatch b ON b.organizationId = c.organizationId AND b.id = c.batchId
            WHERE c.organizationId = ${org} ORDER BY c.createdAt DESC, c.rowNumber, c.part, c.field LIMIT 5000`
      })
      const findChunks = SqlSchema.findAll({
        Request: Scope,
        Result: Schema.Struct({ rowsJson: Schema.String }),
        execute: ({ org, id }) =>
          sql`SELECT rowsJson FROM importChunk WHERE organizationId = ${org} AND importId = ${id} ORDER BY seq`
      })
      const findOutcomes = SqlSchema.findAll({
        Request: Scope,
        Result: OutcomeRow,
        execute: ({ org, id }) =>
          sql`SELECT rowNumber, part, code, name, outcome, reason, decidedBy, decidedByName FROM importOutcome
            WHERE organizationId = ${org} AND importId = ${id} ORDER BY rowNumber, part`
      })
      const findRecords = SqlSchema.findAll({
        Request: OrganizationId,
        Result: RecordRow,
        execute: (org) => sql`SELECT ${recordColumns(sql)} FROM record WHERE organizationId = ${org} ORDER BY code`
      })
      const findCreatedRows = SqlSchema.findAll({
        Request: Scope,
        Result: Schema.Struct({ rowNumber: Schema.Int, part: Schema.Int }),
        execute: ({ org, id }) =>
          sql`SELECT rowNumber, part FROM importOutcome
            WHERE organizationId = ${org} AND importId = ${id} AND outcome = 'created' ORDER BY rowNumber, part`
      })
      const findStored = SqlSchema.findAll({
        Request: Schema.Struct({ org: OrganizationId, keys: IdList }),
        Result: Schema.Struct({ codeKey: Schema.String }),
        execute: ({ org, keys }) =>
          sql`SELECT codeKey FROM record WHERE organizationId = ${org}
            AND codeKey IN (SELECT value FROM json_each(${keys}))`
      })
      const findBatches = SqlSchema.findAll({
        Request: Scope,
        Result: BatchRow,
        execute: ({ org, id }) =>
          sql`SELECT id, confirmedByName, confirmedAt, created, already, notImported, takenBackByName, takenBackAt,
              removed, kept
            FROM importBatch WHERE organizationId = ${org} AND importId = ${id} ORDER BY confirmedAt, rowid`
      })
      const findUploadRow = SqlSchema.findOneOption({
        Request: Schema.Struct({ org: OrganizationId, actor: MemberId, id: Schema.String }),
        Result: Upload,
        execute: ({ org, actor, id }) =>
          sql`SELECT id, fileName, headJson, rowCount, chunkCount FROM importUpload
            WHERE organizationId = ${org} AND id = ${id} AND actorId = ${actor}`
      })
      const findUploadByKey = SqlSchema.findOne({
        Request: Schema.Struct({ org: OrganizationId, actor: MemberId, key: Schema.String }),
        Result: Schema.Struct({ id: Schema.String }),
        execute: ({ org, actor, key }) =>
          sql`SELECT id FROM importUpload WHERE organizationId = ${org} AND actorId = ${actor} AND requestKey = ${key}`
      })
      const findUploadChunks = SqlSchema.findAll({
        Request: Scope,
        Result: Schema.Struct({ seq: Schema.Int, rowsJson: Schema.String }),
        execute: ({ org, id }) =>
          sql`SELECT seq, rowsJson FROM importUploadChunk WHERE organizationId = ${org} AND uploadId = ${id}
            ORDER BY seq`
      })

      // -- Guards every write of a batch shares ----------------------------------------------------------------

      const stillOpen = (org: string, id: string) => sql`EXISTS (SELECT 1 FROM importDraft
        WHERE organizationId = ${org} AND id = ${id} AND status = 'open')`
      const stillUploading = (org: string, actor: string, id: string) => sql`EXISTS (SELECT 1 FROM importUpload
        WHERE organizationId = ${org} AND id = ${id} AND actorId = ${actor})`

      // -- Uploads ---------------------------------------------------------------------------------------------

      const UploadScope = Schema.Struct({ org: OrganizationId, actor: MemberId, id: Schema.String })
      const dropAbandonedChunks = statement({
        Request: Schema.Struct({ org: OrganizationId, before: Schema.String }),
        Result: NoRows,
        execute: (r) => sql`DELETE FROM importUploadChunk WHERE organizationId = ${r.org}
          AND uploadId IN (SELECT id FROM importUpload WHERE organizationId = ${r.org} AND createdAt < ${r.before})`
      })
      const dropAbandonedUploads = statement({
        Request: Schema.Struct({ org: OrganizationId, before: Schema.String }),
        Result: NoRows,
        execute: (r) => sql`DELETE FROM importUpload WHERE organizationId = ${r.org} AND createdAt < ${r.before}`
      })
      const insertUpload = statement({
        Request: Schema.Struct({
          ...Acting,
          id: Schema.String,
          key: Schema.String,
          fileName: Schema.String,
          headJson: HeadJson,
          rowCount: Schema.Int,
          chunkCount: Schema.Int,
          at: Schema.String
        }),
        Result: NoRows,
        execute: (r) => sql`INSERT INTO importUpload (id, organizationId, actorId, actorName, requestKey, fileName,
            headJson, rowCount, chunkCount, createdAt)
          VALUES (${r.id}, ${r.org}, ${r.actor}, ${r.name}, ${r.key}, ${r.fileName}, ${r.headJson}, ${r.rowCount},
            ${r.chunkCount}, ${r.at})
          ON CONFLICT (organizationId, actorId, requestKey) DO NOTHING`
      })

      const beginUpload = Effect.fn("Imports.beginUpload")(function* (
        actor: Member,
        key: string,
        head: StagedHead,
        counts: { readonly rowCount: number; readonly chunkCount: number }
      ) {
        const id = yield* random.uuidV4()
        const now = yield* DateTime.now
        const at = DateTime.formatIso(now)
        const before = DateTime.formatIso(DateTime.subtract(now, { minutes: abandonedAfterMinutes }))
        const headJson = yield* Schema.encodeEffect(HeadJson)(head).pipe(Effect.orDie)
        // D1 refuses a value over 2 MB. Say so in words before it does.
        if (headJson.length > maxChunkChars) {
          return Result.fail(fileProblem.tooLong({ fileName: head.fileName, part: "headings" }))
        }
        const org = actor.organizationId
        yield* batch([
          dropAbandonedChunks({ org, before }),
          dropAbandonedUploads({ org, before }),
          insertUpload({ ...acting(actor), id, key, fileName: head.fileName, headJson: head, ...counts, at })
        ]).pipe(Effect.orDie)
        // The upload this key started: the one just written, or the one an earlier begin with the same key wrote.
        const started = yield* findUploadByKey({ org, actor: actor.id, key }).pipe(Effect.orDie)
        return Result.succeed(started.id)
      })

      const insertChunk = statement({
        Request: Schema.Struct({
          ...UploadScope.fields,
          seq: Schema.Int,
          rowCount: Schema.Int,
          rows: RowsJson
        }),
        Result: NoRows,
        // The first copy of a piece stays: a retry carries the same rows, and a different second copy would be a
        // client mistake that must not replace rows already counted.
        execute: (r) => sql`INSERT INTO importUploadChunk (uploadId, organizationId, seq, rowCount, rowsJson)
          SELECT ${r.id}, ${r.org}, ${r.seq}, ${r.rowCount}, ${r.rows}
          WHERE ${stillUploading(r.org, r.actor, r.id)}
          ON CONFLICT (organizationId, uploadId, seq) DO NOTHING`
      })

      const putChunk = Effect.fn("Imports.putChunk")(function* (
        actor: Member,
        upload: Upload,
        seq: number,
        rows: ReadonlyArray<StagedRow>
      ) {
        const json = yield* Schema.encodeEffect(RowsJson)(rows)
        if (json.length > maxChunkChars) {
          return Result.fail(fileProblem.tooLong({ fileName: upload.fileName, part: "cells" }))
        }
        yield* run(
          insertChunk({ org: actor.organizationId, actor: actor.id, id: upload.id, seq, rowCount: rows.length, rows })
        )
        return Result.succeed(undefined)
      }, Effect.orDie)

      const uploadChunks = Effect.fn("Imports.uploadChunks")(function* (actor: Member, upload: Upload) {
        const chunks = yield* findUploadChunks({ org: actor.organizationId, id: upload.id })
        return yield* Effect.forEach(chunks, (chunk) =>
          Effect.map(Schema.decodeEffect(RowsJson)(chunk.rowsJson), (rows) => ({ seq: chunk.seq, rows }))
        )
      }, Effect.orDie)

      const draftFromUpload = statement({
        Request: Schema.Struct({ ...UploadScope.fields, at: Schema.String, needsAtStart: Schema.Int }),
        Result: NoRows,
        execute: (r) => sql`INSERT INTO importDraft (id, organizationId, actorId, actorName, fileName, headJson,
            rowCount, status, createdAt, needsAtStart)
          SELECT id, organizationId, actorId, actorName, fileName, headJson, rowCount, 'open', ${r.at}, ${r.needsAtStart}
          FROM importUpload WHERE organizationId = ${r.org} AND id = ${r.id} AND actorId = ${r.actor}`
      })
      const chunksFromUpload = statement({
        Request: UploadScope,
        Result: NoRows,
        execute: (r) => sql`INSERT INTO importChunk (importId, organizationId, seq, rowsJson)
          SELECT uploadId, organizationId, seq, rowsJson FROM importUploadChunk
          WHERE organizationId = ${r.org} AND uploadId = ${r.id} AND ${stillUploading(r.org, r.actor, r.id)}`
      })
      const uploadedLine = statement({
        Request: Schema.Struct({
          ...Acting,
          upload: Schema.String,
          activity: Schema.String,
          detail: Schema.String,
          at: Schema.String
        }),
        Result: NoRows,
        execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
          SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Uploaded a file', ${r.detail}, ${r.at}
          WHERE ${stillUploading(r.org, r.actor, r.upload)}`
      })
      const dropUploadChunks = statement({
        Request: UploadScope,
        Result: NoRows,
        execute: (r) => sql`DELETE FROM importUploadChunk WHERE organizationId = ${r.org} AND uploadId = ${r.id}
          AND ${stillUploading(r.org, r.actor, r.id)}`
      })
      const dropUpload = statement({
        Request: UploadScope,
        Result: Ids,
        execute: (r) => sql`DELETE FROM importUpload
          WHERE organizationId = ${r.org} AND id = ${r.id} AND actorId = ${r.actor} RETURNING id`
      })

      const finishUpload = Effect.fn("Imports.finishUpload")(function* (
        actor: Member,
        upload: Upload,
        needsAtStart: number
      ) {
        const activity = yield* random.uuidV4()
        const at = yield* now
        const scope = { org: actor.organizationId, actor: actor.id, id: upload.id }
        const [, , , , dropped] = yield* batch([
          draftFromUpload({ ...scope, at, needsAtStart }),
          chunksFromUpload(scope),
          uploadedLine({
            ...acting(actor),
            upload: upload.id,
            activity,
            detail: `${upload.fileName}: ${upload.rowCount} rows staged, nothing imported yet`,
            at
          }),
          dropUploadChunks(scope),
          dropUpload(scope)
        ]).pipe(Effect.orDie)
        // The last statement returns the upload's id only when this batch was the one that finished it.
        return dropped.length > 0
      })

      const discardUpload = Effect.fn("Imports.discardUpload")(function* (actor: Member, id: string) {
        const scope = { org: actor.organizationId, actor: actor.id, id }
        const [, dropped] = yield* batch([dropUploadChunks(scope), dropUpload(scope)]).pipe(Effect.orDie)
        return dropped.length > 0
      })

      // -- The staged file and its draft ---------------------------------------------------------------------

      const table = Effect.fn("Imports.table")(function* (organizationId: OrganizationId, draft: Draft) {
        const head = yield* Schema.decodeEffect(HeadJson)(draft.headJson)
        const chunks = yield* findChunks({ org: organizationId, id: draft.id })
        const rows = yield* Effect.forEach(chunks, (chunk) => Schema.decodeEffect(RowsJson)(chunk.rowsJson))
        return { ...head, rows: Arr.flatten(rows) }
      }, Effect.orDie)

      const decisions = Effect.fn("Imports.decisions")(function* (organizationId: OrganizationId, importId: string) {
        const rows = yield* findDecisions({ org: organizationId, id: importId })
        const decoded = yield* Effect.forEach(rows, (row) =>
          Effect.map(Schema.decodeEffect(DecisionJson)(row.decisionJson), (decision) => [row.rowId, decision] as const)
        )
        return {
          decisions: Rec.fromEntries(decoded),
          authors: Rec.fromEntries(Arr.map(rows, (row) => [row.rowId, row.decidedByName] as const))
        }
      }, Effect.orDie)

      // A decision differs from what is stored when the row has none yet, or a different one.
      const differs = (org: string, id: string, entries: string) => sql`EXISTS (SELECT 1 FROM json_each(${entries}) j
        WHERE NOT EXISTS (SELECT 1 FROM importDecision d WHERE d.organizationId = ${org} AND d.importId = ${id}
          AND d.rowId = json_extract(j.value, '$.rowId') AND d.decisionJson = json_extract(j.value, '$.json')))`
      const clears = (org: string, id: string, rowIds: string) => sql`EXISTS (SELECT 1 FROM importDecision
        WHERE organizationId = ${org} AND importId = ${id} AND rowId IN (SELECT value FROM json_each(${rowIds})))`
      const DeltaRequest = Schema.Struct({
        org: OrganizationId,
        id: Schema.String,
        sets: Schema.Array(DecisionEntries),
        clears: Schema.Array(IdList)
      })
      // Bumps the revision only when the delta changes something, before the writes below make it true.
      const bumpRevision = statement({
        Request: DeltaRequest,
        Result: NoRows,
        execute: (r) => {
          const changes: ReadonlyArray<Statement.Fragment> = [
            ...Arr.map(r.sets, (entries) => differs(r.org, r.id, entries)),
            ...Arr.map(r.clears, (rowIds) => clears(r.org, r.id, rowIds))
          ]
          return sql`UPDATE importDraft SET revision = revision + 1
            WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open' AND (${sql.or(changes)})`
        }
      })
      const upsertDecisions = statement({
        Request: Schema.Struct({ ...Acting, id: Schema.String, entries: DecisionEntries, at: Schema.String }),
        Result: NoRows,
        // The same decision sent again leaves the row (and who made it) as it is.
        execute: (r) => sql`INSERT INTO importDecision (importId, organizationId, rowId, decisionJson, decidedById,
            decidedByName, updatedAt)
          SELECT ${r.id}, ${r.org}, json_extract(value, '$.rowId'), json_extract(value, '$.json'), ${r.actor}, ${r.name},
            ${r.at}
          FROM json_each(${r.entries}) WHERE ${stillOpen(r.org, r.id)}
          ON CONFLICT (organizationId, importId, rowId) DO UPDATE SET decisionJson = excluded.decisionJson,
            decidedById = excluded.decidedById, decidedByName = excluded.decidedByName, updatedAt = excluded.updatedAt
          WHERE importDecision.decisionJson IS NOT excluded.decisionJson`
      })
      const clearDecisions = statement({
        Request: Schema.Struct({ org: OrganizationId, id: Schema.String, rowIds: IdList }),
        Result: NoRows,
        execute: (r) => sql`DELETE FROM importDecision WHERE organizationId = ${r.org} AND importId = ${r.id}
          AND rowId IN (SELECT value FROM json_each(${r.rowIds})) AND ${stillOpen(r.org, r.id)}`
      })
      const openRevision = statement({
        Request: Scope,
        Result: Schema.Array(Schema.Struct({ revision: Schema.Int })),
        execute: (r) => sql`SELECT revision FROM importDraft
          WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open'`
      })

      const decide = Effect.fn("Imports.decide")(function* (actor: Member, draft: Draft, delta: DecisionDelta) {
        const at = yield* now
        const org = actor.organizationId
        const sets = Arr.chunksOf(
          Arr.map(Rec.toEntries(delta.set), ([rowId, json]) => ({ rowId, json })),
          2000
        )
        const cleared = Arr.chunksOf(delta.clear, 5000)
        if (sets.length + cleared.length === 0) {
          const open = yield* run(openRevision({ org, id: draft.id }))
          return Option.map(Arr.head(open), (row) => row.revision)
        }
        // The revision moves first, and only for a delta that changes something; read right after it, it is the
        // revision these decisions are saved under. The writes after it change no revision.
        const [, revision] = yield* batch([
          bumpRevision({ org, id: draft.id, sets, clears: cleared }),
          openRevision({ org, id: draft.id }),
          ...Arr.map(sets, (entries) => upsertDecisions({ ...acting(actor), id: draft.id, entries, at })),
          ...Arr.map(cleared, (rowIds) => clearDecisions({ org, id: draft.id, rowIds }))
        ])
        return Option.map(Arr.head(revision), (row) => row.revision)
      }, Effect.orDie)

      const ReopenRequest = Schema.Struct({
        ...Acting,
        id: Schema.String,
        activity: Schema.String,
        detail: Schema.String,
        at: Schema.String
      })
      const reopenedLine = statement({
        Request: ReopenRequest,
        Result: NoRows,
        execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
          SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Reopened an import', ${r.detail}, ${r.at}
          WHERE EXISTS (SELECT 1 FROM importDraft
            WHERE organizationId = ${r.org} AND id = ${r.id} AND status IN ('imported', 'takenBack'))`
      })
      const reopenDraft = statement({
        Request: Scope,
        Result: NoRows,
        execute: (r) => sql`UPDATE importDraft SET status = 'open', revision = revision + 1
          WHERE organizationId = ${r.org} AND id = ${r.id} AND status IN ('imported', 'takenBack')`
      })

      const reopen = Effect.fn("Imports.reopen")(function* (actor: Member, draft: Draft) {
        const at = yield* now
        const activity = yield* random.uuidV4()
        const detail =
          draft.status === "takenBack"
            ? `${draft.fileName}: to review again after it was taken back`
            : `${draft.fileName}: to fix the rows that were not imported`
        yield* batch([
          reopenedLine({ ...acting(actor), id: draft.id, activity, detail, at }),
          reopenDraft({ org: actor.organizationId, id: draft.id })
        ])
      }, Effect.orDie)

      const listOpen = Effect.fn("Imports.listOpen")(function* (organizationId: OrganizationId, limit: number) {
        const drafts = yield* findOpen({ org: organizationId, limit })
        const total = yield* countOpen(organizationId)
        return { drafts, total: total.n }
      }, Effect.orDie)

      // -- Removing an import nobody needs --------------------------------------------------------------------

      // An import may be removed while it is open and has no record in force: never confirmed, or every confirm taken
      // back with nothing kept. Its records, if any, would point at it (and the foreign key would refuse anyway).
      const removable = (org: string, id: string) => sql`(${stillOpen(org, id)}
        AND NOT EXISTS (SELECT 1 FROM record WHERE organizationId = ${org} AND importId = ${id}))`
      const RemoveRequest = Schema.Struct({
        ...Acting,
        id: Schema.String,
        activity: Schema.String,
        detail: Schema.String,
        at: Schema.String
      })
      const removedLine = statement({
        Request: RemoveRequest,
        Result: NoRows,
        execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
          SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Removed an import', ${r.detail}, ${r.at}
          WHERE ${removable(r.org, r.id)}`
      })
      // The children in the order their foreign keys need, each under the same condition, the import last.
      const removeFrom = (from: Statement.Fragment) =>
        statement({
          Request: Scope,
          Result: NoRows,
          execute: (r) => sql`DELETE FROM ${from} WHERE organizationId = ${r.org} AND importId = ${r.id}
            AND ${removable(r.org, r.id)}`
        })
      const removeDraft = statement({
        Request: Scope,
        Result: Ids,
        execute: (r) => sql`DELETE FROM importDraft WHERE organizationId = ${r.org} AND id = ${r.id}
          AND ${removable(r.org, r.id)} RETURNING id`
      })

      const remove = Effect.fn("Imports.remove")(function* (actor: Member, draft: Draft) {
        const at = yield* now
        const activity = yield* random.uuidV4()
        const scope = { org: actor.organizationId, id: draft.id }
        const rows = `${draft.rowCount} ${draft.rowCount === 1 ? "row" : "rows"}`
        // Every statement checks the same thing, so a retry, a second tab or a confirm landing in between writes
        // nothing twice and never deletes an import whose records are in the system. D1 has no interactive transaction,
        // so the audit line is written first, while the check can still be true, and the import last.
        const answers = yield* batch([
          removedLine({
            ...acting(actor),
            id: draft.id,
            activity,
            detail: `${draft.fileName}: ${rows}, ${draft.importedAt === null ? "nothing had been imported" : "every record it created had been taken back"}`,
            at
          }),
          removeFrom(sql`importDecision`)(scope),
          removeFrom(sql`importChunk`)(scope),
          removeFrom(sql`importChange`)(scope),
          removeFrom(sql`importOutcome`)(scope),
          removeFrom(sql`importBatch`)(scope),
          removeDraft(scope)
        ])
        // The last statement returns the import's id only when this batch was the one that removed it.
        return Option.isSome(Arr.last(answers[6]))
      }, Effect.orDie)

      // -- Columns ---------------------------------------------------------------------------------------------------

      const choices = Effect.fn("Imports.choices")(function* (draft: Draft) {
        return yield* Schema.decodeEffect(ChoicesJson)(draft.choicesJson)
      }, Effect.orDie)

      const ChoicesRequest = Schema.Struct({
        ...Acting,
        id: Schema.String,
        choices: ChoicesJson,
        activity: Schema.String,
        detail: Schema.String,
        at: Schema.String
      })
      // Choices that are already so are not a change: no audit line and no new revision.
      const choicesDiffer = (r: { readonly org: string; readonly id: string; readonly choices: string }) =>
        sql`EXISTS (SELECT 1 FROM importDraft WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open'
          AND choicesJson IS NOT ${r.choices})`
      const matchedLine = statement({
        Request: ChoicesRequest,
        Result: NoRows,
        execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
          SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Matched a column', ${r.detail}, ${r.at}
          WHERE ${choicesDiffer(r)}`
      })
      const saveChoices = statement({
        Request: ChoicesRequest,
        Result: Ids,
        execute: (r) => sql`UPDATE importDraft SET choicesJson = ${r.choices}, revision = revision + 1
          WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open' AND choicesJson IS NOT ${r.choices}
          RETURNING id`
      })

      const setChoices = Effect.fn("Imports.setChoices")(function* (
        actor: Member,
        draft: Draft,
        list: ReadonlyArray<MappingChoice>,
        detail: string
      ) {
        const at = yield* now
        const activity = yield* random.uuidV4()
        const request = { ...acting(actor), id: draft.id, choices: list, activity, detail, at }
        const [, saved, open] = yield* batch([
          matchedLine(request),
          saveChoices(request),
          openRevision({ org: actor.organizationId, id: draft.id })
        ])
        return saved.length > 0 ? ("saved" as const) : open.length > 0 ? ("same" as const) : ("closed" as const)
      }, Effect.orDie)

      const createdRows = Effect.fn("Imports.createdRows")(function* (
        organizationId: OrganizationId,
        importId: string
      ) {
        return yield* findCreatedRows({ org: organizationId, id: importId })
      }, Effect.orDie)

      // One pass over the list, each entry finding its stored row by the primary key: an upsert that only ever
      // updates, since it reads only rows that exist, and keeps who decided each. `CROSS JOIN` keeps the list on the
      // outside; an UPDATE that looks each row up in the list reads the whole list once per row.
      const rewriteRows = statement({
        Request: Schema.Struct({ org: OrganizationId, id: Schema.String, entries: DecisionEntries }),
        Result: NoRows,
        execute: (r) => sql`INSERT INTO importDecision
            (organizationId, importId, rowId, decisionJson, decidedById, decidedByName, updatedAt)
          SELECT d.organizationId, d.importId, d.rowId, json_extract(j.value, '$.json'),
            d.decidedById, d.decidedByName, d.updatedAt
          FROM json_each(${r.entries}) AS j
          CROSS JOIN importDecision d
            ON d.organizationId = ${r.org} AND d.importId = ${r.id} AND d.rowId = json_extract(j.value, '$.rowId')
          WHERE true
          ON CONFLICT (organizationId, importId, rowId) DO UPDATE SET decisionJson = excluded.decisionJson`
      })
      const bumpOpen = statement({
        Request: Scope,
        Result: NoRows,
        execute: (r) => sql`UPDATE importDraft SET revision = revision + 1
          WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open'`
      })

      const rewriteDecisions = Effect.fn("Imports.rewriteDecisions")(function* (
        actor: Member,
        draft: Draft,
        set: SavedDecisions
      ) {
        const entries = Arr.map(Rec.toEntries(set), ([rowId, json]) => ({ rowId, json }))
        if (entries.length === 0) return
        const org = actor.organizationId
        const chunks = Arr.chunksOf(entries, 2000)
        // One atomic batch: every chunk and the new revision land together, or none of them does.
        yield* batch([
          ...Arr.map(chunks, (chunk) => rewriteRows({ org, id: draft.id, entries: chunk })),
          bumpOpen({ org, id: draft.id })
        ])
      }, Effect.orDie)

      const storedAmong = Effect.fn("Imports.storedAmong")(function* (
        organizationId: OrganizationId,
        keys: ReadonlyArray<string>
      ) {
        // The keys travel as one JSON value per 5,000, so the statement never nears D1's 100 bound parameters.
        const found = yield* Effect.forEach(Arr.chunksOf(keys, 5000), (some) =>
          findStored({ org: organizationId, keys: some })
        )
        return Arr.map(Arr.flatten(found), (row) => row.codeKey)
      }, Effect.orDie)

      // -- The confirm ---------------------------------------------------------------------------------------

      const CommitScope = Schema.Struct({ ...Acting, id: Schema.String, batch: Schema.String, at: Schema.String })
      // The confirm's own row is written first and only while the import is open; the import is closed next. Every
      // statement after them checks that this confirm's row exists, so a second confirm (a double click, a retry,
      // another tab) finds the import closed, writes no row of its own, and so writes nothing at all.
      const insertBatch = statement({
        Request: CommitScope,
        Result: Ids,
        execute: (r) => sql`INSERT INTO importBatch (id, organizationId, importId, confirmedById, confirmedByName,
            confirmedAt)
          SELECT ${r.batch}, ${r.org}, ${r.id}, ${r.actor}, ${r.name}, ${r.at} WHERE ${stillOpen(r.org, r.id)}
          RETURNING id`
      })
      const thisConfirm = (org: string, batchId: string) =>
        sql`EXISTS (SELECT 1 FROM importBatch WHERE organizationId = ${org} AND id = ${batchId})`
      const closeDraft = statement({
        Request: CommitScope,
        Result: Ids,
        execute: (r) => sql`UPDATE importDraft SET status = 'imported', importedBy = ${r.name}, importedAt = ${r.at}
          WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open' AND ${thisConfirm(r.org, r.batch)}
          RETURNING id`
      })
      // One statement per 500 rows, the rows as one JSON value read with json_each: a handful of bound values a
      // statement however many rows it writes. A stored code is left as it is (ON CONFLICT DO NOTHING).
      const insertRecords = statement({
        Request: Schema.Struct({ ...CommitScope.fields, records: RecordInserts }),
        Result: NoRows,
        execute: (r) => sql`INSERT INTO record (id, organizationId, code, codeKey, name, quantity, unit, priceCents,
            date, note, importId, batchId, sourceRow, sourcePart, createdById, createdBy, createdAt)
          SELECT json_extract(value, '$.id'), ${r.org}, json_extract(value, '$.code'), json_extract(value, '$.codeKey'),
            json_extract(value, '$.name'), json_extract(value, '$.quantity'), json_extract(value, '$.unit'),
            json_extract(value, '$.priceCents'), json_extract(value, '$.date'), json_extract(value, '$.note'), ${r.id},
            ${r.batch}, json_extract(value, '$.rowNumber'), json_extract(value, '$.part'), ${r.actor}, ${r.name}, ${r.at}
          FROM json_each(${r.records}) WHERE ${thisConfirm(r.org, r.batch)}
          ON CONFLICT (organizationId, codeKey) DO NOTHING`
      })
      // A row counts as created only if its record is really there: a ready row whose code someone else stored in the
      // meantime is reported as already there, never as created. A row an earlier confirm created is created still.
      const landed = (org: string, id: string) => sql`EXISTS (SELECT 1 FROM record r WHERE r.organizationId = ${org}
        AND r.importId = ${id} AND r.sourceRow = json_extract(value, '$.rowNumber')
        AND r.sourcePart = json_extract(value, '$.part'))`
      const insertOutcomes = statement({
        Request: Schema.Struct({ ...CommitScope.fields, outcomes: OutcomeInserts }),
        Result: NoRows,
        execute: (r) => sql`INSERT INTO importOutcome (importId, organizationId, rowNumber, part, code, name, outcome,
            reason, decidedBy, decidedByName)
          SELECT ${r.id}, ${r.org}, json_extract(value, '$.rowNumber'), json_extract(value, '$.part'),
            json_extract(value, '$.code'),
            json_extract(value, '$.name'),
            CASE WHEN ${landed(r.org, r.id)} THEN 'created'
              WHEN json_extract(value, '$.status') = 'ready' THEN 'already'
              ELSE json_extract(value, '$.status') END,
            CASE WHEN ${landed(r.org, r.id)} THEN ''
              WHEN json_extract(value, '$.status') = 'ready'
                THEN 'This code is already there. It is skipped, not updated.'
              ELSE json_extract(value, '$.reason') END,
            CASE WHEN ${landed(r.org, r.id)} THEN NULL ELSE json_extract(value, '$.decidedBy') END,
            CASE WHEN ${landed(r.org, r.id)} THEN NULL ELSE json_extract(value, '$.decidedByName') END
          FROM json_each(${r.outcomes}) WHERE ${thisConfirm(r.org, r.batch)}
          ON CONFLICT (organizationId, importId, rowNumber, part) DO UPDATE SET code = excluded.code, name = excluded.name,
            outcome = excluded.outcome, reason = excluded.reason, decidedBy = excluded.decidedBy,
            decidedByName = excluded.decidedByName`
      })
      // A changed value is recorded only for a row this confirm really created, and only once.
      const insertChanges = statement({
        Request: Schema.Struct({ ...CommitScope.fields, changes: ChangeInserts }),
        Result: NoRows,
        execute: (r) => sql`INSERT INTO importChange (importId, batchId, organizationId, rowNumber, part, code, field,
            fromValue, toValue, source, decidedBy, decidedByName, how, basis, confidence, createdAt)
          SELECT ${r.id}, ${r.batch}, ${r.org}, json_extract(value, '$.rowNumber'), json_extract(value, '$.part'),
            json_extract(value, '$.code'),
            json_extract(value, '$.field'), json_extract(value, '$.from'), json_extract(value, '$.to'),
            json_extract(value, '$.source'), json_extract(value, '$.decidedBy'),
            json_extract(value, '$.decidedByName'), json_extract(value, '$.how'), json_extract(value, '$.basis'),
            json_extract(value, '$.confidence'), ${r.at}
          FROM json_each(${r.changes})
          WHERE EXISTS (SELECT 1 FROM record WHERE record.organizationId = ${r.org}
            AND record.batchId = ${r.batch} AND record.sourceRow = json_extract(value, '$.rowNumber')
            AND record.sourcePart = json_extract(value, '$.part'))
          ON CONFLICT (organizationId, batchId, rowNumber, part, field) DO NOTHING`
      })
      // What the confirm did, counted from the rows it stored above, in the same batch.
      const countBatch = statement({
        Request: CommitScope,
        Result: NoRows,
        execute: (r) => sql`UPDATE importBatch SET
            created = (SELECT COUNT(*) FROM record WHERE organizationId = ${r.org} AND batchId = ${r.batch}),
            already = (SELECT COUNT(*) FROM importOutcome
              WHERE organizationId = ${r.org} AND importId = ${r.id} AND outcome = 'already'),
            notImported = (SELECT COUNT(*) FROM importOutcome
              WHERE organizationId = ${r.org} AND importId = ${r.id} AND outcome = 'notImported')
          WHERE organizationId = ${r.org} AND id = ${r.batch}`
      })
      const importedLine = statement({
        Request: Schema.Struct({ ...CommitScope.fields, activity: Schema.String, fileName: Schema.String }),
        Result: NoRows,
        execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
          SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Imported records',
            'Created ' || (SELECT created FROM importBatch WHERE organizationId = ${r.org} AND id = ${r.batch})
              || ' records from ' || ${r.fileName}, ${r.at}
          WHERE ${thisConfirm(r.org, r.batch)}`
      })

      const commit = Effect.fn("Imports.commit")(function* (
        actor: Member,
        draft: Draft,
        rows: ReadonlyArray<CommitRow>
      ) {
        const at = yield* now
        const activity = yield* random.uuidV4()
        const batchId = yield* random.uuidV4()
        const scope = { ...acting(actor), id: draft.id, batch: batchId, at }
        const ready = Arr.filter(rows, (row) => row.record !== null)
        const ids = yield* Effect.forEach(ready, () => random.uuidV4())
        const records = Arr.map(
          bySize(Arr.zip(ready, ids), ([row]) => textOf(row.record)),
          (chunk) =>
            Arr.flatMap(chunk, ([row, id]) =>
              row.record === null
                ? []
                : [
                    {
                      ...row.record,
                      id,
                      rowNumber: row.rowNumber,
                      part: row.part,
                      codeKey: codeKey({ code: row.record.code })
                    }
                  ]
            )
        )
        const outcomes = Arr.map(
          bySize(rows, (row) => row.code.length + row.name.length + row.reason.length),
          (chunk) =>
            Arr.map(chunk, (row) => ({
              rowNumber: row.rowNumber,
              part: row.part,
              code: row.code,
              name: row.name,
              status: row.status,
              reason: row.reason,
              decidedBy: row.decidedBy,
              decidedByName: row.decidedByName
            }))
        )
        const changes = bySize(
          Arr.flatMap(rows, (row) =>
            Arr.map(row.changes, (change) => ({ ...change, rowNumber: row.rowNumber, part: row.part, code: row.code }))
          ),
          (change) => change.from.length + change.to.length + (change.basis ?? "").length + change.code.length
        )
        const [confirmed] = yield* batch([
          insertBatch(scope),
          closeDraft(scope),
          ...Arr.map(records, (chunk) => insertRecords({ ...scope, records: chunk })),
          ...Arr.map(outcomes, (chunk) => insertOutcomes({ ...scope, outcomes: chunk })),
          ...Arr.map(changes, (chunk) => insertChanges({ ...scope, changes: chunk })),
          countBatch(scope),
          importedLine({ ...scope, activity, fileName: draft.fileName })
        ])
        // The first statement returns the confirm's id only when this batch was the one that confirmed the import.
        return confirmed.length > 0
      }, Effect.orDie)

      // -- Taking a confirm back -----------------------------------------------------------------------------

      const TakeBackScope = Schema.Struct({
        ...Acting,
        id: Schema.String,
        takeBack: Schema.String,
        confirms: IdList,
        at: Schema.String
      })
      const ofTakeBack = (org: string, takeBack: string) =>
        sql`(SELECT id FROM importBatch WHERE organizationId = ${org} AND takeBackId = ${takeBack})`
      // First, while the records are all still there: mark the confirms in force that were asked for, counting what
      // this take-back removes (records still at revision 1) and keeps (records someone changed since).
      const markConfirms = statement({
        Request: TakeBackScope,
        Result: Ids,
        execute: (r) => sql`UPDATE importBatch SET takeBackId = ${r.takeBack}, takenBackById = ${r.actor},
            takenBackByName = ${r.name}, takenBackAt = ${r.at},
            removed = (SELECT COUNT(*) FROM record
              WHERE organizationId = ${r.org} AND batchId = importBatch.id AND revision = 1),
            kept = (SELECT COUNT(*) FROM record
              WHERE organizationId = ${r.org} AND batchId = importBatch.id AND revision > 1)
          WHERE organizationId = ${r.org} AND importId = ${r.id} AND takeBackId IS NULL
            AND id IN (SELECT value FROM json_each(${r.confirms}))
          RETURNING id`
      })
      const takenBackLine = statement({
        Request: Schema.Struct({ ...TakeBackScope.fields, activity: Schema.String, fileName: Schema.String }),
        Result: NoRows,
        execute: (r) => {
          const removed = sql`(SELECT COALESCE(SUM(removed), 0) FROM importBatch
            WHERE organizationId = ${r.org} AND takeBackId = ${r.takeBack})`
          const kept = sql`(SELECT COALESCE(SUM(kept), 0) FROM importBatch
            WHERE organizationId = ${r.org} AND takeBackId = ${r.takeBack})`
          return sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
            SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Took back an import',
              ${r.fileName} || ': removed ' || ${removed} || CASE WHEN ${removed} = 1 THEN ' record' ELSE ' records' END
                || CASE WHEN ${kept} = 0 THEN ''
                  WHEN ${kept} = 1 THEN ', kept 1 that had changed since'
                  ELSE ', kept ' || ${kept} || ' that had changed since' END,
              ${r.at}
            WHERE EXISTS ${ofTakeBack(r.org, r.takeBack)}`
        }
      })
      // The rows whose records go, while the records are still there to say which rows they are.
      const markOutcomes = statement({
        Request: TakeBackScope,
        Result: NoRows,
        execute: (r) => sql`UPDATE importOutcome SET outcome = 'takenBack', reason = '', decidedBy = NULL,
            decidedByName = NULL
          WHERE organizationId = ${r.org} AND importId = ${r.id} AND outcome = 'created'
            AND EXISTS (SELECT 1 FROM record WHERE record.organizationId = ${r.org} AND record.importId = ${r.id}
              AND record.sourceRow = importOutcome.rowNumber AND record.sourcePart = importOutcome.part
              AND record.revision = 1 AND record.batchId IN ${ofTakeBack(r.org, r.takeBack)})`
      })
      const removeRecords = statement({
        Request: TakeBackScope,
        Result: NoRows,
        execute: (r) => sql`DELETE FROM record WHERE organizationId = ${r.org} AND revision = 1
          AND batchId IN ${ofTakeBack(r.org, r.takeBack)}`
      })
      // Taken back once nothing of it is in force; a confirm made in between (another tab) keeps it imported.
      const settleDraft = statement({
        Request: TakeBackScope,
        Result: NoRows,
        execute: (r) => sql`UPDATE importDraft SET revision = revision + 1,
            status = CASE WHEN status = 'imported' AND NOT EXISTS (SELECT 1 FROM importBatch
              WHERE organizationId = ${r.org} AND importId = ${r.id} AND takeBackId IS NULL) THEN 'takenBack'
              ELSE status END
          WHERE organizationId = ${r.org} AND id = ${r.id} AND EXISTS ${ofTakeBack(r.org, r.takeBack)}`
      })

      const takeBack = Effect.fn("Imports.takeBack")(function* (
        actor: Member,
        draft: Draft,
        confirms: ReadonlyArray<string>
      ) {
        const at = yield* now
        const activity = yield* random.uuidV4()
        const takeBackId = yield* random.uuidV4()
        const scope = { ...acting(actor), id: draft.id, takeBack: takeBackId, confirms, at }
        const [marked] = yield* batch([
          markConfirms(scope),
          takenBackLine({ ...scope, activity, fileName: draft.fileName }),
          markOutcomes(scope),
          removeRecords(scope),
          settleDraft(scope)
        ])
        return marked.length > 0
      }, Effect.orDie)

      const history = Effect.fn("Imports.history")(function* (organizationId: OrganizationId, importId: string) {
        const confirms = yield* findBatches({ org: organizationId, id: importId })
        const events = Arr.flatMap(confirms, (row): ReadonlyArray<ImportEvent> => [
          ImportEvent.cases.Confirmed.make({
            batchId: row.id,
            by: row.confirmedByName,
            at: row.confirmedAt,
            created: row.created,
            already: row.already,
            notImported: row.notImported
          }),
          ...(row.takenBackAt === null
            ? []
            : [
                ImportEvent.cases.TakenBack.make({
                  batchId: row.id,
                  by: row.takenBackByName ?? "",
                  at: row.takenBackAt,
                  removed: row.removed,
                  kept: row.kept
                })
              ])
        ])
        return Arr.sort(
          events,
          Order.mapInput(Order.String, (event: ImportEvent) => event.at)
        )
      }, Effect.orDie)

      // What a take-back would do now: four reads in one batch, so they describe the same moment.
      const inForce = (org: string, id: string) => sql`(SELECT id FROM importBatch
        WHERE organizationId = ${org} AND importId = ${id} AND takeBackId IS NULL)`
      const confirmsInForce = statement({
        Request: Scope,
        Result: Ids,
        execute: (r) => sql`SELECT id FROM importBatch WHERE organizationId = ${r.org} AND importId = ${r.id}
          AND takeBackId IS NULL ORDER BY confirmedAt, rowid`
      })
      const removableCount = statement({
        Request: Scope,
        Result: Count,
        execute: (r) => sql`SELECT COUNT(*) AS n FROM record WHERE organizationId = ${r.org} AND importId = ${r.id}
          AND revision = 1 AND batchId IN ${inForce(r.org, r.id)}`
      })
      const changedRecords = (kept: boolean) =>
        statement({
          Request: Scope,
          Result: Schema.Array(ChangedRecordRow),
          execute: (r) => sql`SELECT code, name, updatedBy AS changedBy, updatedAt AS changedAt FROM record
            WHERE organizationId = ${r.org} AND importId = ${r.id} AND revision > 1
              AND ${kept ? sql`batchId NOT IN ${inForce(r.org, r.id)}` : sql`batchId IN ${inForce(r.org, r.id)}`}
            ORDER BY updatedAt DESC, code`
        })

      const takeBackState = Effect.fn("Imports.takeBackState")(function* (
        organizationId: OrganizationId,
        importId: string
      ) {
        const scope = { org: organizationId, id: importId }
        const [confirms, removable, changed, kept] = yield* batch([
          confirmsInForce(scope),
          removableCount(scope),
          changedRecords(false)(scope),
          changedRecords(true)(scope)
        ])
        const named = (rows: typeof changed) =>
          Arr.map(Arr.take(rows, changedRecordsShown), (row) =>
            ChangedRecord.make({
              code: row.code,
              name: row.name,
              changedBy: row.changedBy ?? "",
              changedAt: row.changedAt ?? ""
            })
          )
        return {
          confirms: Arr.map(confirms, (row) => row.id),
          removable: Option.match(Arr.head(removable), { onNone: () => 0, onSome: (row) => row.n }),
          changed: named(changed),
          changedCount: changed.length,
          kept: named(kept),
          keptCount: kept.length
        }
      }, Effect.orDie)

      return Imports.of({
        beginUpload,
        findUpload: Effect.fn("Imports.findUpload")(function* (actor: Member, id: string) {
          return yield* findUploadRow({ org: actor.organizationId, actor: actor.id, id }).pipe(Effect.orDie)
        }),
        putChunk,
        uploadChunks,
        finishUpload,
        discardUpload,
        table,
        storedAmong,
        commit,
        takeBack,
        history,
        takeBackState,
        decisions,
        decide,
        reopen,
        listOpen,
        remove,
        choices,
        setChoices,
        createdRows,
        rewriteDecisions,
        changes: Effect.fn("Imports.changes")(function* (organizationId: OrganizationId) {
          const rows = yield* findChanges(organizationId).pipe(Effect.orDie)
          return Arr.map(rows, ({ part, ...row }) => ({ ...row, ...partOf(part) }))
        }),
        find: Effect.fn("Imports.find")(function* (organizationId: OrganizationId, id: string) {
          return yield* findDraft({ org: organizationId, id }).pipe(Effect.orDie)
        }),
        outcomes: Effect.fn("Imports.outcomes")(function* (organizationId: OrganizationId, importId: string) {
          const rows = yield* findOutcomes({ org: organizationId, id: importId }).pipe(Effect.orDie)
          return Arr.map(rows, ({ part, ...row }) => ({ ...row, ...partOf(part) }))
        }),
        records: Effect.fn("Imports.records")(function* (organizationId: OrganizationId) {
          return yield* findRecords(organizationId).pipe(Effect.orDie)
        })
      })
    })
  ).pipe(Layer.provide(SecureRandom.layerWebCrypto))
}
