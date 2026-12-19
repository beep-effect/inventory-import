/**
 * Verify the account's current email address within Profile.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/email-otp/verify-email-otp.tsx

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as Eq from "effect/Equal"
import type * as Redacted from "effect/Redacted"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { codeStepOf } from "../SignIn/CodeStep.atoms.ts"
import { codeStepBook } from "../SignIn/CodeStep.catalog.ts"
import { CodeStep } from "../SignIn/CodeStep.component.tsx"
import * as CodeStepState from "../SignIn/CodeStep.state.ts"
import { CodePurpose } from "../SignIn/values/CodePurpose.value.ts"
import { profileSettingsBook } from "./ProfileSettings.catalog.ts"

const purpose = CodePurpose.Enum.VerifyAddress

type ProfileVerifyAddressProps = { readonly email: Redacted.Redacted<string> }

/**
 * Use {@link CodeStep} to send the verification code to the address shown in Profile.
 * {@link codeStepOf} shares the step by {@link CodePurpose}. If it holds a different address,
 * Start over sends {@link CodeStepState.Message.Back} to return to {@link CodeStepState.State.Asking}.
 *
 * @category constructors
 */
export function ProfileVerifyAddress({ email }: ProfileVerifyAddressProps) {
  const words = useAtomValue(readerWording)
  const [state, tell] = useAtom(codeStepOf(purpose))
  const sameAddress = CodeStepState.State.guards.Asking(state) || Eq.equals(state.address, email)
  return (
    <section className="grid gap-3" aria-labelledby="profile-verify-email">
      <div className="grid gap-1">
        <h3 id="profile-verify-email" className="font-medium">
          {words.say("VerifyTitle", codeStepBook)}
        </h3>
        <p className="text-sm text-muted-foreground">{words.say("VerifyDescription", codeStepBook)}</p>
      </div>
      {sameAddress ? (
        <CodeStep purpose={purpose} address={email} />
      ) : (
        <Button
          variant="outline"
          size="touch"
          disabled={CodeStepState.State.isAnyOf(["Sending", "Checking"])(state)}
          onClick={() => tell(CodeStepState.Message.cases.Back.make({}))}
        >
          {words.say("StartOver", profileSettingsBook)}
        </Button>
      )}
    </section>
  )
}
