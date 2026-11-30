/**
 * The sign-in settings as the host reads them from its environment. A stage's password for its test accounts is
 * never the one written in the repository, so that one opens nothing on a deployed stage; a blank one is none; and the
 * public address is read only as an http(s) origin, all of it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { passwordToVerify } from "@inventory/access-domain/Session/StagePassword.rules"
import type { AuthSettings } from "@inventory/access-host/Config"
import { authSettings } from "@inventory/access-host/Config"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"

const runs = { arbitrary: { runs: 200 } }

/** A password a stage may be given: the repository's own, a blank made of spaces and line ends, or other text. */
class Repository extends S.Opaque<Repository, { readonly brand: unique symbol }>()(S.TaggedStruct("Repository", {})) {}
class Blank extends S.Opaque<Blank, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Blank", { spaces: S.Array(S.Literals(["", " ", "\t", "\n", "\r\n"])) })
) {}
class Text extends S.Opaque<Text, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Text", { text: S.String.check(S.isPattern(/\S/)) })
) {}
const Given = S.Union([Repository, Blank, Text])
type Given = typeof Given.Type

/** The password as the stage's setting holds it. */
const writtenPassword = (given: Given): string =>
  Match.valueTags(given, {
    Repository: () => testAccountPassword,
    Blank: (blank) => A.join(blank.spaces, ""),
    Text: (text) => text.text
  })

/** The settings read from `values`, or why they cannot be. */
const read: {
  (
    production: boolean
  ): (values: Readonly<Record<string, string>>) => Effect.Effect<Result.Result<AuthSettings, Config.ConfigError>>
  (
    values: Readonly<Record<string, string>>,
    production: boolean
  ): Effect.Effect<Result.Result<AuthSettings, Config.ConfigError>>
} = dual(
  2,
  (
    values: Readonly<Record<string, string>>,
    production: boolean
  ): Effect.Effect<Result.Result<AuthSettings, Config.ConfigError>> =>
    authSettings({ production }).parse(ConfigProvider.fromUnknown(values)).pipe(Effect.result)
)

/**
 * An address put together from its parts, each one a way an address can be more than an origin: a scheme that is not
 * the web's, a user and password, a path, a query, a fragment. The oracle below reads the parts, not the URL parser.
 */
class AddressParts extends S.Opaque<AddressParts, { readonly brand: unique symbol }>()(
  S.Struct({
    scheme: S.Literals(["http", "https", "file", "ftp", "ws"]),
    credentials: S.Literals(["", "user@", ":pass@", "user:pass@"]),
    host: S.Literals(["example.com", "localhost:5173", "inventory.example.workers.dev"]),
    path: S.Literals(["", "/", "/app", "/a/b"]),
    query: S.Literals(["", "?next=1"]),
    fragment: S.Literals(["", "#top"])
  })
) {}

/** The address as written. */
const written = (parts: AddressParts): string =>
  `${parts.scheme}://${parts.credentials}${parts.host}${parts.path}${parts.query}${parts.fragment}`

/** An origin on the web and nothing more: http or https, no user, and no path, query or fragment past the root. */
const onlyAnOrigin = (parts: AddressParts): boolean =>
  (parts.scheme === "http" || parts.scheme === "https") &&
  Str.isEmpty(parts.credentials) &&
  (Str.isEmpty(parts.path) || parts.path === "/") &&
  Str.isEmpty(parts.query) &&
  Str.isEmpty(parts.fragment)

/** What follows `data:` in a data address: a media type, then a comma and the data. */
const DataBody = S.String.check(S.isPattern(/^[a-z/;=]*,[A-Za-z0-9%.]*$/))

describe("the sign-in settings as read", () => {
  it.effect.prop(
    "a stage's password is read only when the repository's password opens nothing with it, and blank is none",
    [Arbitrary.schema(Given), Arbitrary.schema(S.Boolean)],
    Effect.fnUntraced(function* ([given, production]): Effect.fn.Return<void, Config.ConfigError> {
      const password = writtenPassword(given)
      const settings = yield* read({ TEST_ACCOUNT_PASSWORD: password }, production)
      expect(Result.isFailure(settings)).toBe(password === testAccountPassword)
      if (password === testAccountPassword) {
        return
      }
      const loaded = yield* Effect.fromResult(settings)
      const stage = O.map(loaded.testAccountPassword, Redacted.value)
      expect(O.isNone(stage)).toBe(S.is(Blank)(given))
      const opened = passwordToVerify({ stage, repository: testAccountPassword, typed: testAccountPassword })
      expect(opened).toEqual(S.is(Blank)(given) ? O.some(testAccountPassword) : O.none())
    }),
    runs
  )

  it.effect.prop(
    "an address with another scheme, a user, a path, a query or a fragment is refused; an origin is read",
    [Arbitrary.schema(AddressParts), Arbitrary.schema(S.Boolean)],
    Effect.fnUntraced(function* ([parts, production]): Effect.fn.Return<void> {
      const settings = yield* read({ BETTER_AUTH_URL: written(parts) }, production)
      expect(Result.isSuccess(settings)).toBe(onlyAnOrigin(parts))
    }),
    runs
  )

  it.effect.prop(
    "a data: address, whose origin is null, is refused",
    [Arbitrary.schema(DataBody), Arbitrary.schema(S.Boolean)],
    Effect.fnUntraced(function* ([body, production]): Effect.fn.Return<void> {
      const settings = yield* read({ BETTER_AUTH_URL: `data:${body}` }, production)
      expect(Result.isFailure(settings)).toBe(true)
    }),
    runs
  )

  it.effect.prop(
    "a public address is read only when it is an http(s) origin and nothing more",
    [Arbitrary.schema(S.URL), Arbitrary.schema(S.Boolean)],
    Effect.fnUntraced(function* ([url, production]): Effect.fn.Return<void> {
      const settings = yield* read({ BETTER_AUTH_URL: url.href }, production)
      const origin = /^https?:\/\/[^/?#@]+$/.test(url.origin) && url.href === `${url.origin}/`
      expect(Result.isSuccess(settings)).toBe(origin)
    }),
    runs
  )
})
