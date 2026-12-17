/**
 * Enter a code to verify an email address.
 *
 * @packageDocumentation
 */

import { CodeStep } from "./CodeStep.component.tsx"
import { CodePurpose } from "./values/CodePurpose.value.ts"

type VerifyAddressProps = { readonly primary: boolean }

/**
 * Ask for a verification code, then enter it.
 *
 * @category constructors
 */
export function VerifyAddress({ primary }: VerifyAddressProps) {
  return <CodeStep purpose={CodePurpose.Enum.VerifyAddress} primary={primary} />
}
