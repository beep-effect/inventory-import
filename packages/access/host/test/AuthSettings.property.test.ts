/**
 * The sign-in settings as {@link authSettings} reads them from the host's environment. A stage's
 * {@link StagePassword} for its test accounts is never the repository password ({@link testAccountPassword}), so
 * that one opens nothing on a deployed stage; a blank one is none; and the public address is read only as an
 * http(s) origin, all of it.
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
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"
import * as TestSchema from "effect/testing/TestSchema"

import { passwordToVerify } from "@inventory/access-domain/Session/StagePassword.rules"
import type { AuthSettings } from "@inventory/access-host/Config"
import { StagePassword, authSettingCodecs, authSettings } from "@inventory/access-host/Config"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"

import { $I } from "../src/internal/identity.ts"

const runs = { arbitrary: { runs: 200 } }

const GivenKind = S.Literals(["Repository", "Blank", "Text"]).pipe(
  $I.annotate("GivenKind", { description: "The case of a generated stage password" })
)

/**
 * A candidate for {@link StagePassword} can be the repository's {@link testAccountPassword}, a blank made of
 * spaces and line ends, or other text.
 */
class Repository extends S.Opaque<Repository, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Repository", {}).pipe(
    $I.annotate("Repository", { description: "The password reserved for local test accounts" })
  )
) {}
class Blank extends S.Opaque<Blank, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Blank", {
    // literal-case: whitespace accepted in environment input.
    spaces: S.Array(S.Literals(["", " ", "\t", "\n", "\r\n"])).pipe(
      S.annotateKey({ description: "Whitespace pieces that form a blank setting" })
    )
  }).pipe($I.annotate("Blank", { description: "A supplied setting without a visible character" }))
) {}
class Text extends S.Opaque<Text, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Text", {
    text: StagePassword.check(S.isPattern(/\S/)).pipe(
      S.annotateKey({ description: "The exact nonblank password text" })
    )
  }).pipe($I.annotate("Text", { description: "Generated passwords containing a non-whitespace character" }))
) {}
const Given = GivenKind.mapMembers(() => Tuple.make(Repository, Blank, Text)).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("Given", { description: "Password settings covering refusal, absence and acceptance" })
)

/** The {@link AuthSettings} that {@link authSettings} reads from `values`, or why they cannot be read. */
const read: {
  (
    production: boolean
  ): (values: R.ReadonlyRecord<string, string>) => Effect.Effect<Result.Result<AuthSettings, Config.ConfigError>>
  (
    values: R.ReadonlyRecord<string, string>,
    production: boolean
  ): Effect.Effect<Result.Result<AuthSettings, Config.ConfigError>>
} = dual(
  2,
  (
    values: R.ReadonlyRecord<string, string>,
    production: boolean
  ): Effect.Effect<Result.Result<AuthSettings, Config.ConfigError>> =>
    authSettings({ production }).parse(ConfigProvider.fromUnknown(values)).pipe(Effect.result)
)

/**
 * An address put together from its parts, each one a way an address can be more than an origin: a scheme that is
 * not the web's, a user and password, a path, a query, a fragment. The oracle {@link AddressParts.onlyAnOrigin}
 * reads the parts independently of the parser used by {@link authSettings}.
 */
class AddressParts extends S.Opaque<AddressParts, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: URL schemes.
    scheme: S.Literals(["http", "https", "file", "ftp", "ws"]).pipe(
      S.annotateKey({ description: "The scheme the address names" })
    ),
    // literal-case: URL user information.
    credentials: S.Literals(["", "user@", ":pass@", "user:pass@"]).pipe(
      S.annotateKey({ description: "The account details preceding the host" })
    ),
    // literal-case: URL hosts and ports.
    host: S.Literals(["example.com", "localhost:5173", "inventory.example.workers.dev"]).pipe(
      S.annotateKey({ description: "The host and optional port" })
    ),
    // literal-case: URL paths.
    path: S.Literals(["", "/", "/app", "/a/b"]).pipe(S.annotateKey({ description: "The path after the host" })),
    // literal-case: URL query string.
    query: S.Literals(["", "?next=1"]).pipe(S.annotateKey({ description: "The address query" })),
    // literal-case: URL fragment.
    fragment: S.Literals(["", "#top"]).pipe(S.annotateKey({ description: "The address fragment" }))
  }).pipe(
    $I.annotate("AddressParts", { description: "Independent parts that may make an address more than an origin" })
  )
) {
  /** The address as written. */
  static written(parts: AddressParts): string {
    return `${parts.scheme}://${parts.credentials}${parts.host}${parts.path}${parts.query}${parts.fragment}`
  }

  /** An http(s) origin has no credentials or path past the root, query or fragment. */
  static onlyAnOrigin(parts: AddressParts): boolean {
    return (
      (parts.scheme === "http" || parts.scheme === "https") &&
      Str.isEmpty(parts.credentials) &&
      (Str.isEmpty(parts.path) || parts.path === "/") &&
      Str.isEmpty(parts.query) &&
      Str.isEmpty(parts.fragment)
    )
  }
}

