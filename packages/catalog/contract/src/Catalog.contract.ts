/**
 * The catalog's HTTP contract: imports and the table assistant. The app adds these groups to its `Api`,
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
import { emptyWhenLeftOut } from "@beep/schema/Wire"

import { Forbidden } from "@inventory/kernel/AccessError"
import { Identity } from "@inventory/kernel/Identity"

import { ViewRequest } from "./Assistant/View.payload.ts"
import { ViewOutcome } from "./Assistant/View.read.ts"
import { ConfirmRequest } from "./Import/Decision.payload.ts"
import { ImportView, OpenImports } from "./Import/Import.read.ts"
import {
  CommitRejection,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  RemoveRejection,
  ReopenRejection,
  TakeBackRejection,
  UploadRejection
} from "./Import/Import.rejection.ts"
import { DownloadRequest, RemoveRequest, ReviewDownloadRequest, TakeBackRequest } from "./Import/Press.payload.ts"
import { DiscordChannelId } from "./Import/values/DiscordChannelId.value.ts"
import { PastImport } from "./Import/values/PastImport.value.ts"
import { PressStanding } from "./Import/values/PressStanding.value.ts"
import { ItemQuery } from "./Item/values/ItemQuery.value.ts"
import { StagingOutcome } from "./Staging/FileProblem.read.ts"
import { StagedTable } from "./Staging/Staged.read.ts"
import { UploadChunk, UploadDiscard, UploadStart } from "./Staging/Upload.payload.ts"
import { AttemptAnswer } from "./Staging/UploadAttempt.read.ts"
import { UploadKeyReused } from "./Staging/UploadAttempt.rejection.ts"
import { $I } from "./internal/identity.ts"
import { ConfirmId } from "./values/ConfirmId.id.ts"
import { ImportId } from "./values/ImportId.id.ts"
import { ReasonForPerson } from "./values/ReasonForPerson.value.ts"
import { RowId } from "./values/RowId.id.ts"

/**
 * The team channel must be a Discord channel ID
 *
 * **Details**
 *
 * The submitted text does not identify a Discord channel.
 *
 * @see {@link InvalidTeamChannel.Encoded} for what the server answers: the tag and the sentence that says how to enter the ID
 * @category errors
 */
