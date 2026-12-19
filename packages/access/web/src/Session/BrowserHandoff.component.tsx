/**
 * The signed-in account can display a handoff code with {@link BrowserHandoff}. The signed-out browser accepts it
 * through {@link BrowserHandoffSignIn}.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { signInLabels } from "../SignIn/SignInWords.atoms.ts"
import { copyHandoff, readHandoff, redeemHandoff, startHandoff } from "./BrowserHandoff.atoms.ts"
import { settingsBook } from "./Settings.catalog.ts"

/**
 * Issue and copy a single-use code from the Sessions section. {@link startHandoff} issues the code and {@link copyHandoff} copies it for use in {@link BrowserHandoffSignIn}.
 *
 * @category constructors
 */
export function BrowserHandoff() {
  const say = useAtomValue(readerWording).say(settingsBook)
  const [issued, start] = useAtom(startHandoff)
  const [copied, copy] = useAtom(copyHandoff)
  return (
    <section className="grid gap-3">
      <h2 className="font-semibold">{say("Handoff")}</h2>
      <p className="text-sm text-muted-foreground">{say("HandoffHelp")}</p>
      {AsyncResult.isSuccess(issued) ? (
        <Field>
          <FieldLabel htmlFor="issued-handoff">{say("Token")}</FieldLabel>
          <Input
            id="issued-handoff"
            className="h-11"
            readOnly
            value={Redacted.value(issued.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <p className="text-sm text-muted-foreground">{say("Once")}</p>
          <Button
            type="button"
            size="touch"
            variant="outline"
            disabled={copied.waiting}
            onClick={() => copy(issued.value)}
          >
            {say(AsyncResult.isSuccess(copied) ? "Copied" : "Copy")}
          </Button>
          {AsyncResult.isFailure(copied) ? <p role="alert">{say("CopyFailed")}</p> : null}
        </Field>
      ) : null}
      <Button
        type="button"
        size="touch"
        disabled={issued.waiting}
        onClick={() => {
          copy(Atom.Reset)
          start(undefined)
        }}
      >
        {say("Issue")}
      </Button>
      {AsyncResult.isFailure(issued) ? <p role="alert">{say("IssueFailed")}</p> : null}
    </section>
  )
}

/**
 * The receiving browser asks for an explicit sign-in. When the user submits the code issued by
 * {@link BrowserHandoff} in the signed-in browser, {@link readHandoff} checks it before the form
 * passes its token to {@link redeemHandoff}. “Use a handoff code” opens this view on the
 * sign-in page. Signing in is the only action here, so its button is the filled one.
 *
 * @category constructors
 */
export function BrowserHandoffSignIn() {
  const say = useAtomValue(signInLabels)
  const submit = useAtomSet(redeemHandoff)
  const result = useAtomValue(redeemHandoff)
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const code = readHandoff(form)
        if (O.isSome(code)) {
          form.reset()
          submit(code.value.token)
        }
      }}
    >
      <Field>
        <FieldLabel htmlFor="received-handoff">{say("Receive")}</FieldLabel>
        <Input
          id="received-handoff"
          className="h-11"
          name="token"
          type="password"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          minLength={32}
          maxLength={32}
          required
        />
        <p className="text-sm text-muted-foreground">{say("OwnCode")}</p>
      </Field>
      <Button type="submit" size="touch" disabled={result.waiting}>
        {say("SubmitCode")}
      </Button>
      {AsyncResult.isFailure(result) ? <p role="alert">{say("InvalidCode")}</p> : null}
    </form>
  )
}
