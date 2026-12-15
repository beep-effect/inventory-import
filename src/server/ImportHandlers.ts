// The import and record endpoints. The one thing a reader must not break: the browser never sends a row to write. `commit`
// reads the staged file back from storage and runs the same pure `review` the screen ran, so a row the screen
// refused cannot be written by a crafted request.
import { Array as Arr, Effect, Option, Record as Rec, Result, Schema } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import {
  AlreadyImported,
  Api,
  ColumnNotFound,
  ImportKept,
  ImportNotFound,
  ImportView,
  openImportsShown,
  RecordChanged,
  RecordNotFound,
  UploadNotFound
} from "../api/v1/Api.ts"
import { CurrentActor } from "../api/v1/Identity.ts"
import { fileProblem } from "../domain/FileProblem.ts"
import type { Member } from "../domain/Identity.ts"
import { codeKey } from "../domain/Record.ts"
import {
  carryDecisions,
  dropAccepted,
  fieldLabels,
  firstDecisions,
  type MappingChoice,
  type Proposal,
  review,
  ruleFixes,
  rowId,
  type SavedDecisions,
  StagedHead,
  type StagedTable,
  stagingProblem
} from "../domain/RecordImport.ts"
import { chunkProblem, fitsChunks } from "../domain/Upload.ts"
import { requireRole } from "./Identity.ts"
import { RecordsOfRow } from "./ImportShape.ts"
import { type CommitRow, type Draft, Imports } from "./Imports.ts"
import { Records } from "./Records.ts"

