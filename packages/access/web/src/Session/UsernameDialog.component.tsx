/**
 * The account setting for claiming a sign-in username.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { accountUsername, saveUsername, usernameSettingsOpen } from "./Username.atoms.ts"

const readUsername = readScalarForm(
  S.Struct({ username: S.RedactedFromValue(S.String).annotateKey({ description: "New sign-in username" }) })
)

function ClaimUsername({ previous }: { readonly previous: O.Option<Redacted.Redacted<string>> }) {
  const submit = useAtomSet(saveUsername)
  const result = useAtomValue(saveUsername)
  const failure = AsyncResult.isFailure(result) ? Cause.findErrorOption(result.cause) : O.none()
  const unavailable = O.exists(failure, (error) => BetterAuthRefused.is(error) && O.contains(error.status, 409))
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const value = readUsername(event.currentTarget)
        if (O.isSome(value)) submit({ username: value.value.username, previous })
      }}
    >
      <Field>
        <FieldLabel htmlFor="account-username">Username</FieldLabel>
        <Input
          id="account-username"
          name="username"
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
          Use 3–30 letters, digits, periods or underscores. Uppercase and lowercase count as the same name.
        </p>
      </Field>
      {O.isSome(failure) ? (
        <p role="alert">
          {unavailable ? "That username is unavailable. Choose another." : "Could not save the username. Try again."}
        </p>
      ) : null}
      {AsyncResult.isSuccess(result) && !result.waiting ? <p role="status">Username saved.</p> : null}
      <Button type="submit" disabled={result.waiting}>
        Save username
      </Button>
    </form>
  )
}

function UsernameSetting() {
  const current = useAtomValue(accountUsername)
  const refresh = useAtomRefresh(accountUsername)
  return AsyncResult.match(current, {
    onInitial: () => <p role="status">Loading username…</p>,
    onFailure: () => (
      <div role="alert">
        Could not read your username.{" "}
        <Button variant="outline" onClick={refresh}>
          Try again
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
 * Open the signed-in member's username setting from the account menu.
 *
 * @category constructors
 */
export function UsernameDialog() {
  const [open, setOpen] = useAtom(usernameSettingsOpen)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sign-in username</DialogTitle>
          <DialogDescription>
            Use a username with your existing password. When you change it, another member can claim the old name.
          </DialogDescription>
        </DialogHeader>
        {open ? <UsernameSetting /> : null}
      </DialogContent>
    </Dialog>
  )
}
