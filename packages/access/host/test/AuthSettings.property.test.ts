/**
 * The sign-in settings as the host reads them from its environment. A stage's password for its test accounts is
 * never the one written in the repository, so that one opens nothing on a deployed stage; a blank one is none; and the
 * public address is read only as an http(s) origin, all of it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { passwordToVerify } from "@inventory/access-domain/Session/StagePassword.rules"
import type { AuthSettings } from "@inventory/access-host/Config"
import { StagePassword, authSettings } from "@inventory/access-host/Config"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"

import { $AccessHostId } from "../src/internal/identity.ts"

const $I = $AccessHostId.create("AuthSettingsTest")
const runs = { arbitrary: { runs: 200 } }

const GivenKind = S.Literals(["Repository", "Blank", "Text"]).pipe(
  $I.annoteSchema("GivenKind", { description: "The case of a generated stage password" })
)

/** A password a stage may be given: the repository's own, a blank made of spaces and line ends, or other text. */
class Repository extends S.Opaque<Repository, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Repository", {}).pipe(
    $I.annoteSchema("Repository", { description: "The password reserved for local test accounts" })
  )
) {}
class Blank extends S.Opaque<Blank, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Blank", {
    spaces: S.Array(S.Literals(["", " ", "\t", "\n", "\r\n"])).pipe(
      S.annotateKey({ description: "Whitespace pieces that form a blank setting" })
    )
  }).pipe($I.annoteSchema("Blank", { description: "A supplied setting without a visible character" }))
) {}
class Text extends S.Opaque<Text, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Text", {
    text: S.String.check(S.isPattern(/\S/)).pipe(S.annotateKey({ description: "The exact nonblank password text" }))
  }).pipe($I.annoteSchema("Text", { description: "Generated passwords containing a non-whitespace character" }))
) {}
const Given = GivenKind.mapMembers(() => Tuple.make(Repository, Blank, Text)).pipe(
  S.toTaggedUnion("_tag"),
  $I.annoteSchema("Given", { description: "Password settings covering refusal, absence and acceptance" })
)
type Given = typeof Given.Type

/** The password as the stage's setting holds it. */
const writtenPassword = Given.match({
  Repository: () => testAccountPassword,
  Blank: (blank) => A.join(blank.spaces, ""),
  Text: (text) => text.text
}) satisfies (given: Given) => string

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
    scheme: S.Literals(["http", "https", "file", "ftp", "ws"]).pipe(
      S.annotateKey({ description: "The scheme the address names" })
    ),
    credentials: S.Literals(["", "user@", ":pass@", "user:pass@"]).pipe(
      S.annotateKey({ description: "The account details preceding the host" })
    ),
    host: S.Literals(["example.com", "localhost:5173", "inventory.example.workers.dev"]).pipe(
      S.annotateKey({ description: "The host and optional port" })
    ),
    path: S.Literals(["", "/", "/app", "/a/b"]).pipe(S.annotateKey({ description: "The path after the host" })),
    query: S.Literals(["", "?next=1"]).pipe(S.annotateKey({ description: "The address query" })),
    fragment: S.Literals(["", "#top"]).pipe(S.annotateKey({ description: "The address fragment" }))
  }).pipe(
    $I.annoteSchema("AddressParts", { description: "Independent parts that may make an address more than an origin" })
  )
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
const DataBody = S.String.check(S.isPattern(/^[a-z/;=]*,[A-Za-z0-9%.]*$/)).pipe(
  $I.annoteSchema("DataBody", { description: "The media type and data of a data URL" })
)

describe("the sign-in settings as read", () => {
  it("keeps the stage password schema identity and refusal wording", () => {
    expect(S.resolveAnnotations(StagePassword)?.identifier).toBe($AccessHostId.create("AuthConfig")`StagePassword`)
    expect(S.resolveAnnotationsKey(Blank.fields.spaces)?.description).toBe(
      "Whitespace pieces that form a blank setting"
    )
    expect(String(S.decodeResult(StagePassword)(testAccountPassword))).toContain(
      "a password other than the one written in the repository"
    )
  })

  it.effect(
    "treats unset, empty and whitespace-only secret settings as absent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      for (const values of [
        {},
        { BETTER_AUTH_SECRET: "", TEST_ACCOUNT_PASSWORD: "" },
        { BETTER_AUTH_SECRET: " \t\n", TEST_ACCOUNT_PASSWORD: " \t\n" }
      ]) {
        const loaded = yield* read(values, false).pipe(Effect.flatMap(Effect.fromResult))
        assertNone(loaded.secret)
        assertNone(loaded.testAccountPassword)
      }
    })
  )

  it.effect(
    "keeps the exact nonblank text of both settings redacted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const secret = " signing secret "
      const password = " stage password "
      const loaded = yield* read({ BETTER_AUTH_SECRET: secret, TEST_ACCOUNT_PASSWORD: password }, false).pipe(
        Effect.flatMap(Effect.fromResult)
      )
      assertSome(O.map(loaded.secret, Redacted.value), secret)
      assertSome(O.map(loaded.testAccountPassword, Redacted.value), password)
      assertSome(O.map(loaded.secret, String), "<redacted>")
      assertSome(O.map(loaded.testAccountPassword, String), "<redacted>")
    })
  )

  it.effect(
    "reads unset and explicitly empty addresses as absent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const unset = yield* read({}, false).pipe(Effect.flatMap(Effect.fromResult))
      assertNone(unset.publicUrl)
      const blank = yield* read({ BETTER_AUTH_URL: "" }, false).pipe(Effect.flatMap(Effect.fromResult))
      assertNone(blank.publicUrl)
    })
  )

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
      if (Given.guards.Blank(given)) {
        assertNone(stage)
        assertSome(
          passwordToVerify({ stage, repository: testAccountPassword, typed: testAccountPassword }),
          testAccountPassword
        )
        return
      }
      assertSome(stage, password)
      assertSome(passwordToVerify({ stage, repository: testAccountPassword, typed: password }), testAccountPassword)
      assertNone(passwordToVerify({ stage, repository: testAccountPassword, typed: testAccountPassword }))
    }),
    runs
  )

  it.effect.prop(
    "an address with another scheme, a user, a path, a query or a fragment is refused; an origin is read",
    [Arbitrary.schema(AddressParts), Arbitrary.schema(S.Boolean)],
    Effect.fnUntraced(function* ([parts, production]): Effect.fn.Return<void, Config.ConfigError> {
      const settings = yield* read({ BETTER_AUTH_URL: written(parts) }, production)
      if (onlyAnOrigin(parts)) {
        const loaded = yield* Effect.fromResult(settings)
        assertSome(
          O.map(loaded.publicUrl, (url) => url.origin),
          `${parts.scheme}://${parts.host}`
        )
      } else {
        expect(Result.isFailure(settings)).toBe(true)
      }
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
    Effect.fnUntraced(function* ([url, production]): Effect.fn.Return<void, Config.ConfigError> {
      const settings = yield* read({ BETTER_AUTH_URL: url.href }, production)
      const origin = /^https?:\/\/[^/?#@]+$/.test(url.origin) && url.href === `${url.origin}/`
      if (origin) {
        const loaded = yield* Effect.fromResult(settings)
        assertSome(
          O.map(loaded.publicUrl, (provided) => provided.origin),
          url.origin
        )
      } else {
        expect(Result.isFailure(settings)).toBe(true)
      }
    }),
    runs
  )
})
