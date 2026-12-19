/**
 * Ask for and redeem an email sign-in code on a site configured for delivery.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/email-otp/email-otp.tsx

import { CodeStep } from "./CodeStep.component.tsx"
import { CodePurpose } from "./values/CodePurpose.value.ts"

/**
 * The sign-in page's email-code view, where {@link CodeStep} is the only action, so its button is the filled one.
 *
 * @category constructors
 */
export function EmailCodeSignIn() {
  return <CodeStep purpose={CodePurpose.Enum.SignIn} primary />
}
