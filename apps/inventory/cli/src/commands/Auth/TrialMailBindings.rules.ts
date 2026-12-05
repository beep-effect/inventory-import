/**
 * Compare deployed Worker bindings with the mail configuration selected for the authentication trial.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import type * as Workers from "@distilled.cloud/cloudflare/workers"

type Bindings = Workers.ScriptsScriptAndVersionSettingsGetResponseBindingsList
type Binding = Bindings[number]

const isResendBinding = (binding: Binding) => binding.name === "AUTH_RESEND_KEY" || binding.name === "AUTH_RESEND_TO"

const isMailBinding = (binding: Binding) =>
  binding.type === "send_email" ||
  binding.name === "AUTH_EMAIL" ||
  binding.name === "AUTH_EMAIL_FROM" ||
  isResendBinding(binding)

/** The real-inbox trial restricts the site to the selected sender and recipient. */
const hasTrialSender = ({
  bindings,
  hostname,
  mailbox
}: {
  readonly bindings: Bindings
  readonly hostname: string
  readonly mailbox: Redacted.Redacted<string>
}) =>
  A.some(
    bindings,
    (binding) =>
      binding.type === "send_email" &&
      binding.name === "AUTH_EMAIL" &&
      binding.destinationAddress === Redacted.value(mailbox) &&
      binding.allowedSenderAddresses?.length === 1 &&
      binding.allowedSenderAddresses[0] === `noreply@mail.${hostname}`
  )

const hasResendSender: {
  (from: Redacted.Redacted<string>): (bindings: Bindings) => boolean
  (bindings: Bindings, from: Redacted.Redacted<string>): boolean
} = dual(2, (bindings: Bindings, from: Redacted.Redacted<string>): boolean => {
  const siteSecret = (name: string) => A.some(bindings, (b) => b.type === "secret_text" && b.name === name)
  return (
    siteSecret("AUTH_RESEND_TO") &&
    siteSecret("AUTH_RESEND_KEY") &&
    A.some(
      bindings,
      (b) => b.type === "plain_text" && b.name === "AUTH_EMAIL_FROM" && b.text === Redacted.value(from)
    ) &&
    !A.some(bindings, (b) => b.type === "send_email" || b.name === "AUTH_EMAIL")
  )
})

/**
 * Reports the first mail or directory binding that would make preparation unsafe. Cloudflare exposes the
 * names and types of secret bindings; the inbox trial verifies the recipient by redeeming the delivered code.
 *
 * @example
 * const problem = trialMailProblem({
 *   siteBindings: [{ type: "plain_text", name: "AUTH_TRIAL_ACCESS_ONLY", text: "true" }],
 *   modelBindings: [], accessOnly: true, hostname: "trial.example.test",
 *   mailbox: Redacted.make("fixture@example.test"), resendFrom: O.none()
 * })
 * O.isNone(problem) // true
 *
 * @category rules
 */
export const trialMailProblem = ({
  siteBindings,
  modelBindings,
  accessOnly,
  hostname,
  mailbox,
  resendFrom
}: {
  readonly siteBindings: Bindings
  readonly modelBindings: Bindings
  readonly accessOnly: boolean
  readonly hostname: string
  readonly mailbox: Redacted.Redacted<string>
  readonly resendFrom: O.Option<Redacted.Redacted<string>>
}): O.Option<string> => {
  if (A.some(modelBindings, (b) => isMailBinding(b) || b.name === "AUTH_SCIM_TOKEN"))
    return O.some("The private model has a site-only mail or SCIM binding.")
  const passwordOnly = A.some(
    siteBindings,
    (b) => b.type === "plain_text" && b.name === "AUTH_TRIAL_ACCESS_ONLY" && b.text === "true"
  )
  if (passwordOnly !== accessOnly) return O.some("The trial's password-only marker differs from the expected mode.")
  if (accessOnly)
    return A.some(siteBindings, isMailBinding) ? O.some("The access trial must have email disabled.") : O.none()
  if (O.isSome(resendFrom))
    return hasResendSender(siteBindings, resendFrom.value)
      ? O.none()
      : O.some("The Resend trial requires its site-only credential, recipient and expected sender.")
  return hasTrialSender({ bindings: siteBindings, hostname, mailbox }) && !A.some(siteBindings, isResendBinding)
    ? O.none()
    : O.some("The send binding differs from the controlled inbox trial.")
}
