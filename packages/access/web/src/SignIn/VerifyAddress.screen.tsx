/**
 * Enter a code to verify an email address.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/email-otp/verify-email-otp.tsx

import { CodeStep } from "./CodeStep.component.tsx"
import { CodePurpose } from "./values/CodePurpose.value.ts"

type VerifyAddressProps = { readonly primary: boolean }

/**
 * Use {@link CodeStep} with the VerifyAddress case of {@link CodePurpose} to request and enter a verification
 * code.
 *
 * @category constructors
 */
export function VerifyAddress({ primary }: VerifyAddressProps) {
  return <CodeStep purpose={CodePurpose.Enum.VerifyAddress} primary={primary} />
}
