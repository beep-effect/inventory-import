/**
 * How {@link mayCreateAccount} interprets a decoded {@link SignUpSetting} (decision "infra I8"): nobody the owner
 * has not named, however the setting is written.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertNone, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { mayCreateAccount, signUpOfferOf } from "@inventory/access-domain/Session/SignUp.rules"
import { SignUpEmail } from "@inventory/access-domain/Session/values/SignUpEmail.value"
import { SignUpInvited, SignUpOpen } from "@inventory/access-domain/Session/values/SignUpRule.value"
import { SignUpSetting } from "@inventory/access-domain/Session/values/SignUpSetting.value"

it.effect(
  "opens only an exact open setting and closes empty settings and refuses malformed entries",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const email = yield* SignUpEmail.decodeEffect("ada@example.com")
    for (const setting of ["open", " OPEN ", "closed", "", "  "]) {
      const rule = yield* SignUpSetting.decodeEffect(setting)
      const opens = setting === "open" || setting === " OPEN "
      expect([setting, mayCreateAccount(rule, email)]).toEqual([setting, opens])
      expect([setting, signUpOfferOf(rule)]).toEqual([setting, opens ? "Open" : "Closed"])
    }
    for (const text of ["opne", "true", "no", "open,open", "open ada@example.com"]) {
      const refused = SignUpSetting.decodeResult(text)
      assertFailure(
        Result.mapError(refused, (error) => Str.includes(error.message, "@")),
        false
      )
    }
    const refused = SignUpSetting.decodeResult("ada@example.com,,   not-an-email")
    assertFailure(
      Result.mapError(refused, (error) => Str.includes(error.message, "@")),
      false
    )
  })
)

it.effect(
  "admits only named emails after the boundary trims and folds case",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const rule = yield* SignUpSetting.decodeEffect("Ada@Example.com,bo@example.com\n cy@example.com")
    expect(signUpOfferOf(rule)).toBe("Invited")
    for (const text of ["ada@example.com", " ADA@EXAMPLE.COM ", "bo@example.com", "cy@example.com"]) {
      const key = yield* SignUpEmail.decodeEffect(text)
      expect(mayCreateAccount(rule, key)).toBe(true)
    }
    for (const text of ["dee@example.com", "ada@example.co"]) {
      const key = yield* SignUpEmail.decodeEffect(text)
      expect(mayCreateAccount(rule, key)).toBe(false)
    }
  })
)

it.effect(
  "normalizes repeated separators, Unicode whitespace and duplicate email case without widening signup",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const rule = yield* SignUpSetting.decodeEffect("\u00a0Ada@Example.com,,\tADA@example.com \n Bo@Example.com\u3000")
    const key = yield* SignUpEmail.decodeEffect("\u3000BO@EXAMPLE.COM\u00a0")
    const encoded = yield* SignUpSetting.encodeEffect(rule)
    expect(encoded).toBe("ada@example.com,bo@example.com")
    expect(mayCreateAccount(rule, key)).toBe(true)
  })
)

it.prop("generates only normalized admission keys", [Arbitrary.schema(SignUpEmail)], ([key]) => {
  expect(SignUpEmail.is(key)).toBe(true)
})

const setting = new TestSchema.Asserts(SignUpSetting)

it.effect(
  "decodes the setting and encodes the canonical words for each offer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const open = SignUpOpen.make({})
    const closed = SignUpInvited.make({ emails: [] })
    const invited = SignUpInvited.make({
      emails: [
        Result.getOrThrow(SignUpEmail.decodeResult("ada@example.com")),
        Result.getOrThrow(SignUpEmail.decodeResult("bo@example.com"))
      ]
    })
    yield* setting.decoding().succeedEffect(" OPEN ", open)
    yield* setting.decoding().succeedEffect("Closed", closed)
    yield* setting.decoding().succeedEffect("Ada@Example.com, ADA@example.com BO@example.com", invited)
    yield* setting.encoding().succeedEffect(open, "open")
    yield* setting.encoding().succeedEffect(closed, "")
    yield* setting.encoding().succeedEffect(invited, "ada@example.com,bo@example.com")
  })
)

it("refuses an admission key that is not an email", () => {
  assertNone(SignUpEmail.decodeOption("open"))
})

it.effect(
  "an invitation written in upper case or with spaces is read as its key and admits the person it names",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const rule = yield* SignUpInvited.decodeEffect({ kind: "Invited", emails: [" Ada@Example.COM "] })
    expect(A.map(rule.emails, Redacted.value)).toEqual(["ada@example.com"])
    const typed = yield* SignUpEmail.decodeEffect("ada@example.com")
    expect(mayCreateAccount(rule, typed)).toBe(true)
  })
)

it.effect.prop("encodes every generated sign-up setting", [Arbitrary.schema(SignUpSetting)], ([rule]) =>
  SignUpSetting.encodeEffect(rule).pipe(Effect.asVoid)
)

it.effect(
  "accepts a 254-character invitation and refuses a 255-character invitation",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const email = `${Str.repeat(241)("a")}@example.test`
    yield* setting
      .decoding()
      .succeedEffect(email, SignUpInvited.make({ emails: [Result.getOrThrow(SignUpEmail.decodeResult(email))] }))
    const refused = yield* Effect.isFailure(SignUpSetting.decodeEffect(`${email}c`))
    assertTrue(refused)
  })
)
