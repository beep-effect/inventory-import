/**
 * A real HttpApi handler reads {@link ReaderLocale} after {@link readerMiddleware} has resolved the account,
 * organization and headers.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as HttpServer from "effect/http/HttpServer"

import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { ReaderLocale } from "@beep/locale/ReaderLocale"
import { previewHeader, timeZoneHeader } from "@beep/locale/ReaderRequest"

import { ReaderMiddleware } from "@inventory/access-contract/Session/Reader.contract"
import { ReaderSettings } from "@inventory/access-contract/Session/values/ReaderSettings.value"
import { readerMiddleware } from "@inventory/access-host/ReaderMiddleware"
import type { ReaderPreferencesShape } from "@inventory/access-host/ReaderPreferences"
import { ReaderPreferences } from "@inventory/access-host/ReaderPreferences"

import { danaSession, sevenDayExpiry } from "./support/dana.ts"

class Probe extends HttpApi.make("probe").add(
  HttpApiGroup.make("probe")
    .add(
      HttpApiEndpoint.get("reader", "/reader", {
        success: Reader,
        headers: {
          "accept-language": S.OptionFromOptionalKey(S.String),
          [timeZoneHeader]: S.OptionFromOptionalKey(S.String),
          [previewHeader]: S.OptionFromOptionalKey(S.String)
        }
      })
    )
    .middleware(ReaderMiddleware)
) {}

const probe = HttpApiBuilder.group(Probe, "probe", (handlers) =>
  handlers.handle("reader", () => Effect.map(ReaderLocale, (locale) => locale.reader))
)

const personal = {
  language: readerTags.spanish,
  defaultLanguage: readerTags.mexicanSpanish,
  timeZone: "Asia/Tokyo"
} satisfies ReaderSettings.Encoded
const organization = { ...personal, language: null, timeZone: null }
const browser = { ...organization, defaultLanguage: null }
const cases = [
  {
    development: false,
    name: "personal settings win",
    settings: personal,
    language: readerTags.english,
    zone: "Europe/Paris",
    expected: [readerTags.spanish, "Asia/Tokyo"]
  },
  {
    name: "organization and browser zone",
    settings: organization,
    language: readerTags.english,
    zone: "Europe/Paris",
    expected: [readerTags.mexicanSpanish, "Europe/Paris"]
  },
  {
    name: "weighted language and invalid zone",
    settings: browser,
    language: "de, en;q=0.4, es-MX;q=0.8",
    zone: "invalid",
    expected: [readerTags.mexicanSpanish, "UTC"]
  },
  {
    name: "regional Spanish and numeric offset",
    settings: browser,
    language: "es-AR;q=1",
    zone: "+05:00",
    expected: [readerTags.spanish, "UTC"]
  },
  {
    name: "the development preview overrides the stored tag for this request",
    development: true,
    settings: personal,
    language: readerTags.english,
    zone: "Europe/Paris",
    expected: [readerTags.preview, "Asia/Tokyo"]
  },
  {
    name: "a zero-weight range excludes English even under a wildcard",
    settings: browser,
    language: "en;q=0, *",
    zone: "UTC",
    expected: [readerTags.spanish, "UTC"]
  },
  { name: "both request headers absent", settings: browser, expected: [readerTags.english, "UTC"] },
  {
    name: "English and UTC defaults",
    settings: browser,
    language: "fr, es;q=0",
    zone: "",
    expected: [readerTags.english, "UTC"]
  }
]

const clientOf = HttpApiTest.groups(Probe, ["probe"])
type Read = ReturnType<Effect.Success<typeof clientOf>["probe"]["reader"]>

for (const example of cases) {
  const preferences = Layer.sync(ReaderPreferences, () => {
    const read: ReaderPreferencesShape["read"] = Effect.fn("ReaderPreferences.read")(() =>
      ReaderSettings.decodeEffect(example.settings).pipe(Effect.orDie, Effect.asSome)
    )
    const save: ReaderPreferencesShape["save"] = Effect.fn("ReaderPreferences.save")(() => Effect.void)
    return ReaderPreferences.of({ read, save })
  })
  const services = Layer.merge(
    probe.pipe(Layer.provideMerge(readerMiddleware({ development: example.development === true }))),
    HttpServer.layerServices
  ).pipe(Layer.provide(BetterAuthTest.signedIn(danaSession(sevenDayExpiry))), Layer.provide(preferences))
  layer(services)(example.name, (it) => {
    it.effect(
      "provides the resolved reader to the handler",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<Read>, Effect.Services<typeof clientOf>> {
        const client = yield* clientOf
        const reader = yield* client.probe.reader({
          headers: {
            "accept-language": O.fromUndefinedOr(example.language),
            [timeZoneHeader]: O.fromUndefinedOr(example.zone),
            [previewHeader]: O.some(readerTags.preview)
          }
        })
        expect([reader.tag, reader.zone.id]).toEqual(example.expected)
      })
    )
  })
}
