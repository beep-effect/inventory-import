/**
 * Sign in using a passkey or manage the current account's registered passkeys.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { signInLabels } from "../SignIn/SignInWords.atoms.ts"
import { passkeySettingsOf, passkeysOpen, signInWithPasskey } from "./Passkey.atoms.ts"

const readPasskey = readScalarForm(
  S.Struct({ name: S.String.annotateKey({ description: "Display name for the passkey" }) })
)

type MemberSettings = ReturnType<typeof passkeySettingsOf>

type PasskeySignInProps = { readonly features: O.Option<SignInFeatures> }

/**
 * Offer passkey sign-in where the server registered this site's HTTPS origin.
 *
 * @category constructors
 */
export function PasskeySignIn({ features }: PasskeySignInProps) {
  const say = useAtomValue(signInLabels)
  const [result, signIn] = useAtom(signInWithPasskey)
  if (!O.exists(features, (site) => O.contains(site.passkey, true))) return null
  return (
    <div>
      <Button
        type="button"
        variant="outline"
        size="touch"
        className="w-full"
        disabled={result.waiting}
        onClick={() => signIn()}
      >
        {say("Passkey")}
      </Button>
      {AsyncResult.isFailure(result) ? (
        <p role="alert" className="mt-2 text-sm">
          {say("PasskeyFailed")}
        </p>
      ) : null}
    </div>
  )
}

function RegisteredPasskeys({ settings }: { readonly settings: MemberSettings }) {
  const keys = useAtomValue(settings.list)
  const refresh = useAtomRefresh(settings.list)
  const [result, remove] = useAtom(settings.remove)
  return AsyncResult.match(keys, {
    onInitial: () => <p role="status">Loading passkeys…</p>,
    onFailure: () => (
      <p role="alert">
        Could not load your passkeys.{" "}
        <Button variant="outline" onClick={refresh}>
          Try again
        </Button>
      </p>
    ),
    onSuccess: (success) => (
      <>
        {A.isReadonlyArrayEmpty(success.value) ? (
          <p>No passkeys registered.</p>
        ) : (
          <ul>
            {A.map(success.value, (key) => (
              <li key={key.id} className="flex items-center justify-between gap-2">
                <span>{O.isSome(key.name) ? key.name.value : "Passkey"}</span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={result.waiting}
                  onClick={() => remove(key.id)}
                  aria-label={O.match(key.name, {
                    onNone: () => "Remove passkey",
                    onSome: (name) => `Remove ${name}`
                  })}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        {AsyncResult.isFailure(result) ? <p role="alert">Could not remove that passkey. Try again.</p> : null}
      </>
    )
  })
}

function AddPasskey({ settings }: { readonly settings: MemberSettings }) {
  const [result, add] = useAtom(settings.add)
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const value = readPasskey(event.currentTarget)
        if (O.isSome(value)) add(value.value.name)
      }}
    >
      <Field>
        <FieldLabel htmlFor="new-passkey-name">Passkey name</FieldLabel>
        <Input id="new-passkey-name" name="name" required maxLength={100} />
      </Field>
      {AsyncResult.isFailure(result) ? <p role="alert">Could not add the passkey. Sign in again and retry.</p> : null}
      <Button type="submit" disabled={result.waiting}>
        Add passkey
      </Button>
    </form>
  )
}

type PasskeySettingsProps = { readonly member: string }

/**
 * Manage passkeys registered to the signed-in member on this site.
 *
 * @category constructors
 */
export function PasskeySettings({ member }: PasskeySettingsProps) {
  const [open, setOpen] = useAtom(passkeysOpen)
  const settings = passkeySettingsOf(member)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-md:[&_[data-slot=dialog-close]]:min-w-11 max-md:[&_button]:min-h-11 max-md:[&_input]:min-h-11">
        <DialogHeader>
          <DialogTitle>Passkeys</DialogTitle>
          <DialogDescription>Use your device or security key to sign in to this Inventory site.</DialogDescription>
        </DialogHeader>
        {open ? (
          <>
            <RegisteredPasskeys settings={settings} />
            <AddPasskey settings={settings} />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
