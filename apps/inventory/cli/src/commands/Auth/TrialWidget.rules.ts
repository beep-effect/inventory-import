/**
 * Compare a deployed trial widget and its Worker bindings with the expected public site.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type * as Turnstile from "@distilled.cloud/cloudflare/turnstile"
import type * as Workers from "@distilled.cloud/cloudflare/workers"

type Bindings = Workers.ScriptsScriptAndVersionSettingsGetResponseBindingsList

const siteKeyName = "AUTH_TURNSTILE_SITE_KEY"
const secretName = "AUTH_TURNSTILE_SECRET"
const widgetBinding = (binding: Bindings[number]) => binding.name === siteKeyName || binding.name === secretName

/**
 * Reports unexpected bindings or a missing site binding before the trial prepares accounts.
 *
 * @category rules
 */
export const trialWidgetBindingProblem = (input: {
  readonly siteBindings: Bindings
  readonly modelBindings: Bindings
  readonly sitekey: O.Option<string>
}): O.Option<string> => {
  if (A.some(input.modelBindings, widgetBinding)) return O.some("The private model has a Turnstile binding.")
  if (O.isNone(input.sitekey))
    return A.some(input.siteBindings, widgetBinding)
      ? O.some("The site has an unexpected Turnstile binding.")
      : O.none()
  const sitekey = input.sitekey.value
  const keyBound = A.some(
    input.siteBindings,
    (b) => b.name === siteKeyName && b.type === "plain_text" && b.text === sitekey
  )
  const secretBound = A.some(input.siteBindings, (b) => b.name === secretName && b.type === "secret_text")
  return keyBound && secretBound
    ? O.none()
    : O.some("The site requires the stage widget's public key and secret binding.")
}

/**
 * Whether the provider accepts this single site with managed challenges and pre-clearance off.
 *
 * @category rules
 */
export const matchesTrialWidget = ({
  widget,
  hostname,
  sitekey
}: {
  readonly widget: Pick<Turnstile.GetWidgetResponse, "domains" | "mode" | "clearanceLevel" | "sitekey">
  readonly hostname: string
  readonly sitekey: string
}): boolean =>
  widget.sitekey === sitekey &&
  widget.mode === "managed" &&
  widget.clearanceLevel === "no_clearance" &&
  widget.domains.length === 1 &&
  widget.domains[0] === hostname
