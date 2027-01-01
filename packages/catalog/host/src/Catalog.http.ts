/**
 * What each endpoint of the catalog's two API groups does, as the objects the app hands to
 * `handlers.handleAll(...)`. The group's Layer is built in the app, against the assembled `Api`: its prefix and its
 * middleware make the group's type the app's own. Each builder resolves the ports once, when the group is built.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as Stream from "effect/Stream"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { importsEndpoints as domainImportsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"

/**
 * Build the assistant endpoint that changes the requesting member’s view.
 *
 * @category programs
 */
export { assistantEndpoints } from "@inventory/catalog-domain/Assistant/Assistant.handler"

/** Sends JSON that is written already, piece by piece. workerd sends a streamed body chunked, so no length is declared. */
const jsonResponse = (pieces: ReadonlyArray<Uint8Array>): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.stream(Stream.fromIterable(pieces), { contentType: "application/json" })

/**
 * Build the endpoints for staging, reading, and confirming imports.
 *
 * **Details**
 *
 * `table` answers the JSON of the staged file as bytes, which the server sends as they are. Encoding a decoded table
 * instead would hold the whole file twice, and the largest file then ends the server for want of memory.
 *
 * @category programs
 */
export const importsEndpoints = Effect.map(domainImportsEndpoints, ({ tableJson, ...endpoints }) => ({
  ...endpoints,
  table: flow(tableJson, Effect.map(jsonResponse))
}))
/**
 * Build the admin endpoints for the organization's team channel.
 *
 * @category programs
 */
export { teamChannelEndpoints } from "@inventory/catalog-domain/Import/TeamChannel.handler"
