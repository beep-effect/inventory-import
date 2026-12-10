/**
 * The signed-in account can display a handoff code. The signed-out browser accepts it through a separate form.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { Button } from "@inventory/ui/components/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@inventory/ui/components/collapsible"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { handoffOpen, redeemHandoff, startHandoff } from "./BrowserHandoff.atoms.ts"

/**
 * The account menu's handoff dialog, which clears the displayed code on close.
 *
 * @category constructors
 */
export function BrowserHandoffDialog() {
  const [open, setOpen] = useAtom(handoffOpen)
  const [issued, start] = useAtom(startHandoff)
  const create = (pending: { readonly waiting: boolean }) => (
    <Button type="button" disabled={pending.waiting} onClick={() => start(undefined)}>
      Create handoff code
    </Button>
  )
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        start(Atom.Reset)
        setOpen(next)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sign in on another browser</DialogTitle>
          <DialogDescription>
            Open this Inventory site in your other browser and choose “Use a handoff code”. Anyone with this code can
            sign in as you until it expires. Signing out here leaves the other browser signed in.
          </DialogDescription>
        </DialogHeader>
        {AsyncResult.match(issued, {
          onInitial: create,
          onFailure: create,
          onSuccess: (success) => (
            <Field>
              <FieldLabel htmlFor="issued-handoff">Your handoff code</FieldLabel>
              <Input
                id="issued-handoff"
                readOnly
                value={Redacted.value(success.value)}
                autoComplete="off"
                spellCheck={false}
              />
              <p className="text-sm text-muted-foreground">Use it once within three minutes.</p>
            </Field>
          )
        })}
        {AsyncResult.isFailure(issued) ? <p role="alert">Could not create a handoff code. Try again.</p> : null}
      </DialogContent>
    </Dialog>
  )
}

/**
 * The receiving browser asks for an explicit sign-in before it redeems the entered code.
 *
 * @category constructors
 */
export function BrowserHandoffSignIn() {
  const submit = useAtomSet(redeemHandoff)
  const result = useAtomValue(redeemHandoff)
  return (
    <Collapsible>
      <CollapsibleTrigger asChild>
        <Button type="button" variant="outline">
          Use a handoff code
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <form
          className="mt-3 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            const code = new FormData(form).get("handoff")
            if (P.isString(code)) {
              form.reset()
              submit(Redacted.make(code))
            }
          }}
        >
          <Field>
            <FieldLabel htmlFor="received-handoff">Code from your signed-in browser</FieldLabel>
            <Input
              id="received-handoff"
              name="handoff"
              type="password"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              minLength={32}
              maxLength={32}
              required
            />
            <p className="text-sm text-muted-foreground">Use a code you created yourself on this Inventory site.</p>
          </Field>
          <Button type="submit" variant="outline" disabled={result.waiting}>
            Sign in with handoff code
          </Button>
          {AsyncResult.isFailure(result) ? (
            <p role="alert">Could not sign in with that code. Create a new one in your signed-in browser.</p>
          ) : null}
        </form>
      </CollapsibleContent>
    </Collapsible>
  )
}
