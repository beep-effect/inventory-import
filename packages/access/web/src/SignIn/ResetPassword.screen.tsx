/**
 * Reset a password with a code sent to the account's address.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/reset-password.tsx

import { useAtomValue } from "@effect/atom-react"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { codeStepWaitingOf } from "./CodeStep.atoms.ts"
import { codeStepBook } from "./CodeStep.catalog.ts"
import { CodeStep } from "./CodeStep.component.tsx"
import { shortestPassword } from "./SignIn.form.ts"
import { CodePurpose } from "./values/CodePurpose.value.ts"

/**
 * Use {@link CodeStep} to ask for a reset code, then set a new password with it: the sign-in page's own view, so
 * its button is the filled one.
 *
 * @category constructors
 */
export function ResetPassword() {
  const words = useAtomValue(readerWording)
  const waiting = useAtomValue(codeStepWaitingOf(CodePurpose.Enum.ResetPassword))
  return (
    <CodeStep
      purpose={CodePurpose.Enum.ResetPassword}
      primary
      second={
        <Field>
          <FieldLabel htmlFor="reset-password">{words.say("NewPassword", codeStepBook)}</FieldLabel>
          <Input
            id="reset-password"
            name="second"
            type="password"
            className="min-h-11"
            autoComplete="new-password"
            required
            readOnly={waiting}
            minLength={shortestPassword}
          />
        </Field>
      }
    />
  )
}
