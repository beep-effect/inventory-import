/**
 * Who may make an account (decision "infra I8"): nobody the owner has not named, however the setting is written, and
 * a setting with a word that is no email is refused whole rather than read as something else.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertEquals, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { mayCreateAccount, signUpOfferOf } from "@inventory/access-domain/Session/SignUp.rules"
import { SignUpEmail } from "@inventory/access-domain/Session/values/SignUpEmail.value"
import { SignUpInvited, SignUpOpen } from "@inventory/access-domain/Session/values/SignUpRule.value"
import { SignUpSetting } from "@inventory/access-domain/Session/values/SignUpSetting.value"

it.effect(
  "opens only on a lone open, and closes on a lone closed or an empty setting",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const email = yield* S.decodeEffect(SignUpEmail)("ada@example.com")
    for (const setting of ["open", " OPEN ", "closed", " Closed,", "", "  ", " , "]) {
      const rule = yield* S.decodeEffect(SignUpSetting)(setting)
      const opens = setting === "open" || setting === " OPEN "
      expect([setting, mayCreateAccount(rule, email)]).toEqual([setting, opens])
      expect([setting, signUpOfferOf(rule)]).toEqual([setting, opens ? "open" : "closed"])
    }
  })
)

// The same lists the deploy stops on: a word other than a lone open or closed that is no email.
it.effect.each([
  "opne",
  "true",
  "no",
  "open,open",
  "open ada@example.com",
  "ada@example.com closed",
  "dana@localhost",
  "ada@example.com, ana@example",
  "ada@example.com dana"
])("refuses the whole setting %j, a word of which is not an email", (setting) =>
  Effect.map(Effect.isFailure(S.decodeEffect(SignUpSetting)(setting)), assertTrue)
)

it.effect(
  "admits only named emails after the boundary trims and folds case",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const rule = yield* S.decodeEffect(SignUpSetting)("Ada@Example.com,bo@example.com\n cy@example.com")
    expect(signUpOfferOf(rule)).toBe("invited")
    for (const text of ["ada@example.com", " ADA@EXAMPLE.COM ", "bo@example.com", "cy@example.com"]) {
      const key = yield* S.decodeEffect(SignUpEmail)(text)
      expect(mayCreateAccount(rule, key)).toBe(true)
    }
    for (const text of ["dee@example.com", "ada@example.co"]) {
      const key = yield* S.decodeEffect(SignUpEmail)(text)
      expect(mayCreateAccount(rule, key)).toBe(false)
    }
  })
)

it.effect(
  "normalizes repeated separators, Unicode whitespace and duplicate email case without widening signup",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const rule = yield* S.decodeEffect(SignUpSetting)(" Ada@Example.com,,\tADA@example.com \n Bo@Example.com　")
    const ada = yield* S.decodeEffect(SignUpEmail)("ada@example.com")
    const bo = yield* S.decodeEffect(SignUpEmail)("　BO@EXAMPLE.COM ")
    assertEquals(rule, SignUpInvited.make({ emails: [ada, bo] }))
    expect(mayCreateAccount(rule, bo)).toBe(true)
  })
)

it.prop("generates only normalized admission keys", [Arbitrary.schema(SignUpEmail)], ([key]) => {
  expect(S.is(SignUpEmail)(key)).toBe(true)
})

const setting = new TestSchema.Asserts(SignUpSetting)

it.effect(
  "decodes the setting and encodes the canonical words for each offer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const open = SignUpOpen.make({})
    const closed = SignUpInvited.make({ emails: [] })
    const ada = yield* S.decodeEffect(SignUpEmail)("ada@example.com")
    const bo = yield* S.decodeEffect(SignUpEmail)("bo@example.com")
    const invited = SignUpInvited.make({ emails: [ada, bo] })
    yield* setting.decoding().succeedEffect(" OPEN ", open)
    yield* setting.decoding().succeedEffect("closed", closed)
    const read = yield* S.decodeEffect(SignUpSetting)("Ada@Example.com, ADA@example.com BO@example.com")
    assertEquals(read, invited)
    yield* setting.encoding().succeedEffect(open, "open")
    yield* setting.encoding().succeedEffect(closed, "")
    yield* setting.encoding().succeedEffect(invited, "ada@example.com,bo@example.com")
  })
)

it.effect(
  "an invitation written in upper case or with spaces is read as its key and admits the person it names",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const rule = yield* S.decodeEffect(SignUpInvited)({ kind: "invited", emails: [" Ada@Example.COM "] })
    const typed = yield* S.decodeEffect(SignUpEmail)("ada@example.com")
    assertEquals(rule.emails, [typed])
    expect(mayCreateAccount(rule, typed)).toBe(true)
  })
)

it.effect.prop("encodes every generated sign-up setting", [Arbitrary.schema(SignUpSetting)], ([rule]) =>
  S.encodeEffect(SignUpSetting)(rule).pipe(Effect.asVoid)
)

it.effect(
  "accepts a 254-character invitation and refuses a 255-character invitation",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const email = `${Str.repeat(247)("a")}@b.test`
    const rule = yield* S.decodeEffect(SignUpSetting)(email)
    const key = yield* S.decodeEffect(SignUpEmail)(email)
    assertEquals(rule, SignUpInvited.make({ emails: [key] }))
    const refused = yield* Effect.isFailure(S.decodeEffect(SignUpSetting)(`a${email}`))
    assertTrue(refused)
  })
)
