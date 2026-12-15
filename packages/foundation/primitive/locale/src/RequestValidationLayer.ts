/**
 * The server interpreter for structured HTTP request validation.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import { locatedIssues } from "./Issue.schema.ts"
import { RequestRejected, RequestValidation } from "./RequestValidation.ts"

/**
 * Turns request decoding errors into bounded public issues.
 *
 * **Details**
 *
 * Response encoding failures continue to the server's error reporter.
 *
 * @category layers
 */
export const RequestValidationLive = HttpApiMiddleware.layerSchemaErrorTransform(RequestValidation, (error) =>
  Match.value(error.kind).pipe(
    Match.whenOr("Body", "ResponseHeaders", () => Effect.fail(error)),
    Match.orElse((kind) =>
      Effect.fail(
        RequestRejected.make(
          locatedIssues({
            root: error.cause.issue,
            slot: Match.value(kind).pipe(
              Match.when("Payload", () => "payload"),
              Match.when("Params", () => "params"),
              Match.when("Headers", () => "headers"),
              Match.orElse(() => "query")
            )
          })
        )
      )
    )
  )
)
