/**
 * The prompt over the page that asks a signed-in person to prove it is still them, with the ways the account has: its
 * password or a passkey. The page and what was typed on it stay as they were.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { freshSignInWords } from "../Access/AuthWords.data.ts"
import { freshSignIn } from "./FreshSignIn.atoms.ts"
import * as FreshSignInState from "./FreshSignIn.state.ts"
import { FreshWay } from "./values/FreshWay.value.ts"

const readPassword = readScalarForm(
  S.Struct({ password: S.RedactedFromValue(S.String).annotateKey({ description: "The account's password" }) })
)

/**
 * The fresh sign-in prompt, mounted once on a signed-in page; it opens only when the server asks.
 *
 * **Details**
 *
 * decision: 2026-12-16-a-fresh-sign-in-is-asked-in-place
 *
 * @category constructors
 */
export function FreshSignInDialog() {
  const state = useAtomValue(freshSignIn)
  const tell = useAtomSet(freshSignIn)
  const open = !FreshSignInState.State.guards.Closed(state)
  const way = FreshSignInState.State.match(state, {
    Closed: () => FreshWay.Enum.Password,
    Asking: (asking) => asking.way,
    Checking: (checking) => checking.way
  })
  const waiting = FreshSignInState.State.guards.Checking(state)
  const problem = FreshSignInState.State.guards.Asking(state) ? state.problem : O.none()
  const passkey = FreshWay.is.Passkey(way)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? undefined : tell(FreshSignInState.Message.cases.Closed.make({})))}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{freshSignInWords.title}</DialogTitle>
          <DialogDescription>{freshSignInWords.line}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (passkey) return tell(FreshSignInState.Message.cases.PasskeyChosen.make({}))
            const form = event.currentTarget
            O.map(readPassword(form), ({ password }) => {
              form.reset()
              tell(FreshSignInState.Message.cases.PasswordGiven.make({ password }))
            })
          }}
        >
          {passkey ? (
            <p className="text-sm">{freshSignInWords.passkeyLine}</p>
          ) : (
            <Field>
              <FieldLabel htmlFor="fresh-password">{freshSignInWords.password}</FieldLabel>
              <Input
                id="fresh-password"
                name="password"
                type="password"
                autoComplete="current-password"
                autoFocus
                required
              />
            </Field>
          )}
          {O.match(problem, {
            onNone: () => null,
            onSome: (sentence) => (
              <p role="alert" className="text-sm text-destructive">
                {sentence}
              </p>
            )
          })}
          <Button
            type="button"
            variant="ghost"
            disabled={waiting}
            onClick={() =>
              tell(
                FreshSignInState.Message.cases.WayChosen.make({
                  way: passkey ? FreshWay.Enum.Password : FreshWay.Enum.Passkey
                })
              )
            }
          >
            {passkey ? freshSignInWords.usePassword : freshSignInWords.usePasskey}
          </Button>
          <Button type="submit" disabled={waiting}>
            {freshSignInWords.confirm}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