/** Handlers for staging, reading and confirming an import. */
export const ImportHandlers = HttpApiBuilder.group(
  Api,
  "imports",
  Effect.fn(function* (handlers) {
    const imports = yield* Imports
    // How a row becomes records: the screen's own `recordsOfRow`, so both review the same records.
    const recordsOf = yield* RecordsOfRow

    // Which codes of this import the organization already has: the file's own, and any the person typed. Asked
    // with the keys, never by listing every record.
    const storedFor = Effect.fn("imports.storedFor")(function* (
      actor: Member,
      table: StagedTable,
      choices: ReadonlyArray<MappingChoice>,
      decisions: SavedDecisions
    ) {
      const blank = review({ table, choices, decisions: {}, storedCodeKeys: [], recordsOf })
      const typed = Arr.getSomes(
        Arr.map(Rec.values(decisions), (decision) =>
          decision.edits === undefined ? Option.none() : Rec.get(decision.edits, "code")
        )
      )
      const keys = Arr.dedupe(
        Arr.filter(
          [
            ...Arr.map(blank.rows, (row) => codeKey({ code: row.file.code })),
            ...Arr.map(typed, (code) => codeKey({ code }))
          ],
          (key) => key !== ""
        )
      )
      return yield* imports.storedAmong(actor.organizationId, keys)
    })

    // The one place a review is worked out on the server, so the commit applies decisions exactly as the screen did.
    // The stored draft is normalised first: a lossless fix the person did not take is held back, whatever was saved.
    // `known` is the staged table when the caller already holds it (an upload that just finished), saving a read.
    const reviewOf = Effect.fn("imports.reviewOf")(function* (actor: Member, draft: Draft, known?: StagedTable) {
      const table = known ?? (yield* imports.table(actor.organizationId, draft))
      const choices = yield* imports.choices(draft)
      const stored = yield* imports.decisions(actor.organizationId, draft.id)
      const storedCodeKeys = yield* storedFor(actor, table, choices, stored.decisions)
      const created = yield* imports.createdRows(actor.organizationId, draft.id)
      const createdIds = Arr.map(created, rowId)
      // The rows behind them, as the view has always said them: one number per row, however many records it holds.
      const createdRows = Arr.dedupe(Arr.map(created, (record) => record.rowNumber))
      const decisions = carryDecisions({ table, choices, decisions: stored.decisions, mode: ruleFixes, recordsOf })
      return {
        table,
        choices,
        storedCodeKeys,
        createdRows,
        createdIds,
        decisions,
        // What is stored, before the rules' own fixes are held back: the rows that have a decision of their own.
        saved: stored.decisions,
        authors: stored.authors,
        current: review({ table, choices, decisions, storedCodeKeys, createdIds, recordsOf })
      }
    })

    const viewOf = Effect.fn("imports.viewOf")(function* (actor: Member, draft: Draft, known?: StagedTable) {
      const { storedCodeKeys, decisions, current, choices, createdRows, createdIds } = yield* reviewOf(
        actor,
        draft,
        known
      )
      const confirmed = draft.status !== "open"
      const outcomes = confirmed ? yield* imports.outcomes(actor.organizationId, draft.id) : []
      const tally = (outcome: string): number => Arr.filter(outcomes, (row) => row.outcome === outcome).length
      const history = yield* imports.history(actor.organizationId, draft.id)
      const takeBack = yield* imports.takeBackState(actor.organizationId, draft.id)
      return ImportView.make({
        id: draft.id,
        fileName: draft.fileName,
        status: draft.status,
        startedBy: draft.actorName,
        createdAt: draft.createdAt,
        rowCount: draft.rowCount,
        storedCodeKeys,
        mapping: current.mapping,
        choices,
        unusedColumns: current.unusedColumns,
        createdRows,
        createdIds,
        decisions,
        revision: draft.revision,
        progress: { needsAtStart: draft.needsAtStart, needs: current.counts.needs, rows: current.counts.rows },
        result: confirmed
          ? {
              importedBy: draft.importedBy ?? "",
              importedAt: draft.importedAt ?? "",
              created: tally("created"),
              already: tally("already"),
              notImported: tally("notImported"),
              takenBack: tally("takenBack"),
              rows: outcomes
            }
          : null,
        history,
        takeBack
      })
    })

    const find = Effect.fn("imports.find")(function* (actor: Member, id: string) {
      const draft = yield* imports.find(actor.organizationId, id)
      if (Option.isNone(draft)) {
        return yield* ImportNotFound.make({ reason: "No import with that id in your organization." })
      }
      return draft.value
    })

    // An accept is stored by field. When the proposal behind a field can change, the accept is taken back, so a
    // different value never arrives as something the person agreed to.
    const dropAccepts = Effect.fn("imports.dropAccepts")(function* (
      actor: Member,
      draft: Draft,
      drop: (proposal: Proposal) => boolean
    ) {
      const { current, saved } = yield* reviewOf(actor, draft)
      yield* imports.rewriteDecisions(actor, draft, dropAccepted({ decisions: saved, rows: current.rows, drop }))
    })

    const gone = () =>
      UploadNotFound.make({
        reason: "This upload is no longer on the server: it was cancelled or left unfinished. Choose the file again."
      })

    // The caller's own unfinished upload, or the error that says it is gone.
    const findUpload = Effect.fn("imports.findUpload")(function* (actor: Member, id: string) {
      const upload = yield* imports.findUpload(actor, id)
      if (Option.isNone(upload)) return yield* gone()
      return upload.value
    })

    const closed = (draft: Draft) =>
      AlreadyImported.make({ reason: `${draft.fileName} was already imported. Nothing was written a second time.` })

    const kept = (draft: Draft) =>
      ImportKept.make({
        reason:
          draft.status === "open"
            ? `${draft.fileName} has records in the system, so it stays with them. Nothing was removed.`
            : `${draft.fileName} was confirmed, so it stays with the records and results it wrote. Nothing was removed.`
      })

    return handlers.handleAll({
      beginUpload: Effect.fn("imports.beginUpload")(function* ({ payload }) {
        const actor = yield* requireRole("editor")
        const { key, head, rowCount, chunkCount } = payload
        // A problem with the file is the answer, as data (200): the screen says what is wrong and what to do.
        const problem = stagingProblem({ fileName: head.fileName, rowCount, columnCount: head.columns.length })
        if (problem !== null) return Result.fail(problem)
        if (!fitsChunks({ rowCount, chunkCount })) {
          return Result.fail(fileProblem.incomplete({ fileName: head.fileName, how: "unsent" }))
        }
        const begun = yield* imports.beginUpload(actor, key, head, { rowCount, chunkCount })
        return Result.map(begun, (id) => ({ id }))
      }),
      putChunk: Effect.fn("imports.putChunk")(function* ({ params, payload }) {
        const actor = yield* requireRole("editor")
        const upload = yield* findUpload(actor, params.id)
        if (payload.seq >= upload.chunkCount) {
          return Result.fail(fileProblem.incomplete({ fileName: upload.fileName, how: "unsent" }))
        }
        const stored = yield* imports.putChunk(actor, upload, payload.seq, payload.rows)
        return Result.map(stored, () => ({ seq: payload.seq, rows: payload.rows.length }))
      }),
      finishUpload: Effect.fn("imports.finishUpload")(function* ({ params }) {
        const actor = yield* requireRole("editor")
        // Finished already (a retry whose first answer was lost): the import has the upload's id.
        const finished = yield* imports.find(actor.organizationId, params.id)
        if (Option.isSome(finished)) return yield* Effect.map(viewOf(actor, finished.value), Result.succeed)
        const upload = yield* findUpload(actor, params.id)
        const head = yield* Schema.decodeEffect(Schema.fromJsonString(StagedHead))(upload.headJson).pipe(Effect.orDie)
        const chunks = yield* imports.uploadChunks(actor, upload)
        const table: StagedTable = { ...head, rows: Arr.flatMap(chunks, (chunk) => chunk.rows) }
        const problem =
          chunkProblem({
            fileName: upload.fileName,
            rowCount: upload.rowCount,
            chunkCount: upload.chunkCount,
            chunks
          }) ??
          stagingProblem({ fileName: head.fileName, rowCount: table.rows.length, columnCount: head.columns.length })
        if (problem !== null) return Result.fail(problem)
        const start = review({
          table,
          choices: [],
          decisions: firstDecisions({ table, choices: [], mode: ruleFixes, recordsOf }),
          storedCodeKeys: [],
          recordsOf
        })
        yield* imports.finishUpload(actor, upload, start.counts.needs)
        // Another request finished it in between (a double send): either way the import now exists, or the upload
        // was cancelled meanwhile and there is nothing.
        const draft = yield* imports.find(actor.organizationId, upload.id)
        if (Option.isNone(draft)) return yield* gone()
        return yield* Effect.map(viewOf(actor, draft.value, table), Result.succeed)
      }),
      discardUpload: Effect.fn("imports.discardUpload")(function* ({ params }) {
        const actor = yield* requireRole("editor")
        return { discarded: yield* imports.discardUpload(actor, params.id) }
      }),
      match: Effect.fn("imports.match")(function* ({ params, payload }) {
        const actor = yield* requireRole("editor")
        const draft = yield* find(actor, params.id)
        if (draft.status !== "open") return yield* closed(draft)
        const table = yield* imports.table(actor.organizationId, draft)
        const column = Arr.findFirst(table.columns, (candidate) => candidate.index === payload.column)
        if (payload.column !== null && Option.isNone(column)) {
          return yield* ColumnNotFound.make({ reason: `${draft.fileName} has no column at that position.` })
        }
        const before = yield* imports.choices(draft)
        // The same match again (a second press, a retry) is the same match: nothing is taken back, dropped or
        // written to the audit trail a second time.
        if (Arr.some(before, (choice) => choice.field === payload.field && choice.column === payload.column)) {
          return yield* viewOf(actor, draft)
        }
        const next: ReadonlyArray<MappingChoice> = [
          ...Arr.filter(before, (choice) => choice.field !== payload.field),
          { field: payload.field, column: payload.column, by: "person" }
        ]
        // This field will read another column: an accept of a proposal about it goes.
        yield* dropAccepts(actor, draft, (proposal) => proposal.field === payload.field)
        const label = fieldLabels[payload.field]
        const saved = yield* imports.setChoices(
          actor,
          draft,
          next,
          Option.match(column, {
            onNone: () => `${label}: no column, in ${draft.fileName}`,
            onSome: (found) => `${label} reads column ${found.letter} "${found.label}" in ${draft.fileName}`
          })
        )
        if (saved === "closed") return yield* closed(draft)
        const after = yield* find(actor, draft.id)
        return yield* viewOf(actor, after)
      }),
      get: Effect.fn("imports.get")(function* ({ params }) {
        const actor = yield* CurrentActor
        const draft = yield* find(actor, params.id)
        return yield* viewOf(actor, draft)
      }),
      table: Effect.fn("imports.table")(function* ({ params }) {
        const actor = yield* CurrentActor
        const draft = yield* find(actor, params.id)
        return yield* imports.table(actor.organizationId, draft)
      }),
      // Any member may read the list. Each view runs the full review of its file, which is why only the newest
      // `openImportsShown` are sent and the rest are counted.
      open: Effect.fn("imports.open")(function* () {
        const actor = yield* CurrentActor
        const { drafts, total } = yield* imports.listOpen(actor.organizationId, openImportsShown)
        const views = yield* Effect.forEach(drafts, (draft) => viewOf(actor, draft))
        return { views, older: Math.max(0, total - views.length) }
      }),
      changes: Effect.fn("imports.changes")(function* () {
        const actor = yield* CurrentActor
        return yield* imports.changes(actor.organizationId)
      }),
      decide: Effect.fn("imports.decide")(function* ({ params, payload }) {
        const actor = yield* requireRole("editor")
        const draft = yield* find(actor, params.id)
        const revision = yield* imports.decide(actor, draft, payload)
        if (Option.isNone(revision)) return yield* closed(draft)
        return { revision: revision.value }
      }),
      commit: Effect.fn("imports.commit")(function* ({ params, payload }) {
        const actor = yield* requireRole("editor")
        const draft = yield* find(actor, params.id)
        if (draft.status !== "open") return yield* closed(draft)
        // Decisions made a moment before the confirm, not saved yet, are saved first.
        if (Rec.keys(payload.set).length > 0 || payload.clear.length > 0) {
          const saved = yield* imports.decide(actor, draft, payload)
          if (Option.isNone(saved)) return yield* closed(draft)
        }
        const { current, authors } = yield* reviewOf(actor, draft)
        const who = (row: { readonly id: string }): string =>
          Option.getOrElse(Rec.get(authors, row.id), () => actor.name)
        const rows = Arr.map(current.rows, (row): CommitRow => ({
          rowNumber: row.rowNumber,
          part: row.part ?? 0,
          code: row.values.code,
          name: row.values.name,
          status: row.status === "ready" ? "ready" : row.status === "already" ? "already" : "notImported",
          reason: row.reason ?? "",
          decidedBy: row.status === "out" ? "person" : row.status === "needs" ? "nobody" : null,
          decidedByName: row.status === "out" ? who(row) : null,
          record: row.record,
          changes:
            row.record === null
              ? []
              : Arr.map(row.changes, (change) => ({
                  ...change,
                  decidedByName: change.decidedBy === "person" ? who(row) : null
                }))
        }))
        const won = yield* imports.commit(actor, draft, rows)
        if (!won) return yield* closed(draft)
        const after = yield* find(actor, draft.id)
        return yield* viewOf(actor, after)
      }),
      // Takes back the confirms the person was shown, if they are still in force. A second press finds them taken back
      // already and writes nothing; either way the answer is the import as it now is, counted from what is stored.
      takeBack: Effect.fn("imports.takeBack")(function* ({ params, payload }) {
        const actor = yield* requireRole("editor")
        const draft = yield* find(actor, params.id)
        yield* imports.takeBack(actor, draft, payload.confirms)
        const after = yield* find(actor, draft.id)
        return yield* viewOf(actor, after)
      }),
      reopen: Effect.fn("imports.reopen")(function* ({ params }) {
        const actor = yield* requireRole("editor")
        const draft = yield* find(actor, params.id)
        if (draft.status !== "open") yield* imports.reopen(actor, draft)
        const after = yield* find(actor, draft.id)
        return yield* viewOf(actor, after)
      }),
      remove: Effect.fn("imports.remove")(function* ({ params }) {
        const actor = yield* requireRole("editor")
        const draft = yield* find(actor, params.id)
        if (draft.status !== "open") return yield* kept(draft)
        // An open import that still has records (reopened, or taken back with one kept) is refused by the batch,
        // as is one a confirm closed after the read above.
        if (yield* imports.remove(actor, draft)) return { removed: true }
        // Nothing was removed. Either another request removed it first (a double click), which answers as a second
        // remove does, or it has created records and stays.
        yield* find(actor, draft.id)
        return yield* kept(draft)
      })
    })
  })
)

