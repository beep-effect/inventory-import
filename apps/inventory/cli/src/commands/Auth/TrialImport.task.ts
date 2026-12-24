/**
 * Shared temporary import upload, press retry, and removal helpers for integration stage commands.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as Cookies from "effect/http/Cookies"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { decoded, exchange, failed, holds, send } from "./TrialSite.task.ts"

class UploadStarted extends S.Opaque<UploadStarted, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Success", {
    success: S.Struct({ id: S.String }).pipe(S.annotateKey({ description: "The staged upload identifier" }))
  }).pipe(
    $I.annotate("UploadStarted", {
      description: "A successful start-upload outcome from /api/v1/imports/uploads"
    })
  )
) {}

/**
 * The import press picture used to advance an import
 *
 * @see {@link TrialPressPicture.Encoded} for the `seen` and `shown` fields
 * @category models
 */
export class TrialPressPicture extends S.Opaque<TrialPressPicture, { readonly brand: unique symbol }>()(
  S.Struct({
    seen: S.Int.pipe(S.annotateKey({ description: "The last seen event sequence on this import" })),
    shown: S.String.pipe(S.annotateKey({ description: "The digest shown for the current import state" }))
  }).pipe($I.annotate("TrialPressPicture", { description: "The import press picture used to advance an import" }))
) {}

export declare namespace TrialPressPicture {
  /**
   * The import press picture as returned on the wire.
   *
   * @see {@link TrialPressPicture} for the schema that checks the `seen` and `shown` fields
   * @category models
   */
  export interface Encoded {
    readonly seen: number
    readonly shown: string
  }
}

/**
 * The import view fields required to confirm, take back, reopen, or remove an import
 *
 * @see {@link TrialImportView.Encoded} for the `revision` and `press` fields
 * @category models
 */
export class TrialImportView extends S.Opaque<TrialImportView, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: S.Int.pipe(S.annotateKey({ description: "The current import revision" })),
    press: S.OptionFromOptionalNullOr(TrialPressPicture).pipe(
      S.annotateKey({ description: "The press picture if projection has caught up" })
    )
  }).pipe(
    $I.annotate("TrialImportView", {
      description: "The import view fields required to confirm, take back, reopen, or remove an import"
    })
  )
) {}

export declare namespace TrialImportView {
  /**
   * The import view fields as returned on the wire.
   *
   * @see {@link TrialImportView} for the schema that checks the `revision` and `press` fields
   * @category models
   */
  export interface Encoded {
    readonly revision: number
    readonly press?: TrialPressPicture.Encoded | null | undefined
  }
}

class UploadFinished extends S.Opaque<UploadFinished, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Success", {
    success: TrialImportView
  }).pipe(
    $I.annotate("UploadFinished", {
      description: "A successful finish-upload outcome from /api/v1/imports/uploads/:id/finish"
    })
  )
) {}

const auditHeaders = [
  "sku",
  "name",
  "description",
  "category",
  "uom",
  "unit_cost",
  "quantity_on_hand",
  "reorder_point",
  "is_active",
  "lot_tracked",
  "tags",
  "first_received_on",
  "discontinued_on",
  "dimensions",
  "vendors"
] as const

const auditRow = [
  "OPA-9991",
  "Operator Audit Bolt",
  "Temporary operator audit check item.",
  "components",
  "EA",
  "12.50",
  "10",
  "2",
  "true",
  "false",
  "",
  "2026-01-01",
  "",
  "",
  ""
] as const

const columnLetter = (index: number): string => String.fromCharCode(65 + index)

/**
 * Build the start-upload request payload for a one-row temporary trial import.
 *
 * @category constructors
 */
export const temporaryUploadBody = (input: { readonly keyPrefix: string; readonly fileName: string }) => ({
  key: `${input.keyPrefix}-${SecureRandom.uuidV4Unsafe()}`,
  head: {
    fileName: input.fileName,
    kind: "Csv",
    sheet: null,
    headerRowNumber: 1,
    columns: A.map(auditHeaders, (label, index) => ({ index, letter: columnLetter(index), label })),
    notes: []
  },
  rowCount: 1,
  chunkCount: 1
})

/**
 * Repeat an HTTP request while the server answers HTTP 409 Conflict, up to a bounded retry limit.
 *
 * @category programs
 */
