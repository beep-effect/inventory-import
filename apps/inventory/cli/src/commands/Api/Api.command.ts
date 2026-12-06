/**
 * `api`: the versioned HTTP API's own document, printed from the contract in this process, the same document the
 * server answers at `/api/v1/openapi.json`. No server is started and no request is sent.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as OpenApi from "effect/http-api/OpenApi"

import { UnknownValue } from "@beep/schema/Wire"

import { Api } from "../../../../src/api/v1/Api.contract.ts"
import { example } from "../../Door.data.ts"

/**
 * `api document`: prints the OpenAPI document generated from the API contract.
 *
 * @category commands
 */
export const documentCommand = Command.make(
  "document",
  {},
  Effect.fn("api.document")(function* (): Effect.fn.Return<void, S.SchemaError> {
    const text = yield* Api.pipe(OpenApi.fromApi, UnknownValue.FromJson.encodeEffect)
    yield* Console.log(text)
  })
).pipe(
  Command.withDescription("Print the API's OpenAPI document, made from the contract with no server running"),
  example({ words: "", does: "Prints the document the server answers at /api/v1/openapi.json" })
)

/**
 * The `api` group.
 *
 * @category commands
 */
export const apiCommand = Command.make("api").pipe(
  Command.withDescription("The versioned HTTP API's own document"),
  example({ words: "--help", does: "Lists the API's commands" }),
  Command.withSubcommands([documentCommand])
)
