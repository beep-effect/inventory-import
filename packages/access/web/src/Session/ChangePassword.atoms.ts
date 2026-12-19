/**
 * Run the password-change machine ({@link ChangePasswordState.update}) for the current account through
 * {@link accountSettings}.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { accountSettings } from "@beep/better-auth/Client"
import { BetterAuthRefused, FreshSignInNeeded } from "@beep/better-auth/ClientSchema"
import { perKey } from "@beep/browser/PerKey"
import type { Email } from "@beep/schema/Email"

import { withDisplayedAccount } from "./BrowserAccounts.atoms.ts"
import { ChangePasswordProblem } from "./ChangePassword.catalog.ts"
import * as ChangePasswordState from "./ChangePassword.state.ts"
import type { PasswordStrength } from "./PasswordStrength.rules.ts"

const { Message } = ChangePasswordState
const problems = ChangePasswordProblem.cases

const refusals: Readonly<Record<string, ChangePasswordProblem>> = {
  INVALID_PASSWORD: problems.WrongPassword.make({}),
  INVALID_EMAIL_OR_PASSWORD: problems.WrongPassword.make({}),
  CREDENTIAL_ACCOUNT_NOT_FOUND: problems.NoPassword.make({}),
  PASSWORD_TOO_SHORT: problems.BadLength.make({}),
  PASSWORD_TOO_LONG: problems.BadLength.make({}),
  PASSWORD_COMPROMISED: problems.Compromised.make({}),
  OPERATOR_CANNOT_SET_PASSWORD: problems.OperatorRefused.make({})
}

const problemOf = (error: unknown): ChangePasswordProblem => {
  if (FreshSignInNeeded.is(error)) return problems.ConfirmAgain.make({})
  if (!BetterAuthRefused.is(error)) return problems.TryAgain.make({})
  const known = O.flatMap(error.code, (code) => R.get(refusals, code))
  if (O.isSome(known)) return known.value
  return problems.TryAgain.make({})
}

/**
 * {@link perKey} keeps two atoms per account email. Read `state` as {@link ChangePasswordState.State}
 * and write a {@link ChangePasswordState.Message} to it. The `strength` atom holds the
 * {@link PasswordStrength} hint.
 * @category constants
 */
export const changePasswordOf = perKey((account: Email) => {
  // Fresh sign-in refreshes the session before retrying. Settings can briefly unmount during that read.
  const held = Atom.make(ChangePasswordState.initial).pipe(Atom.keepAlive)
  const strength = Atom.make<PasswordStrength>(0)
  const change = Atom.fn(({ currentPassword, newPassword }: ChangePasswordState.Intent, get) =>
    accountSettings.changePassword({ currentPassword, newPassword }).pipe(
      withDisplayedAccount(account),
      Effect.matchCause({
        onSuccess: () => Message.cases.Changed.make({}),
        onFailure: (cause) =>
          Message.cases.Refused.make({
            problem: cause.pipe(
              Cause.findErrorOption,
              O.match({
                onNone: () => problems.TryAgain.make({}),
                onSome: problemOf
              })
            )
          })
      }),
      Effect.tap((message) => Effect.sync(() => get.set(held, ChangePasswordState.update(get(held), message).state))),
      Effect.ensuring(
        Effect.sync(() => {
          Redacted.wipeUnsafe(currentPassword)
          Redacted.wipeUnsafe(newPassword)
        })
      )
    )
  ).pipe(Atom.keepAlive)
  const state: Atom.Writable<ChangePasswordState.State, ChangePasswordState.Message> = Atom.writable(
    (get) => {
      get(change)
      return get(held)
    },
    (ctx, message) => {
      const next = ChangePasswordState.update(ctx.get(held), message)
      ctx.set(held, next.state)
      for (const intent of next.intents) {
        ctx.set(strength, 0)
        ctx.set(change, intent)
      }
    }
  )
  return { state, strength }
})