export const sendWhileConflict = Effect.fn("TrialImport.sendWhileConflict")(function* (input: {
  readonly attempt: Effect.Effect<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient>
  readonly status: number
  readonly what: string
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  const response = yield* input.attempt.pipe(
    Effect.repeat({
      schedule: Schedule.spaced("1 second"),
      times: 15,
      until: (answered) => answered.status !== 409
    })
  )
  yield* holds({
    ok: response.status === input.status,
    message: `${input.what} did not return HTTP ${input.status} (got HTTP ${response.status}).`
  })
  return response
})

/**
 * Poll `/api/v1/imports/:id` until its press picture is present.
 *
 * @category programs
 */
export const latestPress = Effect.fn("TrialImport.latestPress")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly uploadId: string
  readonly what: string
}): Effect.fn.Return<TrialPressPicture, CommandFailed, HttpClient.HttpClient> {
  const press = yield* send({
    origin: input.origin,
    method: "GET",
    path: `/api/v1/imports/${input.uploadId}`,
    status: 200,
    cookies: input.cookies,
    what: `Reading latest press picture for ${input.what}`
  }).pipe(
    Effect.flatMap((response) =>
      decoded({
        response,
        schema: TrialImportView,
        what: `Reading latest press picture for ${input.what}`
      })
    ),
    Effect.map((view) => view.press),
    Effect.repeat({
      schedule: Schedule.spaced("1 second"),
      times: 15,
      until: O.isSome
    })
  )
  return yield* Effect.fromOption(press).pipe(
    Effect.mapError(() => failed(`Reading latest press picture for ${input.what} returned no press picture.`))
  )
})

/**
 * Resolve the press picture from an import view or poll until the projection catches up.
 *
 * @category programs
 */
export const pressOf = Effect.fn("TrialImport.pressOf")(function* (input: {
  readonly view: TrialImportView
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly uploadId: string
  readonly what: string
}): Effect.fn.Return<TrialPressPicture, CommandFailed, HttpClient.HttpClient> {
  return yield* O.match(input.view.press, {
    onSome: Effect.succeed,
    onNone: () =>
      latestPress({
        origin: input.origin,
        cookies: input.cookies,
        uploadId: input.uploadId,
        what: input.what
      })
  })
})

/**
 * Send a press command (`POST` or `DELETE`) on an import, retrying once on 409 using the latest `press.seen`.
 *
 * @category programs
 */
export const pressImport = Effect.fn("TrialImport.pressImport")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly uploadId: string
  // literal-case: HTTP method names.
  readonly method: "POST" | "DELETE"
  readonly pathSuffix: string
  readonly initialSeen: number
  readonly commandId: string
  readonly status: number
  readonly what: string
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  const nextSeen = yield* Ref.make(O.some(input.initialSeen))
  const attempt = Ref.modify(nextSeen, (current) => [current, O.none<number>()] as const).pipe(
    Effect.flatMap(
      O.match({
        onNone: () =>
          latestPress({
            origin: input.origin,
            cookies: input.cookies,
            uploadId: input.uploadId,
            what: input.what
          }).pipe(Effect.map((press) => press.seen)),
        onSome: Effect.succeed
      })
    ),
    Effect.flatMap((seen) =>
      exchange({
        origin: input.origin,
        method: input.method,
        path: `/api/v1/imports/${input.uploadId}${input.pathSuffix}`,
        cookies: input.cookies,
        body: { commandId: input.commandId, seen },
        what: input.what
      })
    )
  )
  return yield* sendWhileConflict({ attempt, status: input.status, what: input.what })
})

/**
 * Upload and finish a one-row temporary CSV import for the active session, discarding the upload if staging fails.
 *
 * @category programs
 */
export const stageTemporaryImport = Effect.fn("TrialImport.stageTemporaryImport")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly keyPrefix: string
  readonly fileName: string
  readonly startWhat: string
  readonly chunkWhat: string
  readonly finishWhat: string
  readonly discardWhat: string
}): Effect.fn.Return<
  { readonly uploadId: string; readonly finished: { readonly success: TrialImportView } },
  CommandFailed,
  HttpClient.HttpClient
> {
  const startedResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/v1/imports/uploads",
    status: 200,
    cookies: input.cookies,
    body: temporaryUploadBody({ keyPrefix: input.keyPrefix, fileName: input.fileName }),
    what: input.startWhat
  })
  const started = yield* decoded({
    response: startedResponse,
    schema: UploadStarted,
    what: input.startWhat
  })
  const uploadId = started.success.id

  const finishedResponse = yield* send({
    origin: input.origin,
    method: "PUT",
    path: `/api/v1/imports/uploads/${uploadId}/chunks`,
    status: 200,
    cookies: input.cookies,
    body: { seq: 0, rows: [{ rowNumber: 2, cells: A.map(auditRow, (text) => ({ text })) }] },
    what: input.chunkWhat
  }).pipe(
    Effect.andThen(
      send({
        origin: input.origin,
        method: "POST",
        path: `/api/v1/imports/uploads/${uploadId}/finish`,
        status: 200,
        cookies: input.cookies,
        what: input.finishWhat
      })
    ),
    Effect.onError(() =>
      send({
        origin: input.origin,
        method: "DELETE",
        path: `/api/v1/imports/uploads/${uploadId}`,
        status: 200,
        cookies: input.cookies,
        what: input.discardWhat
      }).pipe(Effect.ignore({ log: "Warn", message: "Could not discard temporary upload during cleanup" }))
    )
  )

  const finished = yield* decoded({
    response: finishedResponse,
    schema: UploadFinished,
    what: input.finishWhat
  })
  return { uploadId, finished }
})
