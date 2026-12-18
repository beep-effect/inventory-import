/**
 * A Dub lead for an email sign-up: Dub's click id and the new account's id
 *
 * **Details**
 *
 * {@link configuredDub} enables the plugin only when {@link DubTokenSetting} supplies a token. The payload is a
 * {@link DubLead}. No name, address or picture is sent. Better Auth ships no Dub plugin at this pin. Dub's published
 * plugin does not typecheck against it, and its default lead also sends the account's name, address and picture. This
 * declaration sends the two fields the decision allows.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import type { GenericEndpointContext } from "@better-auth/core"
import type { BetterAuthPlugin } from "better-auth"

import { hook } from "@beep/better-auth/Hooks"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { BlankSetting, absentWhenBlank } from "./internal/blankSetting.ts"
import { $I } from "./internal/identity.ts"

const DubTokenText = S.String.check(S.isPattern(/\S/)).pipe(
  $I.annotate("DubTokenText", { description: "A Dub API token" })
)

/**
 * A Dub API token, or none when lead tracking is off
 *
 * **Details**
 *
 * The DUB_API_KEY setting. Empty leaves lead tracking off.
 *
 * @see {@link DubTokenSetting.Encoded} for the token text before decoding.
 * @category models
 */
export const DubTokenSetting = S.Union([BlankSetting, DubTokenText]).pipe(
  S.decodeTo(DubTokenText.pipe(S.Redacted, S.Option), absentWhenBlank),
  $I.annotate("DubTokenSetting", { description: "A Dub API token, or none when lead tracking is off" })
)
export type DubTokenSetting = typeof DubTokenSetting.Type
export declare namespace DubTokenSetting {
  /**
   * The setting's text before it is decoded: a token, or blank.
   *
   * @see {@link DubTokenSetting} for the schema that treats a blank token as absent.
   * @category models
   */
  export type Encoded = string
}

/**
 * The lead Dub receives: its click id and the user id
 *
 * @see {@link DubLead.Encoded} for the click and user IDs sent to Dub.
 * @category models
 */
export class DubLead extends S.Opaque<DubLead, { readonly brand: unique symbol }>()(
  S.Struct({
    clickId: S.NonEmptyString.pipe(S.annotateKey({ description: "Dub's click id from the dub_id cookie" })),
    customerExternalId: S.NonEmptyString.pipe(S.annotateKey({ description: "The id of the account that signed up" })),
    // decision: 2026-12-05-a-dub-lead-is-named-sign-up
    // literal-case: Dub's lead event name, recorded as the decision names it
    eventName: S.Literal("Sign Up").pipe(S.annotateKey({ description: "The lead event recorded for an email sign-up" }))
  }).pipe($I.annotate("DubLead", { description: "The lead Dub receives: its click id and the user id" }))
) {}

export declare namespace DubLead {
  /**
   * The lead at the boundary.
   *
   * @see {@link DubLead} for the schema that validates the lead.
   * @category models
   */
  export interface Encoded {
    readonly clickId: string
    readonly customerExternalId: string
    readonly eventName: "Sign Up"
  }
}

const leadFrom = (input: {
  readonly user: { readonly id: string }
  readonly context: GenericEndpointContext | null
}): O.Option<DubLead> => {
  const request = O.fromNullishOr(input.context)
  if (O.isNone(request) || request.value.path !== "/sign-up/email") return O.none()
  const clickId = O.fromNullishOr(request.value.getCookie("dub_id"))
  if (O.isNone(clickId)) return O.none()
  return S.decodeOption(DubLead)({
    clickId: clickId.value,
    customerExternalId: input.user.id,
    eventName: "Sign Up"
  })
}

class LeadUnsent extends S.TaggedError<LeadUnsent, { readonly brand: unique symbol }>($I.id("LeadUnsent"))(
  "LeadUnsent",
  { message: S.String.pipe(S.annotateKey({ description: "What did not reach Dub" })) },
  { description: "Dub did not record a sign-up lead" }
) {}

const unsent = () => LeadUnsent.make({ message: "Dub did not record a sign-up lead" })

// Dub's module is loaded at the first lead, not when the Worker starts. A provider failure is logged and dropped.
const leadSender =
  (token: Redacted.Redacted<string>) =>
  (lead: DubLead): Effect.Effect<void> =>
    Effect.tryPromise({ try: () => import("dub"), catch: unsent }).pipe(
      Effect.flatMap(({ Dub }) =>
        Effect.tryPromise({
          try: () =>
            new Dub({ token: Redacted.value(token) }).track.lead({
              clickId: lead.clickId,
              eventName: lead.eventName,
              customerExternalId: lead.customerExternalId
            }),
          catch: unsent
        })
      ),
      Effect.asVoid,
      Effect.ignore({ log: "Warn", message: "Dub did not record a sign-up lead" })
    )

/**
 * The plugin enabled by {@link configuredDub}. Its `send` callback receives a {@link DubLead} only after an email
 * sign-up that carried Dub's click id, and only with that id and the new account's id. A provider failure does not
 * refuse the account: sign-up has already been admitted.
 *
 * @category constructors
 */
export const dubLead = (send: (lead: DubLead) => Effect.Effect<void>): AuthPluginDeclaration => {
  const plugin = {
    id: "dub",
    init: () => ({
      options: {
        databaseHooks: {
          user: {
            create: {
              after: (user: { readonly id: string }, context: GenericEndpointContext | null) =>
                leadFrom({ user, context }).pipe(O.match({ onNone: () => Effect.void, onSome: send }), hook)
            }
          }
        }
      }
    })
  } satisfies BetterAuthPlugin
  return { id: plugin.id, stores: PluginStores.Enum.Both, plugins: [plugin], disabledPaths: [] }
}

/**
 * The {@link dubLead} plugin when {@link DubTokenSetting} supplies a token, and none otherwise.
 *
 * @category constructors
 */
export const configuredDub = (token: O.Option<Redacted.Redacted<string>>): O.Option<AuthPluginDeclaration> =>
  O.map(token, (secret) => secret.pipe(leadSender, dubLead))
