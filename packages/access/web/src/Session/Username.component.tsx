/**
 * The account setting for claiming a sign-in username.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { readerWording } from "@inventory/client/Reader.atoms"
import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { profileSettingsBook } from "./ProfileSettings.catalog.ts"
import { accountUsername, saveUsername } from "./Username.atoms.ts"

const readUsername = readScalarForm(
  S.Struct({ username: S.RedactedFromValue(S.String).annotateKey({ description: "New sign-in username" }) })
)

function ClaimUsername({ previous }: { readonly previous: O.Option<Redacted.Redacted<string>> }) {
  const say = useAtomValue(readerWording).say(profileSettingsBook)
  const submit = useAtomSet(saveUsername)
  const result = useAtomValue(saveUsername)
  const failure = AsyncResult.isFailure(result) ? Cause.findErrorOption(result.cause) : O.none()
  const unavailable = O.exists(failure, (error) => BetterAuthRefused.is(error) && O.contains(error.status, 409))
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (result.waiting) return
        const value = readUsername(event.currentTarget)
        if (O.isSome(value)) submit({ username: value.value.username, previous })
      }}
    >
      <Field>
        <FieldLabel htmlFor="account-username">{say("Username")}</FieldLabel>
        <Input
          id="account-username"
          name="username"
          className="min-h-11"
          readOnly={result.waiting}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={O.match(previous, { onNone: () => "", onSome: Redacted.value })}
          required
          minLength={3}
          maxLength={30}
          pattern="[A-Za-z0-9_.]{3,30}"
          aria-describedby="username-rules"
        />
        <p id="username-rules" className="text-sm text-muted-foreground">
          {say("UsernameRules")}
        </p>
      </Field>
      {O.isSome(failure) ? (
        <p role="alert" className="text-sm text-destructive">
          {say(unavailable ? "UsernameUnavailable" : "UsernameSaveFailed")}
        </p>
      ) : null}
      {AsyncResult.isSuccess(result) && !result.waiting ? (
        <p role="status" className="text-sm">
          {say("UsernameSaved")}
        </p>
      ) : null}
      <Button type="submit" variant="outline" size="touch" disabled={result.waiting}>
        {say(result.waiting ? "SavingUsername" : "SaveUsername")}
      </Button>
    </form>
  )
}

function CurrentUsername() {
  const say = useAtomValue(readerWording).say(profileSettingsBook)
  const current = useAtomValue(accountUsername)
  const refresh = useAtomRefresh(accountUsername)
  return AsyncResult.match(current, {
    onInitial: () => (
      <p role="status" className="text-sm">
        {say("LoadingUsername")}
      </p>
    ),
    onFailure: () => (
      <div className="grid gap-3">
        <p role="alert" className="text-sm text-destructive">
          {say("UsernameReadFailed")}
        </p>
        <Button variant="outline" size="touch" onClick={refresh}>
          {say("TryAgain")}
        </Button>
      </div>
    ),
    onSuccess: (success) => (
      <ClaimUsername
        key={O.match(success.value, { onNone: () => "", onSome: Redacted.value })}
        previous={success.value}
      />
    )
  })
}

/**
 * Claim or change the account's sign-in username.
 * The form shows the current name from {@link accountUsername} and submits the entry through {@link saveUsername}.
 *
 * @category constructors
 */
export function UsernameSettings() {
  const say = useAtomValue(readerWording).say(profileSettingsBook)
  return (
    <section className="grid gap-3" aria-labelledby="profile-username">
      <div className="grid gap-1">
        <h2 id="profile-username" className="font-semibold">
          {say("UsernameTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{say("UsernameDescription")}</p>
      </div>
      <CurrentUsername />
    </section>
  )
}
