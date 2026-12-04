/**
 * Access and sign-in services for a website with the dedicated trial's Hyperdrive binding.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { BetterAuth } from "@beep/better-auth/BetterAuth"

import { trialDirectory } from "@inventory/access-host/DirectoryHandoff"
import type { AccessLive } from "@inventory/access-host/Host"
import { AccessAdaptersD1, accessServices } from "@inventory/access-host/Host"
import { trialConnection } from "@inventory/access-host/TrialPostgres"
import { trialSignIn } from "@inventory/access-host/TrialSignIn"
import { Invariant } from "@inventory/kernel/Invariant"

import { emailSignInDelivery } from "./SignInCodeDelivery.layer.ts"

const hasText = S.is(S.NonEmptyString)

/**
 * Builds the site's directory and sign-in layers from the trial bindings. Hyperdrive supplies its connection
 * string inside the request that opens the pool.
 *
 * @category layers
 */
export const trialSite = ({
  bindings,
  hyperdrive
}: {
  readonly bindings: Pick<Env, "DB" | "AUTH_EMAIL" | "AUTH_EMAIL_FROM" | "AUTH_SCIM_TOKEN" | "AUTH_TRIAL_ACCESS_ONLY">
  readonly hyperdrive: Hyperdrive
}) => {
  const connection = trialConnection(Effect.sync(() => hyperdrive.connectionString))
  const delivery =
    P.isNotUndefined(bindings.AUTH_EMAIL) && hasText(bindings.AUTH_EMAIL_FROM)
      ? O.some(emailSignInDelivery({ binding: bindings.AUTH_EMAIL, from: bindings.AUTH_EMAIL_FROM }))
      : O.none()
  const ready =
    bindings.AUTH_TRIAL_ACCESS_ONLY === "true"
      ? P.isUndefined(bindings.AUTH_EMAIL) && P.isUndefined(bindings.AUTH_EMAIL_FROM)
      : O.isSome(delivery)
  const auth =
    ready && hasText(bindings.AUTH_SCIM_TOKEN)
      ? trialSignIn({
          connection,
          d1: bindings.DB,
          production: import.meta.env.PROD,
          credential: Redacted.make(bindings.AUTH_SCIM_TOKEN),
          delivery
        })
      : Layer.effect(
          BetterAuth,
          Effect.die(Invariant.make({ message: "The authentication trial is missing a required binding." }))
        )
  const access: typeof AccessLive = (build) =>
    accessServices({ ...build, emailCode: O.isSome(delivery) }).pipe(
      Layer.provideMerge(Layer.merge(AccessAdaptersD1, trialDirectory(connection)))
    )
  return { auth, access }
}
