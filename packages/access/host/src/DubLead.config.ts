/**
 * A Dub lead for an email sign-up: Dub's click id and the new account's id. The plugin is absent until a token is
 * configured. No name, address or picture is sent.
 *
 * Better Auth ships no Dub plugin at this pin. Dub's published plugin does not typecheck against it, and its default
 * lead also sends the account's name, address and picture. This declaration sends the two fields the decision allows.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import type { GenericEndpointContext } from "@better-auth/core"
import type { BetterAuthPlugin } from "better-auth"
import { Dub } from "dub"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { $I } from "./internal/identity.ts"

const blank = S.String.check(S.isPattern(/^\s*$/)).pipe(
  $I.annotate("BlankDubToken", { description: "An empty Dub token setting" })
)

const tokenText = S.String.check(S.isPattern(/\S/)).pipe(
  $I.annotate("DubTokenText", { description: "A Dub API token" })
)

/**
 * The Dub token setting. Empty leaves lead tracking off.
 *
 * @category models
 */
export const DubTokenSetting = S.Union([blank, tokenText]).pipe(
  S.decodeTo(
    tokenText.pipe(S.Redacted, S.Option),
    SchemaTransformation.transform({
      decode: (text: string) => (S.is(blank)(text) ? O.none() : O.some(Redacted.make(text))),
      encode: (value: O.Option<Redacted.Redacted<string>>) =>
        O.match(value, { onNone: () => "", onSome: Redacted.value })
    })
  ),
  $I.annotate("DubTokenSetting", { description: "A Dub API token, or none when lead tracking is off" })
)

/**
 * The lead Dub receives.
 *
 * @category models
 */
export class DubLead extends S.Opaque<DubLead, { readonly brand: unique symbol }>()(
  S.Struct({
    clickId: S.NonEmptyString.pipe(S.annotateKey({ description: "Dub's click id from the dub_id cookie" })),
    customerExternalId: S.NonEmptyString.pipe(S.annotateKey({ description: "The id of the account that signed up" })),
    eventName: S.Literal("Sign Up").pipe(S.annotateKey({ description: "The lead event recorded for an email sign-up" }))
  }).pipe($I.annotate("DubLead", { description: "The lead Dub receives: its click id and the user id" }))
) {}

export declare namespace DubLead {
  /**
   * The lead at the boundary.
   *
   * @category models
   */
  export interface Encoded {
    readonly clickId: string
    readonly customerExternalId: string
    readonly eventName: "Sign Up"
  }
}

const leadFrom = (user: { readonly id: string }, context: GenericEndpointContext | null) => {
  const request = O.fromNullishOr(context)
  if (O.isNone(request) || request.value.path !== "/sign-up/email") return O.none()
  const clickId = O.fromNullishOr(request.value.getCookie("dub_id"))
  if (O.isNone(clickId)) return O.none()
  return S.decodeOption(DubLead)({
    clickId: clickId.value,
    customerExternalId: user.id,
    eventName: "Sign Up"
  })
}

const leadSender = (client: Dub) => (lead: DubLead) =>
  client.track
    .lead({
      clickId: lead.clickId,
      eventName: lead.eventName,
      customerExternalId: lead.customerExternalId
    })
    .then(() => undefined)

/**
 * The lead plugin. `send` is called only after an email sign-up that carried Dub's click id, and only with that id
 * and the new account's id. A provider failure does not refuse the account: sign-up has already been admitted.
 *
 * @category constructors
 */
export const dubLead = (send: (lead: DubLead) => Promise<void>): AuthPluginDeclaration => {
  const plugin = {
    id: "dub",
    init: () => ({
      options: {
        databaseHooks: {
          user: {
            create: {
              after: (user: { readonly id: string }, context: GenericEndpointContext | null) =>
                leadFrom(user, context).pipe(
                  O.match({
                    onNone: () => Effect.void,
                    onSome: (lead) => Effect.promise(() => send(lead).catch(() => undefined))
                  }),
                  Effect.runPromise
                )
            }
          }
        }
      }
    })
  } satisfies BetterAuthPlugin
  return { id: plugin.id, stores: PluginStores.Enum.Both, plugins: [plugin], disabledPaths: [] }
}

/**
 * Lead tracking when a token is configured, and none when it is not.
 *
 * @category constructors
 */
export const configuredDub = (token: O.Option<Redacted.Redacted<string>>): O.Option<AuthPluginDeclaration> =>
  O.map(token, (secret) => dubLead(leadSender(new Dub({ token: Redacted.value(secret) }))))
