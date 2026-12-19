/**
 * The quiet action for requesting a fresh demo sign-in link.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"

import { DemoMailbox } from "@inventory/access-contract/Session/values/DemoMailbox.value"
import { readerWording } from "@inventory/client/Reader.atoms"
import { readScalarForm } from "@inventory/form/ScalarForm.browser"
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
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { DemoMailScope } from "./DemoLinkRequest.atoms.ts"
import { demoLinkBook } from "./DemoLinkRequest.catalog.ts"

const readMailbox = readScalarForm(DemoMailbox)

function RequestForm() {
  const say = useAtomValue(readerWording).say(demoLinkBook)
  const id = React.useId()
  const form = useAtomValue(DemoMailScope.use())
  const [invalid, setInvalid] = useAtom(form.invalid)
  const [result, send] = useAtom(form.ask)

  if (AsyncResult.isSuccess(result))
    return (
      <>
        <p role="status">{say("DemoSent")}</p>
        <DialogClose render={<Button variant="outline" size="touch" />}>{say("DemoDone")}</DialogClose>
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
      <Field data-agent-secret>
        <FieldLabel htmlFor={id}>{say("DemoAddress")}</FieldLabel>
        <Input
          id={id}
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
            {say("DemoInvalid")}
          </p>
        ) : null}
      </Field>
      {AsyncResult.isFailure(result) ? <p role="alert">{say("DemoFailed")}</p> : null}
      <Button
        type="submit"
        size="touch"
        className="h-auto min-h-11 whitespace-normal"
        focusableWhenDisabled
        disabled={result.waiting}
        data-agent-confirm="Requests a one-time sign-in link by email"
      >
        {result.waiting ? say("DemoPending") : say("DemoSend")}
      </Button>
      <DialogClose render={<Button type="button" variant="outline" size="touch" />}>{say("DemoCancel")}</DialogClose>
    </form>
  )
}

/**
 * Request a link without exposing whether an address belongs to an invited account. {@link demoLinkBook} supplies
 * the form's wording.
 *
 * @category constructors
 */
export function DemoLinkRequest() {
  const say = useAtomValue(readerWording).say(demoLinkBook)
  return (
    <Dialog>
      <DialogTrigger
        render={<Button type="button" variant="quiet" size="touch" className="h-auto min-h-11 whitespace-normal" />}
      >
        {say("DemoLink")}
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="[&_input]:min-h-11">
        <DialogHeader>
          <DialogTitle>{say("DemoLink")}</DialogTitle>
          <DialogDescription>{say("DemoInstructions")}</DialogDescription>
        </DialogHeader>
        <DemoMailScope.Provider>
          <RequestForm />
        </DemoMailScope.Provider>
      </DialogContent>
    </Dialog>
  )
}
