/**
 * The catalog's HTTP contract: imports, items and the table assistant. The app adds these groups to its `Api`,
 * which gives them the `/api/v1` prefix, the same-origin rule and the problem documents.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as OpenApi from "effect/http-api/OpenApi"

import { RequestValidation } from "@beep/locale/RequestValidation"
import { emptyWhenLeftOut, nullAsNone } from "@beep/schema/Wire"

import { Forbidden } from "@inventory/kernel/AccessError"
import { Identity } from "@inventory/kernel/Identity"

import { ViewRequest } from "./Assistant/View.payload.ts"
import { ViewOutcome } from "./Assistant/View.read.ts"
import { ConfirmRequest, SaveRequest } from "./Import/Decision.payload.ts"
import { ImportView, OpenImports, PastImports, SuggestOutcome } from "./Import/Import.read.ts"
import {
  CommitRejection,
  DecideRejection,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  MatchRejection,
  RemoveRejection,
  ReopenRejection,
  SuggestRejection,
  TakeBackRejection,
  UploadRejection
} from "./Import/Import.rejection.ts"
import { DownloadRequest, RemoveRequest, ReviewDownloadRequest, TakeBackRequest } from "./Import/Press.payload.ts"
import { ChangeRecord } from "./Import/values/ChangeRecord.value.ts"
import { DecidedSince } from "./Import/values/DecidedSince.value.ts"
import { PastImport } from "./Import/values/PastImport.value.ts"
import { StaleAccept } from "./Import/values/StaleAccept.value.ts"
import { ItemEdit } from "./Item/Item.read.ts"
import { ItemFacets, ItemPage } from "./Item/ItemQuery.payload.ts"
import { ItemQuery } from "./Item/values/ItemQuery.value.ts"
import { StoredItem } from "./Item/values/StoredItem.value.ts"
import { StagingOutcome } from "./Staging/FileProblem.read.ts"
import { StagedTable } from "./Staging/Staged.read.ts"
import { UploadChunk, UploadDiscard, UploadStart } from "./Staging/Upload.payload.ts"
import { $I } from "./internal/identity.ts"
import { Field } from "./values/Field.value.ts"
import { ImportId } from "./values/ImportId.id.ts"
import { ItemId } from "./values/ItemId.id.ts"
import { ReasonForPerson } from "./values/ReasonForPerson.value.ts"
import { RowId } from "./values/RowId.id.ts"

const importId = {
  id: ImportId.annotateKey({
    description: "The id `beginUpload` answered: the upload's, and the import's once the upload has finished"
  })
}

/**
 * Bringing a file in: stage it, read it back, confirm it, and take it back. Reading needs membership of the organization.
 * Every write needs the editor role. The browser never sends an item: it sends the file's rows once, and the
 * server works out what to write from them.
 */
