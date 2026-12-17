/**
 * Ask for and redeem an email sign-in code on a site configured for delivery.
 *
 * @packageDocumentation
 */

import { CodeStep } from "./CodeStep.component.tsx"
import { CodePurpose } from "./values/CodePurpose.value.ts"

/**
 * The sign-in page's email-code view, where it is the only action, so its button is the filled one.
 *
 * @category constructors
 */
export function EmailCodeSignIn() {
  return <CodeStep purpose={CodePurpose.Enum.SignIn} primary />
}
