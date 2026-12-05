/**
 * The account setting for claiming a sign-in username.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { Button } from "@inventory/ui/components/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { accountUsername, saveUsername, usernameSettingsOpen } from "./Username.atoms.ts"

function ClaimUsername({ previous }: { readonly previous: O.Option<Redacted.Redacted<string>> }) {
  const submit = useAtomSet(saveUsername)
  const result = useAtomValue(saveUsername)
  const failure = AsyncResult.isFailure(result) ? Cause.findErrorOption(result.cause) : O.none()
  const unavailable = O.exists(failure, (error) => S.is(BetterAuthRefused)(error) && O.contains(error.status, 409))
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const value = new FormData(event.currentTarget).get("username")
        if (P.isString(value)) submit({ username: Redacted.make(value), previous })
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
  if (AsyncResult.isFailure(current))
    return (
      <div role="alert">
        Could not read your username.{" "}
        <Button variant="outline" onClick={refresh}>
          Try again
        </Button>
      </div>
    )
  if (!AsyncResult.isSuccess(current)) return <p role="status">Loading username…</p>
  return (
    <ClaimUsername
      key={O.match(current.value, { onNone: () => "", onSome: Redacted.value })}
      previous={current.value}
    />
  )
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
