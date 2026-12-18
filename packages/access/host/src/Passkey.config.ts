/**
 * WebAuthn credentials for one Inventory deployment. The server configuration supplies the relying party and origin.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { passkey } from "@better-auth/passkey"

import { hook } from "@beep/better-auth/Hooks"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { freshAccount, freshAccountChanged } from "./internal/freshAccount.ts"

/**
 * An {@link AuthPluginDeclaration} for the stage's exact HTTPS origin. Registering a passkey requires
 * an active session. The authenticator must verify its user at registration and sign-in.
 *
 * @category constructors
 */
export const stagePasskeys = (site: URL): AuthPluginDeclaration => {
  const plugin = passkey({
    rpID: site.hostname,
    rpName: "Inventory",
    origin: site.origin,
    registration: { requireSession: true },
    authentication: {
      afterVerification: ({ ctx, clientData }) => {
        const expected = freshAccount(ctx)
        if (O.isNone(expected)) return
        // The plugin resolves the proof's owner by credential ID. It does not use the options request's user.
        return Effect.promise(() =>
          ctx.context.adapter.findOne<{ readonly userId: string }>({
            model: "passkey",
            where: [{ field: "credentialID", value: clientData.id }]
          })
        ).pipe(
          Effect.flatMap((credential) =>
            credential?.userId === expected.value ? Effect.void : Effect.fail(freshAccountChanged())
          ),
          hook
        )
      }
    },
    authenticatorSelection: { userVerification: "required", residentKey: "required" }
  })
  return {
    id: plugin.id,
    stores: PluginStores.Enum.Both,
    plugins: [plugin],
    disabledPaths: ["/passkey/update-passkey"]
  }
}