// literal-case: HttpApi accessor name
export class ImportsApi extends HttpApiGroup.make("imports")
  .add(
    // Declared before `/:id`, which would read "open" as an id.
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("open", "/open", { success: OpenImports })
      .annotate(OpenApi.Summary, "The imports nobody has confirmed yet")
      .annotate(
        OpenApi.Description,
        "Every import that is still open, each as its own file, so a person who loaded two files (a .csv and an .xlsx of the same list) can continue either or remove either. The newest are sent in full; `older` counts the rest. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("past", "/past", { success: PastImports })
      .annotate(OpenApi.Summary, "The imports that were confirmed")
      .annotate(
        OpenApi.Description,
        "The newest confirmed imports and a count of older imports, last confirmed first, so a person can open its result again: what it imported, the rows it left out and the take-back. Counts are read from the stored items. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("confirmed", "/confirmed", {
      success: PastImport.annotateKey({ description: "One import confirmed at least once" })
        .pipe(S.Opaque<PastImport>(), S.Array)
        .annotate({ description: "Every confirmed import of this organization, last confirmed first" })
    }).annotate(OpenApi.Summary, "The complete confirmed-import history for Activity"),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("changes", "/changes", {
      success: S.Array(ChangeRecord).annotate({
        description: "Every value the organization's imports wrote that differs from its file, newest first"
      })
    })
      .annotate(OpenApi.Summary, "Every value an import wrote that differs from its file")
      .annotate(
        OpenApi.Description,
        "Every changed value the organization's imports wrote, newest first: what the file said, what was stored, and who decided it. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("beginUpload", "/uploads", {
      payload: UploadStart,
      success: StagingOutcome(S.Struct({ id: ImportId.annotateKey({ description: "The upload's id" }) })),
      error: Forbidden
    })
      .annotate(OpenApi.Summary, "Start an upload with the file's head")
      .annotate(
        OpenApi.Description,
        "A file arrives in pieces, so a large one never blocks a screen or a request: begin with the file's head, send the rows in chunks, then finish. A begin sent again with the same `key` (a retry after a lost answer) is the same upload, not a second one. Until it finishes nothing reads it, so a cancelled or failed upload leaves nothing anyone could confirm. Answers 200 with a `StagingOutcome`: the upload's id, or the file's problem (`FileProblem`) as data the screen shows; its errors are only what is not about the file. A start the browser's reader would never send (no rows, more than 50,000, more than 200 columns, or pieces that cannot carry its rows) is a bad request (400) naming the field: the reader says the same of the file in words before anything is sent (`stagingProblem`). Needs the editor role."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.put("putChunk", "/uploads/:id/chunks", {
      params: importId,
      payload: UploadChunk,
      success: StagingOutcome(
        S.Struct({
          seq: S.Int.annotateKey({ description: "The piece stored" }),
          rows: S.Int.annotateKey({ description: "Rows in it" })
        })
      ),
      error: UploadRejection.members
    })
      .annotate(OpenApi.Summary, "Send one piece of an upload's rows")
      .annotate(
        OpenApi.Description,
        "One piece of the rows, in file order. Safe to send again: a piece sent twice with the same `seq` is stored once. Answers 200 with what was stored, or the file's problem as data. Needs the editor role."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("finishUpload", "/uploads/:id/finish", {
      params: importId,
      success: StagingOutcome(ImportView),
      error: UploadRejection.members
    })
      .annotate(OpenApi.Summary, "Turn a complete upload into an import")
      .annotate(
        OpenApi.Description,
        "Turns the upload into an import in one batch. The import keeps the upload's id, and finishing again returns the same import. Answers 200 with the import, or the file's problem as data. Needs the editor role."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.delete("discardUpload", "/uploads/:id", {
      params: importId,
      success: UploadDiscard,
      error: Forbidden
    })
      .annotate(OpenApi.Summary, "Cancel an upload and delete what arrived")
      .annotate(
        OpenApi.Description,
        "Cancel: deletes the upload and every piece that arrived. An upload that already finished is left as it is. Needs the editor role."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("get", "/:id", {
      params: importId,
      query: {
        row: S.ArrayEnsure(RowId)
          .annotateKey({
            description: "Repeat row to include the review reasons and proposals for each requested item."
          })
          .pipe(emptyWhenLeftOut({ empty: [], isEmpty: A.isReadonlyArrayEmpty }))
      },
      success: ImportView,
      error: [ImportNotFound, DraftBusy]
    })
      .annotate(OpenApi.Summary, "One import as the server has it now")
      .annotate(
        OpenApi.Description,
        "The import without its rows: which column fills each field, the saved decisions, the progress, and, once confirmed, its result, its history and what a take-back would do. Repeat the row query parameter for reasons and proposals from this review revision. Requested items appear once in file order. Missing rows are omitted. If the draft keeps changing while those details are read, try the request again. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("download", "/:id/not-imported", {
      params: importId,
      payload: DownloadRequest,
      success: S.String,
      error: [DraftMoved, ImportNotFound]
    })
      .annotate(OpenApi.Summary, "Download the rows left out of a result")
      .annotate(
        OpenApi.Description,
        "Any member may download the left-out CSV from the displayed result. Each press records its revision, reader language, catalog edition and CSV digest."
      ),
    HttpApiEndpoint.post("recordReviewDownload", "/:id/review-download", {
      params: importId,
      payload: ReviewDownloadRequest,
      success: S.Void,
      error: [DraftMoved, ImportNotFound]
    })
      .annotate(OpenApi.Summary, "Record a browser-generated Review CSV")
      .annotate(
        OpenApi.Description,
        "Records the browser's digest, display language, catalog edition and row count for a preview of the open draft. The file stays in the browser. A matching retry at the same draft revision writes one receipt."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("table", "/:id/table", {
      params: importId,
      success: StagedTable,
      error: ImportNotFound
    })
      .annotate(OpenApi.Summary, "An import's staged rows")
      .annotate(
        OpenApi.Description,
        "The file's rows as they were staged. They never change after the upload, so the screen fetches them once. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("match", "/:id/mapping", {
      params: importId,
      payload: S.Struct({
        field: Field.annotateKey({
          description: "The item field to fill",
          examples: ["uom"],
          messageMissingKey: "Say which field of the item to match."
        }),
        column: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
          nullAsNone({
            description: "The file column's position, from 0, that fills the field; null for none",
            messageMissingKey: "Say which column of the file fills the field, or null for none."
          })
        )
      }),
      success: ImportView,
      error: MatchRejection.members
    })
      .annotate(OpenApi.Summary, "Point a field at a file column, or at none")
      .annotate(
        OpenApi.Description,
        "Points a field at a file column, or at none (`column: null`). `column` is the column's position in the file, from 0. In the same write, every stored decision that rests on a column the match moved is taken back, whoever made it: an accept or an undone fix of a moved field, every Replace, Keep-stored and keep-one-of-two when the SKU moved, and a Replace or Keep-stored when another field's move changed how its row compares with the stored item. What it took back is kept with the import by field and kind (`ImportView.takenBack`), so every screen of the import names it, and the audit line counts it. The answer is the import as it now is. Refused with 409 once the import is confirmed, and with 409 `DraftBusy` when the import (a save, another match), or what the judgement of a Replace or Keep-stored read beside it (the stored items, the rows earlier confirms created, the stored suggestions), kept changing under every try (nothing written). Needs the editor role."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("suggest", "/:id/suggest", {
      params: importId,
      success: SuggestOutcome,
      error: SuggestRejection.members
    })
      .annotate(OpenApi.Summary, "Suggest what the rules cannot")
      .annotate(
        OpenApi.Description,
        "Asks for a suggestion where the fixed rules have none: a name for a row with an empty name, from its description; a category for a row whose category is not listed, from the item's name and description; a file column for a field no heading matched. A model proposes and never writes: every answer is checked, given a confidence of medium at most by the server and never by the model, stored with its evidence, and shown in the review as a proposal the person accepts or rejects. With no model, or with the day's model calls used up, the rules answer (a name from the description, nothing else) and `answeredBy` says so. Safe to send twice: a row that has a suggestion is not asked about again and nothing is stored twice. Refused with 409 once the import is confirmed. Needs the editor role."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.put("decide", "/:id/decisions", {
      params: importId,
      payload: SaveRequest,
      success: S.Struct({
        revision: S.Int.annotateKey({ description: "The draft's revision after this save" }),
        changed: S.Boolean.annotateKey({
          description:
            "True when this save changed a decision: the draft moved one revision, from whatever it was at just before this save. That is the sender's own next revision only when it is exactly one more than the revision the sender held; otherwise somebody else saved in between, and the sender reads the import again before counting on it. False when every row it names already stood as sent (the same save again, or somebody else decided the same): nothing was written, and the revision is whatever the draft had reached, which may hold other people's decisions the sender has not read"
        }),
        notApplied: S.Array(StaleAccept).annotateKey({
          description:
            "The parts of this save's decisions that were not applied, each by row, field and kind: a part that rests on a column matched again after the revision its row names in `madeOn` (an accept or an undone fix of that field; a Replace, Keep-stored or keep-one-of-two after the SKU's column; a Replace or Keep-stored after another column, where that changed how the row compares with the stored item). The rest of each row's decision is saved. Nothing is named of a row in `decidedSince`, none of which was written. Empty when everything was applied"
        }),
        decidedSince: S.Array(DecidedSince)
          .annotateKey({
            description:
              "The rows named in `over` that were not written, because what is stored of them is none of the decisions named: decided otherwise since, each with what is stored of it. The other rows are saved"
          })
          .pipe(S.withDecodingDefaultKey(Effect.succeed([])))
      }).annotate({
        description:
          "The decisions are saved: the draft's revision, whether this save is what moved it, the parts of decisions it did not apply, and the rows that waited and were decided otherwise since"
      }),
      error: DecideRejection.members
    })
      .annotate(OpenApi.Summary, "Save the decisions made since the last save")
      .annotate(
        OpenApi.Description,
        "Saves decisions as they are made. Only the difference travels (the rows whose decision is new, and the rows whose decision was taken back), so two screens deciding different rows do not collide. Answers the draft's revision and whether this save changed anything: a save that changed nothing (the same one sent again, or rows somebody else had already decided the same way) writes nothing and moves no revision, and its `revision` is then not the sender's own next one, so a screen that reads `changed: false` asks for the import again instead of counting on. Safe to send twice. Refused with 409 once the import is confirmed. Needs the editor role. The save names, for each row it sets, the revision of the draft that row was last decided on (`madeOn`; a key naming no row of `set`, and no row of `over`, is not read): a part of a decision that rests on a column matched again since (an accept or an undone fix of that field, a Replace, Keep-stored or keep-one-of-two after the SKU's column, a Replace or Keep-stored whose row now compares otherwise after another column) is not applied, and the answer names it in `notApplied` with its kind; the screen then shows that row open again and says what was taken back. A row that waited (its first save failed, it was kept across a reload, a closed tab kept it) is named in `over` with the decisions the sender knows the server may hold of it: it is written only while what is stored of it is one of them (none and a decision that says nothing are the same), or one of them with exactly the parts a match recorded it took back since removed, or already what the save leaves. A decision somebody else last saved on or after the row's `madeOn`, even with a save that sent exactly what was stored and changed nothing, counts only as named or as what the save leaves. Otherwise the row is not written and `decidedSince` names it with what is stored; the other rows are saved. A save with such rows is compared and written as one: nothing can be saved, matched or confirmed in between. Refused with 409 `DraftBusy` when the import's columns kept being matched, when the import kept being saved (by someone else, or by the same person in another tab; a save that changed nothing counts) while rows that waited were compared, or when what a Replace or Keep-stored was judged against (the stored items, the rows earlier confirms created, the stored suggestions) kept changing, under every try (nothing written)."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("commit", "/:id/commit", {
      params: importId,
      payload: ConfirmRequest,
      success: ImportView,
      error: CommitRejection.members
    })
      .annotate(OpenApi.Summary, "Confirm: write the items the review says are ready")
      .annotate(
        OpenApi.Description,
        "The confirm names the import's last change its screen had received and the digest of what it was shown (`seen` and `shown`, from `ImportView.press`), with an id made once for the press (`commandId`): the server waits until the stored rows have every change up to the import's last (if they have not caught up in 10 seconds, nothing is written and the answer is 409 `DraftBusy`: press again in a moment), builds the plan from them, and records the confirm on the import under that id, so a confirm sent again after a lost answer is answered as the first one was and writes once. A screen that had not received the last change, or was shown something else than the confirm would now do, is refused with 409 `DraftMoved` (nothing written). The confirm also names the revision of the draft its screen shows and carries only that screen's own decisions not saved yet; the rows never travel. The server applies the saved draft and those decisions to the staged file with the same review the screen ran and writes what that says is ready, in one write with the decisions themselves and the close of the import, and only while the stored draft is still at the revision named. If the draft has moved on (somebody else decided a row or matched a column; storing a suggestion does not move it), nothing is written and the answer is 409 `DraftMoved` with the draft's revision now: read the import again, show what changed, and confirm again. Two confirms can never both pass, and a confirm never writes a decision its screen did not show. A confirm of an import already confirmed is refused with 409 `AlreadyImported` instead of running again. The answer is the import as it now is, one revision on. Needs the editor role. The decisions the confirm carries name the revision each row was decided on (`madeOn`), as a save does: if a part of one of them rests on a column matched again since (any of the kinds a save leaves out), nothing is written and the answer is 409 `AcceptsTakenBack` naming each by row, field and kind. A Replace or Keep-stored judged across a re-match of another column is judged against the stored items, the rows earlier confirms created and the stored suggestions as read, and the confirm is written only while they are still so: an item edited, replaced, created or taken back, or a suggestion stored, in between makes the confirm be judged again, and an import whose items kept changing under every try is refused with 409 `DraftBusy` (nothing written)."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("takeBack", "/:id/take-back", {
      params: importId,
      payload: TakeBackRequest,
      success: ImportView,
      error: TakeBackRejection.members
    })
      .annotate(OpenApi.Summary, "Take a confirmed import back while its items are unchanged")
      .annotate(
        OpenApi.Description,
        "Takes back everything the import has in force: removes the items its confirms created that nobody has changed since, puts back the stored items they replaced that nobody has changed since, keeps and names the ones someone changed, and records it, in one atomic write. The press names the import's last change its screen had received (`seen`, from `ImportView.press`) and an id made once for it (`commandId`): a press sent again under the same id is answered as the first one was. A screen that had not received the import's last change is refused with 409 `DraftMoved` (nothing written: read the import again); a take-back pressed while the items of its last confirm are still being written is refused with 409 `DraftBusy` (press again in a moment). A second press of an import already taken back writes nothing and is answered the import as it now is. The review's decisions stay, so the import can be reviewed again. Needs the editor role."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("reopen", "/:id/reopen", {
      params: importId,
      success: ImportView,
      error: ReopenRejection.members
    })
      .annotate(OpenApi.Summary, "Open a confirmed or taken-back import again")
      .annotate(
        OpenApi.Description,
        "Opens a confirmed or taken-back import again so its rows can be decided without choosing the file again. Items it created and still has stay as they are and are skipped as already there. Needs the editor role."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.delete("remove", "/:id", {
      params: importId,
      payload: RemoveRequest,
      success: HttpApiSchema.NoContent,
      error: RemoveRejection.members
    })
      .annotate(OpenApi.Summary, "Remove an import nobody has confirmed")
      .annotate(
        OpenApi.Description,
        "Removes an import nobody has confirmed and answers 204 with no body: the staged file and its saved decisions, in one batch with the audit line. The press names the import's last change its screen had received (`seen`, from `ImportView.press`) and an id made once for it (`commandId`). One that has created items is kept (409 `ImportKept`); one changed since the screen read it is refused with 409 `DraftMoved` (nothing removed); removing again answers 404 `ImportNotFound`, since it is gone. Needs the editor role."
      )
  )
  .middleware(RequestValidation)
  .middleware(Identity)
  .prefix("/imports")
  .annotate(OpenApi.Title, "Imports")
  .annotate(
    OpenApi.Description,
    "Bringing a file in: stage it, read it back, confirm it, take it back. Reading needs membership of the organization; every write needs the editor role. The browser never sends an item: it sends the file's rows once, and the server works out what to write from them."
  ) {}

/**
 * A number in the address as it is written: ASCII digits only, checked before the text is read as a number, so `0x10`,
 * `1e2` or `2.0000000000000001` is refused (a 400) instead of opening another page than the one written. The app's
 * own links always write digits (Benjamin, 2026-12-01: "page and perPage digits only, with a 400 otherwise").
 */
const DigitsNumber = S.String.check(
  S.isPattern(/^[0-9]+$/, { expected: "digits only (0 to 9), such as 2", description: "ASCII digits only" })
).pipe(S.decodeTo(S.Finite, SchemaTransformation.numberFromString))

/**
 * `ItemQuery` as it travels in the address of a GET: the two numbers as digits, the sorting and the filters as JSON text, the way the data table kit writes them into a query string (`?page=2&perPage=20&sort=[{"id":"name","desc":false}]&filters=[]&joinOperator=and&search=steel bracket`), and the search as typed, left out for none
 *
 * **Details**
 *
 * `ItemQuery` as it travels in the address of a GET: the two numbers as digits, and the sorting and the filters as
 * JSON text, the way the data table kit writes them into a query string
 * (`?page=2&perPage=20&sort=[{"id":"name","desc":false}]&filters=[]&joinOperator=and`).
 *
 * @category models
 */
export class ItemQueryParams extends S.Opaque<ItemQueryParams, { readonly brand: unique symbol }>()(
  S.Struct({
    // Described on the wire side (`annotateEncoded`): the document shows what travels, and there these are text.
    page: DigitsNumber.pipe(
      S.decodeTo(ItemQuery.fields.page),
      S.annotateEncoded({
        description: "The page, as digits only (anything else is refused): a whole number from 1 to 100000",
        examples: ["1"]
      })
    ),
    perPage: DigitsNumber.pipe(
      S.decodeTo(ItemQuery.fields.perPage),
      S.annotateEncoded({
        description:
          "Rows on a page, as digits only (anything else is refused): a whole number from 1 to 50. The table offers 10, 20, 30, 40 and 50",
        examples: ["20"]
      })
    ),
    sort: S.fromJsonString(ItemQuery.fields.sorting).pipe(
      S.annotateEncoded({
        description:
          "The order, as JSON text: at most 5 columns, first entry first. `[]` means by SKU, or best match first while searching",
        examples: ['[{"id":"name","desc":false}]']
      })
    ),
    filters: S.fromJsonString(ItemQuery.fields.filters).pipe(
      S.annotateEncoded({
        description: "The filters, as JSON text: at most 20. `[]` for none",
        examples: ["[]"]
      })
    ),
    joinOperator: ItemQuery.fields.joinOperator,
    // Optional in the address, so a client written before the search box keeps working: left out, nothing is searched.
    search: ItemQuery.fields.search.pipe(S.withDecodingDefaultKey(Effect.succeed("")))
  }).pipe(
    $I.annotate("ItemQueryParams", {
      description:
        '`ItemQuery` as it travels in the address of a GET: the two numbers as digits, the sorting and the filters as JSON text, the way the data table kit writes them into a query string (`?page=2&perPage=20&sort=[{"id":"name","desc":false}]&filters=[]&joinOperator=and&search=steel bracket`), and the search as typed, left out for none'
    })
  )
) {}
/** `ItemQueryParams` on the wire. */
export declare namespace ItemQueryParams {
  export interface Encoded {
    readonly page: string
    readonly perPage: string
    readonly sort: string
    readonly filters: string
    readonly joinOperator: "and" | "or"
    readonly search?: string
  }
}

/**
 * The parameters of `ItemQueryParams` that hold what a person typed: the search words and the filters' values. A
 * request's span keeps their names and writes `REDACTED` for what they hold (Benjamin, 2026-11-29, "a span never
 * carries what the person typed in search or filters"): the server gives these names to
 * `UrlParams.CurrentRedactedNames`. A new parameter a person types into is added here.
 */
export const typedItemQueryParams: ReadonlyArray<keyof ItemQueryParams.Encoded> = ["search", "filters"]

/**
 * The item id in the address matches no item of the caller's organization: it was never there, or it was taken back
 *
 * **Details**
 *
 * The item id in the address matches no item of the caller's organization: never there, or taken back.
 *
 * @category errors
 */
export class ItemNotFound extends S.TaggedError<ItemNotFound, { readonly brand: unique symbol }>($I.id("ItemNotFound"))(
  "ItemNotFound",
  { reason: ReasonForPerson },
  {
    description:
      "The item id in the address matches no item of the caller's organization: it was never there, or it was taken back",
    httpApiStatus: 404
  }
) {
  /** A refusal: one Info line naming who was refused what, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }
}
/** `ItemNotFound` on the wire. */
export declare namespace ItemNotFound {
  export interface Encoded {
    readonly _tag: "ItemNotFound"
    readonly reason: string
  }
}

/**
 * The edit was made on an older revision of the item and says something else than what is stored now: someone changed it in between
 *
 * **Details**
 *
 * The edit was made on an older revision of the item and says something else than what is stored now: someone
 * changed it in between. Nothing was written; `item` is the item as it is now, for the screen to show.
 *
 * @category errors
 */
export class ItemChanged extends S.TaggedError<ItemChanged, { readonly brand: unique symbol }>($I.id("ItemChanged"))(
  "ItemChanged",
  { reason: ReasonForPerson, item: StoredItem },
  {
    description:
      "The edit was made on an older revision of the item and says something else than what is stored now: someone changed it in between",
    httpApiStatus: 409
  }
) {
  /** A refusal: one Warn line naming who was refused what, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }
}
/** `ItemChanged` on the wire. */
export declare namespace ItemChanged {
  export interface Encoded {
    readonly _tag: "ItemChanged"
    readonly reason: string
    readonly item: StoredItem.Encoded
  }
}

/**
 * Why an edit of an item is refused
 *
 * **Details**
 *
 * Why an edit of an item is refused: each refusal `edit` answers with, closed once.
 *
 * @category models
 */
export const EditRejection = S.Union([Forbidden, ItemNotFound, ItemChanged]).pipe(
  $I.annotate("EditRejection", { description: "Why an edit of an item is refused" }),
  S.toTaggedUnion("_tag")
)
/** The decoded value of `EditRejection`. */
export type EditRejection = typeof EditRejection.Type
/** `EditRejection` on the wire. */
export declare namespace EditRejection {
  export type Encoded = Forbidden.Encoded | ItemNotFound.Encoded | ItemChanged.Encoded
}

/**
 * The items an organization has. Items are created by confirming an import; an editor can change one afterwards,
 * which also means the import that created it can no longer take it back.
 */
// literal-case: HttpApi accessor name
export class ItemsApi extends HttpApiGroup.make("items")
  .add(
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("list", "/", {
      success: S.Array(StoredItem).annotate({ description: "Every item of the organization, by SKU" })
    })
      .annotate(OpenApi.Summary, "Every item of the organization")
      .annotate(
        OpenApi.Description,
        "Every item the caller's organization has, by SKU, in one answer, unpaged. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("page", "/page", { query: ItemQueryParams, success: ItemPage })
      .annotate(HttpApi.RedactedNames, { query: typedItemQueryParams })
      .annotate(OpenApi.Summary, "One page of items, sorted and filtered")
      .annotate(
        OpenApi.Description,
        "One page of the items, sorted and filtered in SQL: what the Items table shows. `sort` and `filters` travel as JSON text in the address; `search` finds every word in any order. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("facets", "/facets", { success: ItemFacets })
      .annotate(OpenApi.Summary, "What the item filters can offer")
      .annotate(
        OpenApi.Description,
        "What the table's filters can offer: the units in use, and the range of quantities and prices. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.put("edit", "/:id", {
      params: {
        id: ItemId.annotateKey({
          description: "The item's id, as `items.page` gives it (`id`)"
        })
      },
      payload: ItemEdit,
      success: StoredItem,
      error: EditRejection.members
    })
      .annotate(OpenApi.Summary, "Change one item")
      .annotate(
        OpenApi.Description,
        "Sets every value of one item but its SKU, tags, dimensions and vendors, on the revision the person saw. Safe to send twice: the same edit again (a double click, a retry) writes nothing and answers the item. An edit made on an older revision that says something else is refused with 409 `ItemChanged`, which carries the item as it is now. A changed item can no longer be taken back with its import. Needs the editor role."
      )
  )
  .middleware(Identity)
  .prefix("/items")
  .annotate(OpenApi.Title, "Items")
  .annotate(
    OpenApi.Description,
    "The items an organization has. An item is created by confirming an import and removed by taking that import back; an editor can change one in between, and a changed item stays when its import is taken back."
  ) {}

// The table assistant: a request typed in words becomes a checked change to the person's own view of a table. Any
// signed-in member may use it, because it changes nothing stored; it is still a POST under the identity middleware,
// so the session, the organization and the same-origin rule apply as everywhere else.

/** The table assistant's endpoint. */
// literal-case: HttpApi accessor name
export class AssistantApi extends HttpApiGroup.make("assistant")
  .add(
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("view", "/view", { payload: ViewRequest, success: ViewOutcome })
      .annotate(OpenApi.Summary, "Turn a request in words into checked changes to a table's view")
      .annotate(
        OpenApi.Description,
        "A request typed in words becomes a checked change to the person's own view of a table: a sort, a filter, a search, a column shown or hidden. Any signed-in member may use it, because it changes nothing stored. Answers 200 with the changes, or with a refusal worded for the person; the answer says whether a model or the fixed rules read the request. With no model, or with the day's model calls used up, the rules answer."
      )
  )
  .middleware(Identity)
  .prefix("/assistant")
  .annotate(OpenApi.Title, "Table assistant")
  .annotate(
    OpenApi.Description,
    "A request typed in words becomes a checked change to the person's own view of a table. It changes nothing stored, so any signed-in member may use it."
  ) {}