/**
 * Handlers for the records an organization has. Any member may read them, and only their own organization's: the
 * organization is always the actor's, never one named in the request.
 */
export const RecordHandlers = HttpApiBuilder.group(
  Api,
  "records",
  Effect.fn(function* (handlers) {
    const imports = yield* Imports
    const records = yield* Records
    return handlers.handleAll({
      list: Effect.fn("records.list")(function* () {
        const actor = yield* CurrentActor
        return yield* imports.records(actor.organizationId)
      }),
      page: Effect.fn("records.page")(function* ({ query }) {
        const actor = yield* CurrentActor
        return yield* records.page(actor.organizationId, {
          page: query.page,
          perPage: query.perPage,
          sorting: query.sort,
          filters: query.filters,
          joinOperator: query.joinOperator,
          search: query.search
        })
      }),
      facets: Effect.fn("records.facets")(function* () {
        const actor = yield* CurrentActor
        return yield* records.facets(actor.organizationId)
      }),
      // A person's change to one record. The same edit sent twice answers the record and writes nothing the second time.
      edit: Effect.fn("records.edit")(function* ({ params, payload }) {
        const actor = yield* requireRole("editor")
        const done = yield* records.edit(actor, params.id, payload)
        switch (done._tag) {
          case "Edited":
          case "Same":
            return done.record
          case "Changed":
            return yield* RecordChanged.make({
              reason: `Someone changed ${done.record.code} while you were editing it. Here is the record as it is now: make your change again.`,
              record: done.record
            })
          case "Missing":
            return yield* RecordNotFound.make({
              reason: "This record is not in your organization any more: the import that created it was taken back."
            })
        }
      })
    })
  })
)
