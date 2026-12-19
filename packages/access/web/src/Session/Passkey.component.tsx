/**
 * Sign in using a passkey or manage the current account's registered passkeys.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/passkey/passkeys.tsx

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { readerWording } from "@inventory/client/Reader.atoms"
import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { signInLabels } from "../SignIn/SignInWords.atoms.ts"
import { passkeySettingsOf, signInWithPasskey } from "./Passkey.atoms.ts"
import { PasskeyAction, passkeyActionBook, passkeyBook } from "./Passkey.catalog.ts"

const readPasskey = readScalarForm(
  S.Struct({ name: S.String.annotateKey({ description: "Display name for the passkey" }) })
)

type MemberSettings = ReturnType<typeof passkeySettingsOf>

type PasskeySignInProps = { readonly features: O.Option<SignInFeatures> }

/**
 * Offer passkey sign-in where the server registered this site's HTTPS origin and {@link SignInFeatures} enables
 * passkeys.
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
  const words = useAtomValue(readerWording)
  const say = words.say(passkeyBook)
  const keys = useAtomValue(settings.list)
  const refresh = useAtomRefresh(settings.list)
  const [result, remove] = useAtom(settings.remove)
  return AsyncResult.match(keys, {
    onInitial: () => (
      <p role="status" className="text-sm">
        {say("Loading")}
      </p>
    ),
    onFailure: () => (
      <div className="grid gap-3">
        <p role="alert" className="text-sm text-destructive">
          {say("ReadFailed")}
        </p>
        <Button variant="outline" size="touch" onClick={refresh}>
          {say("TryAgain")}
        </Button>
      </div>
    ),
    onSuccess: (success) => (
      <>
        {A.isReadonlyArrayEmpty(success.value) ? (
          <p className="text-sm text-muted-foreground">{say("Empty")}</p>
        ) : (
          <ul className="grid divide-y border-y">
            {A.map(success.value, (key) => {
              const name = O.isSome(key.name) ? key.name.value : say("Unnamed")
              return (
                <li key={key.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="min-w-0 wrap-anywhere">{name}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="touch"
                    disabled={result.waiting}
                    onClick={() => remove(key.id)}
                    aria-label={words.say(PasskeyAction.cases.Remove.make({ name }), passkeyActionBook)}
                  >
                    {say("Remove")}
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
        {AsyncResult.isFailure(result) ? (
          <p role="alert" className="text-sm text-destructive">
            {say("RemoveFailed")}
          </p>
        ) : null}
      </>
    )
  })
}

function AddPasskey({ settings }: { readonly settings: MemberSettings }) {
  const say = useAtomValue(readerWording).say(passkeyBook)
  const [result, add] = useAtom(settings.add)
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (result.waiting) return
        const value = readPasskey(event.currentTarget)
        if (O.isSome(value)) add(value.value.name)
      }}
    >
      <Field>
        <FieldLabel htmlFor="new-passkey-name">{say("Name")}</FieldLabel>
        <Input
          id="new-passkey-name"
          name="name"
          className="min-h-11"
          readOnly={result.waiting}
          required
          maxLength={100}
        />
      </Field>
      {AsyncResult.isFailure(result) ? (
        <p role="alert" className="text-sm text-destructive">
          {say("AddFailed")}
        </p>
      ) : null}
      <Button type="submit" variant="outline" size="touch" disabled={result.waiting}>
        {say(result.waiting ? "Adding" : "Add")}
      </Button>
    </form>
  )
}

type PasskeySettingsProps = { readonly member: string }

/**
 * Manage passkeys registered to the signed-in member on this site. {@link passkeySettingsOf} supplies the member's
 * list, add and remove actions.
 *
 * @category constructors
 */
export function PasskeySettings({ member }: PasskeySettingsProps) {
  const say = useAtomValue(readerWording).say(passkeyBook)
  const settings = passkeySettingsOf(member)
  return (
    <section className="grid gap-4" aria-labelledby="security-passkeys">
      <div className="grid gap-1">
        <h2 id="security-passkeys" className="font-semibold">
          {say("Title")}
        </h2>
        <p className="text-sm text-muted-foreground">{say("Description")}</p>
      </div>
      <RegisteredPasskeys settings={settings} />
      <AddPasskey settings={settings} />
    </section>
  )
}
