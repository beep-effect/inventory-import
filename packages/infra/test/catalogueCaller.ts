/**
 * Local test entry point for exercising the private Git service binding.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import * as Cloudflare from "@alchemy.run/cloudflare"

import GitWorker from "@beep/infra/GitWorker"

/** Proxy the test fixture through the private Worker binding.
 * @category programs
 */
export default class CatalogueTestCaller extends Cloudflare.Worker<CatalogueTestCaller>()(
  "CatalogueTestCaller",
  { main: import.meta.url, dev: { port: 1342 } },
  Effect.gen(function* () {
    const history = yield* Cloudflare.Workers.bindWorker(GitWorker)
    return {
      fetch: Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        const input = yield* request.json
        const answer = yield* history.catalogue(input)
        return yield* HttpServerResponse.json(answer)
      })
    }
  })
) {}