export class InvalidTeamChannel extends S.TaggedError<InvalidTeamChannel, { readonly brand: unique symbol }>(
  $I.id("InvalidTeamChannel")
)(
  "InvalidTeamChannel",
  { reason: ReasonForPerson.annotateKey({ description: "How to enter the channel ID" }) },
  { description: "The team channel must be a Discord channel ID", httpApiStatus: 400 }
) {
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }
  static readonly is = S.is(this)
}
export declare namespace InvalidTeamChannel {
  /**
   * The refusal sent to the administrator.
   *
   * @see {@link InvalidTeamChannel} for how the schema reads this answer
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidTeamChannel"
    readonly reason: string
  }
}

/**
 * Where import notices go
 *
 * @see {@link TeamChannelDestination.Encoded} for what travels.
 * @category models
 */
export class TeamChannelDestination extends S.Opaque<TeamChannelDestination, { readonly brand: unique symbol }>()(
  S.Struct({
    channelId: S.OptionFromNullOr(DiscordChannelId).annotateKey({
      description: "The organization's Discord channel, if set"
    })
  }).pipe($I.annotate("TeamChannelDestination", { description: "Where import notices go" }))
) {}

export declare namespace TeamChannelDestination {
  /**
   * The destination on the wire: the channel id, or null when none is set.
   *
   * @see {@link TeamChannelDestination} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly channelId: string | null
  }
}

const importId = {
  id: ImportId.annotateKey({
    description: "The id `beginUpload` answered: the upload's, and the import's once the upload has finished"
  })
}

/**
 * Bringing a file in: stage it, read it back, confirm it, and take it back. Reading needs membership of the organization.
 * Import writes need an editor. Any member may read the team channel; only admins may change it. The browser never sends an item: it sends the file's rows once, and the
 * server works out what to write from them.
 *
 * @category models
 */
// literal-case: HttpApi accessor name
export class ImportsApi extends HttpApiGroup.make("imports")
  .add(
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("teamChannel", "/team-channel", { success: TeamChannelDestination }).annotate(
      OpenApi.Summary,
      "Read the organization's team channel"
    ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.put("setTeamChannel", "/team-channel", {
      payload: S.Struct({ channelId: S.String.annotateKey({ description: "The text copied from Discord" }) }),
      success: TeamChannelDestination,
      error: [Forbidden, InvalidTeamChannel]
    }).annotate(OpenApi.Summary, "Set the organization's team channel as an admin"),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.delete("clearTeamChannel", "/team-channel", {
      success: TeamChannelDestination,
      error: Forbidden
    }).annotate(OpenApi.Summary, "Clear the organization's team channel as an admin"),
    // Declared before `/:id`, which would read "open" as an id.
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("open", "/open", { success: OpenImports })
      .annotate(OpenApi.Summary, "The imports open for review")
      .annotate(
        OpenApi.Description,
        "Every import that is still open, each as its own file, so a person who loaded two files (a .csv and an .xlsx of the same list) can continue either or remove either. The newest are listed and `older` counts the rest. How many rows of one are left to decide is not here: read it with the import. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("confirmed", "/confirmed", {
      success: PastImport.annotateKey({ description: "One import confirmed at least once" })
        .pipe(S.Opaque<PastImport>(), S.Array)
        .annotate({ description: "Every confirmed import of this organization, last confirmed first" })
    }).annotate(OpenApi.Summary, "The complete confirmed-import history for Activity"),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("beginUpload", "/uploads", {
      payload: UploadStart,
      success: StagingOutcome(AttemptAnswer),
      error: [Forbidden, UploadKeyReused]
    })
      .annotate(OpenApi.Summary, "Start an upload with the file's head")
      .annotate(
        OpenApi.Description,
        "A file arrives in pieces, so a large one never blocks a screen or a request: begin with the file's head, send the rows in chunks, then finish. A begin sent again with the same `key` (a retry after a lost answer) is answered for the first upload, however that one stands by then, and never starts a second one. The same `key` with another file's start is refused (409). Until it finishes nothing reads it, so a cancelled or failed upload leaves nothing anyone could confirm. Answers 200 with a `StagingOutcome`: the upload's id and how it stands, or the file's problem (`FileProblem`) as data the screen shows; its errors are only what is not about the file. A start the browser's reader would never send (no rows, more rows than a stored import may hold, too many columns, or pieces that cannot carry its rows) is a bad request (400) naming the field. A file with more rows than one import takes is a `FileProblem` with its count, the limit and what to do; the reader says the same before anything is sent (`stagingProblem`). Needs the editor role."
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
        "The import without its rows: which column fills each field, the saved decisions, the progress, and, once confirmed, its result, its history and what a take-back would do. Repeat the row query parameter for reasons and proposals from the review at this `change`. Requested items appear once in file order. Missing rows are omitted. If the draft keeps changing while those details are read, try the request again. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("download", "/:id/not-imported", {
      params: importId,
      payload: DownloadRequest,
      success: S.String,
      error: [DraftMoved, ImportNotFound, DraftBusy]
    })
      .annotate(OpenApi.Summary, "Download the rows left out of a result")
      .annotate(
        OpenApi.Description,
        "Any member may download the left-out CSV from the displayed result. While the items of the import are still being written the download is refused and nothing is recorded: try it again in a moment. Each press records the import's change, the reader's language, the catalog edition and the CSV digest."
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
        "Records the browser's digest, display language, catalog edition and row count for a preview of the open draft. The file stays in the browser. A matching retry at the same change of the draft writes one receipt."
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
    HttpApiEndpoint.get("press", "/:id/presses/:commandId", {
      params: {
        ...importId,
        commandId: ConfirmId.annotateKey({ description: "The id the press on Import was sent under (`commandId`)" })
      },
      success: PressStanding,
      error: ImportNotFound
    })
      .annotate(OpenApi.Summary, "What became of one press on Import")
      .annotate(
        OpenApi.Description,
        "For a page loaded again just after a press: whether that press is `Recorded` on the import, `Sent` to be recorded, or `NotReceived` so far. Read from the stored rows alone, so it answers at once while an import is being written. `NotReceived` can still change while the request may be on its way; `Sent` does not say the import was made. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("commit", "/:id/commit", {
      params: importId,
      payload: ConfirmRequest,
      success: ImportView,
      error: CommitRejection.members
    })
      // Any other key is refused, not dropped: a caller that sends decisions here is told to send them first.
      .annotate(HttpApi.PayloadParseOptions, { errors: "all", onExcessProperty: "error" })
      .annotate(OpenApi.Summary, "Confirm: write the items the review says are ready")
      .annotate(
        OpenApi.Description,
        "The confirm names the import's last change its screen had received and the digest of what it was shown (`seen` and `shown`, from `ImportView.press`), with an id made once for the press (`commandId`): the server waits until the stored rows have every change up to the import's last (if they have not caught up in 10 seconds, nothing is written and the answer is 409 `DraftBusy`: press again in a moment), builds the plan from them, and records the confirm on the import under that id, so a confirm sent again after a lost answer is answered as the first one was and writes once. A screen that had not received the last change, or was shown something else than the confirm would now do, is refused with 409 `DraftMoved` (nothing written). The server applies the stored decisions to the staged file with the same review the screen ran and writes what that says is ready, in one write with the close of the import, and only while the import is still open and unchanged since the server read it; otherwise nothing is written and the answer is 409 `DraftMoved` with the import's `change` now: read the import again, show what changed, and confirm again. Two confirms can never both pass, and a confirm never writes a decision its screen did not show. A confirm carries no decisions and nothing but `commandId`, `seen` and `shown`: one that does is refused with 400 `RequestRejected` naming each other key (nothing written), so send each decision first and then confirm. A confirm of an import already confirmed is refused with 409 `AlreadyImported` instead of running again. The answer is the import as it now is, with a later `change`. Needs the editor role."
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
      .annotate(OpenApi.Summary, "Remove an open import with nothing it wrote in force")
      .annotate(
        OpenApi.Description,
        "Removes an open import with nothing it wrote in force (nobody confirmed it, its import was taken back, or its import wrote nothing) and answers 204 with no body: the staged file and its saved decisions, in one batch with the audit line. The press names the import's last change its screen had received (`seen`, from `ImportView.press`) and an id made once for it (`commandId`). One that is closed, has items in force, is still being taken back or whose last import may not be finished is kept (409 `ImportKept`); one changed since the screen read it is refused with 409 `DraftMoved` (nothing removed); removing again answers 404 `ImportNotFound`, since it is gone. Needs the editor role."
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
 * own links always write digits.
 *
 * **Details**
 *
 * decision: 2026-12-01-the-published-api-document-applies-all-fourteen-fixes
 */
const DigitsNumber = S.String.check(
  S.isPattern(/^[0-9]+$/, { expected: "digits only (0 to 9), such as 2", description: "ASCII digits only" })
).pipe(S.decodeTo(S.Finite, SchemaTransformation.numberFromString))

/**
 * `ItemQuery` as it travels in the address of a GET: the two numbers as digits, the sorting and the filters as JSON text, the way the data table kit writes them into a query string (`?page=2&perPage=20&sort=[{"id":"name","desc":false}]&filters=[]&joinOperator=and&search=steel bracket`), and the search as typed, left out for none
 *
 * **Details**
 *
 * {@link ItemQuery} as it travels in the address of a GET: the two numbers as digits, and the sorting and the filters as
 * JSON text, the way the data table kit writes them into a query string
 * (`?page=2&perPage=20&sort=[{"id":"name","desc":false}]&filters=[]&joinOperator=and`).
 *
 * @see {@link ItemQueryParams.Encoded} for fields such as `page` and `perPage`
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
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}
export declare namespace ItemQueryParams {
  /**
   * `ItemQueryParams` on the wire.
   *
   * @see {@link ItemQueryParams} for the schema that checks fields such as `page` and `perPage`
   * @category models
   */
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
 * request's span keeps their names and writes `REDACTED` for their values. The server gives these names to
 * `UrlParams.CurrentRedactedNames`. A new parameter a person types into is added here.
 *
 * **Details**
 *
 * decision: 2026-11-29-spans-redact-search
 *
 * @category constants
 */
export const typedItemQueryParams: ReadonlyArray<keyof ItemQueryParams.Encoded> = ["search", "filters"]

// The table assistant: a request typed in words becomes a checked change to the person's own view of a table. Any
// signed-in member may use it, because it changes nothing stored; it is still a POST under the identity middleware,
// so the session, the organization and the same-origin rule apply as everywhere else.

/**
 * The table assistant's endpoint.
 *
 * @category models
 */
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
