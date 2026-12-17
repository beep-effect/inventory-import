/**
 * Resolves the reader with {@link ReaderSettings.resolve} independently of who may act. Signed-out requests use
 * the browser's preferences too.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Types from "effect/Types"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { ReaderLocale } from "@beep/locale/ReaderLocale"
import { previewHeader, timeZoneHeader } from "@beep/locale/ReaderRequest"

import { ReaderMiddleware } from "@inventory/access-contract/Session/Reader.contract"
import { ReaderSettings } from "@inventory/access-contract/Session/values/ReaderSettings.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ReaderPreferences } from "./ReaderPreferences.adapter.ts"
import { RequestSession, signedIn, webHeadersOf } from "./internal/signedIn.ts"
import { sessionRefused } from "./internal/storage.ts"

/**
 * Implements {@link ReaderMiddleware} by supplying {@link ReaderLocale} to the handler and reporting its
 * language on the response.
 *
 * @category layers
 */
export const readerMiddleware = (build: { readonly development: boolean }) =>
  Layer.effectContext(
    Effect.gen(function* () {
      const auth = yield* BetterAuth
      const preferences = yield* ReaderPreferences
      return ReaderMiddleware.context(
        Effect.fn("ReaderMiddleware.provide")(function* (handler): Effect.fn.Return<
          HttpServerResponse.HttpServerResponse,
          StorageUnavailable | Types.unhandled,
          HttpServerRequest.HttpServerRequest
        > {
          const { headers } = yield* HttpServerRequest.HttpServerRequest
          const session = yield* auth.session(webHeadersOf(headers)).pipe(sessionRefused)
          const user = yield* signedIn(session)
          const stored = yield* user.pipe(O.map(preferences.read), Effect.transposeOption, Effect.map(O.flatten))
          const resolved = ReaderSettings.resolve({
            stored,
            acceptLanguage: headers["accept-language"],
            browserZone: headers[timeZoneHeader]
          })
          const reader =
            build.development && headers[previewHeader] === readerTags.preview
              ? Reader.make({ tag: readerTags.preview, zone: resolved.zone })
              : resolved
          return yield* handler.pipe(
            Effect.provideService(RequestSession, RequestSession.of({ session })),
            Effect.provideService(ReaderLocale, ReaderLocale.of({ reader, formatters: Formatters.make(reader) })),
            Effect.map(HttpServerResponse.setHeader("content-language", reader.tag)),
            Effect.map((response) =>
              stored.pipe(
                O.flatMap((settings) => settings.timeZone),
                O.match({
                  onNone: () => response,
                  onSome: (zone) => HttpServerResponse.setHeader(response, timeZoneHeader, zone.id)
                })
              )
            )
          )
        })
      )
    })
  )