/** What follows `data:` in a data address: a media type, then a comma and the data. */
const DataBody = S.String.check(S.isPattern(/^[a-z/;=]*,[A-Za-z0-9%.]*$/)).pipe(
  $I.annotate("DataBody", { description: "The media type and data of a data URL" })
)

describe("the sign-in settings as read", () => {
  it("keeps the stage password schema identity", () => {
    expect(S.resolveAnnotations(StagePassword)?.identifier).toBe($I.id("StagePassword"))
  })

  it.effect("refuses the repository password in the schema's own words", () =>
    new TestSchema.Asserts(StagePassword)
      .decoding()
      .failEffect(testAccountPassword, "Expected a password other than the one written in the repository")
  )

  it.effect("excludes the repository password from the accepted text case", () =>
    new TestSchema.Asserts(Text.fields.text)
      .decoding()
      .failEffect(testAccountPassword, "Expected a password other than the one written in the repository")
  )

  it.effect("encodes every generated public origin option", () =>
    new TestSchema.Asserts(authSettingCodecs.OptionalPublicUrl).verifyRoundTripEffect({ runs: 100 })
  )

  for (const { name, codec } of [
    { name: "SigningSecret", codec: authSettingCodecs.SigningSecret },
    { name: "OptionalStagePassword", codec: authSettingCodecs.OptionalStagePassword }
  ]) {
    const json = new TestSchema.Asserts(S.toCodecJson(codec))
    const text = " synthetic test value "
    const present = O.some(Redacted.make(text))

    it(`${name} generates valid decoded options`, () =>
      new TestSchema.Asserts(codec).arbitrary().verifyGeneration({ runs: 100 }))

    it.effect(`${name} reads blank text as None and preserves nonblank text`, () =>
      Effect.all(
        [
          json.decoding().succeedEffect("", O.none()),
          json.decoding().succeedEffect(" \t\n", O.none()),
          json
            .decoding()
            .decodeUnknownEffect(text)
            .pipe(Effect.map((decoded) => assertSome(O.map(decoded, Redacted.value), text)))
        ],
        { concurrency: 1, discard: true }
      )
    )

    it.effect(`${name} writes None as empty text and preserves nonblank text`, () =>
      Effect.all([json.encoding().succeedEffect(O.none(), ""), json.encoding().succeedEffect(present, text)], {
        concurrency: 1,
        discard: true
      })
    )
  }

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

  it.effect(
    "reads a configured origin and refuses an address with a path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const origin = "https://app.example.test"
      const loaded = yield* read({ BETTER_AUTH_URL: origin }, false).pipe(Effect.flatMap(Effect.fromResult))
      assertSome(
        O.map(loaded.publicUrl, (url) => url.origin),
        origin
      )
      const refused = yield* read({ BETTER_AUTH_URL: `${origin}/app` }, false)
      expect(Result.isFailure(refused)).toBe(true)
    })
  )

  it.effect.prop(
    "a stage's password is read only when the repository's password opens nothing with it, and blank is none",
    [Arbitrary.schema(Given), Arbitrary.schema(S.Boolean)],
    ([given, production]) =>
      Given.match(given, {
        Repository: () =>
          read({ TEST_ACCOUNT_PASSWORD: testAccountPassword }, production).pipe(
            Effect.map((settings) => expect(Result.isFailure(settings)).toBe(true))
          ),
        Blank: Effect.fnUntraced(function* (blank): Effect.fn.Return<void, Config.ConfigError> {
          const loaded = yield* read({ TEST_ACCOUNT_PASSWORD: A.join(blank.spaces, "") }, production).pipe(
            Effect.flatMap(Effect.fromResult)
          )
          const stage = O.map(loaded.testAccountPassword, Redacted.value)
          assertNone(stage)
          assertSome(
            passwordToVerify({ stage, repository: testAccountPassword, typed: testAccountPassword }),
            testAccountPassword
          )
        }),
        Text: Effect.fnUntraced(function* ({ text }): Effect.fn.Return<void, Config.ConfigError> {
          const loaded = yield* read({ TEST_ACCOUNT_PASSWORD: text }, production).pipe(
            Effect.flatMap(Effect.fromResult)
          )
          const stage = O.map(loaded.testAccountPassword, Redacted.value)
          assertSome(stage, text)
          assertSome(passwordToVerify({ stage, repository: testAccountPassword, typed: text }), testAccountPassword)
          assertNone(passwordToVerify({ stage, repository: testAccountPassword, typed: testAccountPassword }))
        })
      }),
    runs
  )

  it.effect.prop(
    "an address with another scheme, a user, a path, a query or a fragment is refused; an origin is read",
    [Arbitrary.schema(AddressParts), Arbitrary.schema(S.Boolean)],
    Effect.fnUntraced(function* ([parts, production]): Effect.fn.Return<void, Config.ConfigError> {
      const settings = yield* read({ BETTER_AUTH_URL: AddressParts.written(parts) }, production)
      if (AddressParts.onlyAnOrigin(parts)) {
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
