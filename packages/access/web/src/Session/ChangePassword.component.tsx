/**
 * Change the signed-in account's password on the Security section of settings with {@link ChangePassword}.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/settings/security/change-password.tsx#L232-L528

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import type { Email } from "@beep/schema/Email"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { shortestPassword } from "../SignIn/SignIn.form.ts"
import { changePasswordOf } from "./ChangePassword.atoms.ts"
import { ChangePasswordCopy, changePasswordBook } from "./ChangePassword.catalog.ts"
import { longestPassword, readChangePassword } from "./ChangePassword.form.ts"
import * as ChangePasswordState from "./ChangePassword.state.ts"
import { PasswordStrength } from "./PasswordStrength.component.tsx"
import { passwordStrength } from "./PasswordStrength.rules.ts"
import { sessionView } from "./Session.atoms.ts"

const copy = ChangePasswordCopy.cases
const { Message, State } = ChangePasswordState

interface ChangePasswordFormProps {
  readonly account: Email
}

function ChangePasswordForm({ account }: ChangePasswordFormProps) {
  const settings = changePasswordOf(account)
  const [state, tell] = useAtom(settings.state)
  const [strength, setStrength] = useAtom(settings.strength)
  const say = useAtomValue(readerWording).say(changePasswordBook)
  const changing = State.guards.Changing(state)
  return (
    <section aria-labelledby="change-password-title" className="grid gap-3">
      <h3 id="change-password-title" className="font-medium">
        {say(copy.Title.make({}))}
      </h3>
      <form
        method="post"
        className="grid max-w-md gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (changing) return
          const form = event.currentTarget
          O.map(readChangePassword(form), (passwords) => {
            form.reset()
            tell(Message.cases.Submitted.make(passwords))
          })
        }}
      >
        <Field>
          <FieldLabel htmlFor="change-current-password">{say(copy.CurrentPassword.make({}))}</FieldLabel>
          <Input
            id="change-current-password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            className="min-h-11"
            readOnly={changing}
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="change-new-password">{say(copy.NewPassword.make({}))}</FieldLabel>
          <Input
            id="change-new-password"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            className="min-h-11"
            aria-describedby="change-password-length change-password-strength"
            minLength={shortestPassword}
            maxLength={longestPassword}
            readOnly={changing}
            required
            onChange={(event) => setStrength(passwordStrength(Redacted.make(event.currentTarget.value)))}
          />
          <p id="change-password-length" className="text-sm text-muted-foreground">
            {say(copy.Length.make({}))}
          </p>
          <PasswordStrength id="change-password-strength" strength={strength} />
        </Field>
        {State.guards.Refused(state) ? (
          <p role="alert" className="text-sm text-destructive">
            {say(state.problem)}
          </p>
        ) : null}
        <p role="status" className="text-sm">
          {State.guards.Changed(state) ? say(copy.Changed.make({})) : null}
        </p>
        <Button type="submit" variant="outline" className="min-h-11 justify-self-start" disabled={changing}>
          {changing ? say(copy.Changing.make({})) : say(copy.Submit.make({}))}
        </Button>
      </form>
    </section>
  )
}

/** Open the inline password form for the account identified by {@link sessionView}.
 * @category constructors
 */
export function ChangePassword() {
  const { email } = useAtomValue(sessionView)
  return O.match(email, {
    onNone: () => null,
    onSome: (account) => <ChangePasswordForm key={Redacted.value(account)} account={account} />
  })
}
