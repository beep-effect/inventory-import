/**
 * The shared HTTP contract for structured schema validation failures.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import { LocatedIssue, maxRequestIssues } from "./Issue.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The request contains values that do not satisfy the schema
 *
 * @see {@link RequestRejected.Encoded} for fields such as `_tag` and `errors`
 * @category errors
 */
export class RequestRejected extends S.TaggedError<RequestRejected, { readonly brand: unique symbol }>(
  $I.id("RequestRejected")
)(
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

  static readonly decodeEffect = S.decodeEffect(RequestRejected)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(RequestRejected)
  static readonly encodeEffect = S.encodeEffect(RequestRejected)
  static readonly is = S.is(RequestRejected)
}
export declare namespace RequestRejected {
  /**
   * The HTTP response body for a request that fails validation.
   *
   * @see {@link RequestRejected} for the schema that checks fields such as `_tag` and `errors`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RequestRejected"
    readonly errors: ReadonlyArray<LocatedIssue.Encoded>
    readonly more: boolean
  }
}

/**
 * Declares the validation failure a generated HTTP client can receive.
 *
 * @category services
 */
export class RequestValidation extends HttpApiMiddleware.Service<RequestValidation>()($I.id("RequestValidation"), {
  error: RequestRejected
}) {}
