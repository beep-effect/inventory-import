/**
 * The import API's request decoder sends the path, check and parameters to its reader.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as Match from "effect/Match"
import * as S from "effect/Schema"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import { LocatedIssue, locatedIssues, maxRequestIssues } from "@beep/locale/Issue"

import { $KernelId } from "./internal/identity.ts"

const $I = $KernelId.create("RequestValidation")

/** A malformed request, with a bounded prefix of its validation issues. */
export class RequestRejected extends S.TaggedError<RequestRejected, { readonly brand: unique symbol }>()(
  "RequestRejected",
  {
    errors: S.Array(LocatedIssue)
      .check(S.isMaxLength(maxRequestIssues))
      .annotateKey({ description: "The validation issues that fit in this response" }),
    more: S.Boolean.annotateKey({ description: "Whether the request has additional issues beyond those returned" })
  },
  { httpApiStatus: 400, description: "The request contains values that do not satisfy the schema" }
) {
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }
}
export declare namespace RequestRejected {
  export interface Encoded {
    readonly _tag: "RequestRejected"
    readonly errors: ReadonlyArray<LocatedIssue.Encoded>
    readonly more: boolean
  }
}

/** Response encoding failures continue to the API's error reporter. */
export class RequestValidation extends HttpApiMiddleware.Service<RequestValidation>()($I`RequestValidation`, {
  error: RequestRejected
}) {
  static readonly layer = HttpApiMiddleware.layerSchemaErrorTransform(RequestValidation, (error) =>
    error.kind === "Body" || error.kind === "ResponseHeaders"
      ? Effect.fail(error)
      : Effect.fail(
          RequestRejected.make(
            locatedIssues({
              root: error.cause.issue,
              slot: Match.value(error.kind).pipe(
                Match.when("Payload", () => "payload"),
                Match.when("Params", () => "params"),
                Match.when("Headers", () => "headers"),
                Match.orElse(() => "query")
              )
            })
          )
        )
  )
}
