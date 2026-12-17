/**
 * Reset a password with a code sent to the account's address.
 *
 * @packageDocumentation
 */

import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { emailCodeWords } from "../Access/AuthWords.data.ts"
import { CodeStep } from "./CodeStep.component.tsx"
import { shortestPassword } from "./SignIn.form.ts"
import { CodePurpose } from "./values/CodePurpose.value.ts"

/**
 * Ask for a reset code, then set a new password with it: the sign-in page's own view, so its button is the filled one.
 *
 * @category constructors
 */
export function ResetPassword() {
  return (
    <CodeStep
      purpose={CodePurpose.Enum.ResetPassword}
      primary
      second={
        <Field>
          <FieldLabel htmlFor="reset-password">{emailCodeWords.resetPassword}</FieldLabel>
          <Input
            id="reset-password"
            name="second"
            type="password"
            autoComplete="new-password"
            required
            minLength={shortestPassword}
          />
        </Field>
      }
    />
  )
}
