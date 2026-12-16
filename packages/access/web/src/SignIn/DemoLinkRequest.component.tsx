/**
 * The quiet action for requesting a fresh demo sign-in link.
 *
 * @packageDocumentation
 */

import { useAtom } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"

import { DemoMailbox } from "@inventory/access-contract/Session/values/DemoMailbox.value"
import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { controlParts } from "@inventory/ui/components/ControlParts.data"
import { Button } from "@inventory/ui/components/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@inventory/ui/components/dialog"

import { askForDemoLink } from "./DemoLinkRequest.atoms.ts"

const readMailbox = readScalarForm(DemoMailbox)

function RequestForm() {
  const id = React.useId()
  const [invalid, setInvalid] = React.useState(false)
  const [result, send] = useAtom(askForDemoLink)

  if (AsyncResult.isSuccess(result))
    return (
      <>
        <p role="status">If that address can sign in with a link, we'll send one. Check your email.</p>
        <DialogClose render={<Button variant="outline" />}>Done</DialogClose>
      </>
    )
  return (
    <form
      method="post"
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (result.waiting) return
        const mailbox = readMailbox(event.currentTarget)
        setInvalid(O.isNone(mailbox))
        if (O.isSome(mailbox)) {
          event.currentTarget.reset()
          send(mailbox.value)
        }
      }}
    >
      <div className="grid gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          Email address
        </label>
        {/* Keep the address in a native input, outside the kit's agent and value bindings. */}
        <input
          id={id}
          className={controlParts.Input.className}
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          aria-invalid={invalid}
          aria-describedby={invalid ? id + "-error" : undefined}
        />
        {invalid ? (
          <p id={id + "-error"} role="alert">
            Enter a valid email address.
          </p>
        ) : null}
      </div>
      {AsyncResult.isFailure(result) ? (
        <p role="alert">We couldn't accept the request. Wait a moment and try again.</p>
      ) : null}
      <Button
        type="submit"
        focusableWhenDisabled
        disabled={result.waiting}
        data-agent-confirm="Requests a one-time sign-in link by email"
      >
        {result.waiting ? "Requesting link…" : "Send sign-in link"}
      </Button>
    </form>
  )
}

/**
 * Request a link without exposing whether an address belongs to an invited account.
 *
 * @category constructors
 */
export default function DemoLinkRequest() {
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="quiet" size="sm" />}>Email me a sign-in link</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Email me a sign-in link</DialogTitle>
          <DialogDescription>Use the email address where you received your invitation.</DialogDescription>
        </DialogHeader>
        <RequestForm />
      </DialogContent>
    </Dialog>
  )
}
