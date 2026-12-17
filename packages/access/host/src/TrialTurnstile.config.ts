/**
 * Bind the trial's Better Auth CAPTCHA plugin to the origin and key declared for its website.
 *
 * @packageDocumentation
 */

import { flow } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { captcha } from "better-auth/plugins/captcha"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"

const text = S.is(S.NonEmptyString)
const origin = S.decodeUnknownOption(S.URLFromString)

/**
 * Return an optional {@link AuthPluginDeclaration} when both widget bindings are present. Partial bindings or a missing
 * HTTPS origin refuse the trial. Better Auth checks the hostname and action returned by Siteverify before processing a
 * protected request, except under Cloudflare's always-pass test keys (`testKeys`), whose answers name `example.com` and
 * no action.
 *
 * @category constructors
 */
export const trialTurnstile = ({
  sitekey,
  secret,
  baseURL,
  testKeys
}: {
  readonly testKeys: boolean
  readonly sitekey: string | undefined
  readonly secret: O.Option<Redacted.Redacted<string>>
  readonly baseURL: string | undefined
}): Result.Result<O.Option<AuthPluginDeclaration>, string> => {
  const publicKey = O.fromUndefinedOr(sitekey)
  if (O.isNone(publicKey) && O.isNone(secret)) return Result.succeed(O.none())
  const configured = O.all({
    sitekey: O.filter(publicKey, text),
    secret: O.filter(secret, flow(Redacted.value<string>, text)),
    url: O.filter(origin(baseURL), (value) => value.protocol === "https:")
  })
  if (O.isNone(configured)) return Result.fail("The trial widget requires both keys and the deployed HTTPS origin.")
  const plugin = captcha({
    provider: "cloudflare-turnstile",
    secretKey: Redacted.value(configured.value.secret),
    ...(testKeys ? {} : { expectedAction: "inventory_auth", allowedHostnames: [configured.value.url.hostname] }),
    endpoints: [
      "/sign-in/email",
      "/sign-in/username",
      "/sign-in/email-otp",
      "/sign-up/email",
      "/email-otp/send-verification-otp",
      "/request-password-reset"
    ]
  })
  return Result.succeed(O.some({ id: plugin.id, stores: PluginStores.Enum.Both, plugins: [plugin], disabledPaths: [] }))
}
