/**
 * The opt-in review mailbox. An ordinary site has no demo routes, WebAuthn origin or sender until configured.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as HttpClient from "effect/http/HttpClient"

import type { D1Database } from "@cloudflare/workers-types"

import { EmailString } from "@beep/schema/Email"

import { demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { DemoDeliveryShape } from "@inventory/access-domain/Session/DemoInvitations.port"
import { demoInvitations } from "@inventory/access-host/DemoInvitations.adapter"
import type { WorkspaceLinks } from "@inventory/access-host/WorkspaceLinks"

import { demoFounding } from "./DemoFounding.service.ts"
import type { ModelBinding } from "./Models.service.ts"
import { restrictedSender } from "./SignInCodeDelivery.layer.ts"

const readMail = S.decodeUnknownOption(
  S.fromJsonString(
    S.Struct({
      origin: S.URLFromString,
      key: S.RedactedFromValue(S.NonEmptyString),
      from: EmailString,
      recipients: S.NonEmptyArray(AccountEmail)
    })
  )
)

const testInbox = /^delivered(?:\+[a-z0-9][a-z0-9._-]{0,31})?@resend\.dev$/

/**
 * Match both the actual site and the explicitly bound origin. Every preview can only send to the provider's test
 * inbox. A missing, invalid or copied setting leaves sign-in and the other stages alone.
 *
 * @category constructors
 */
export const demoMailbox = (bindings: {
  readonly BETTER_AUTH_URL?: string
  readonly DEMO_MAIL?: string
  readonly MODEL?: ModelBinding
  readonly DB: D1Database
}) =>
  O.all({
    site: S.decodeUnknownOption(S.URLFromString)(bindings.BETTER_AUTH_URL),
    mail: readMail(bindings.DEMO_MAIL),
    binding: O.fromUndefinedOr(bindings.MODEL)
  }).pipe(
    O.filter(
      ({ site, mail }) =>
        site.protocol === "https:" &&
        site.href === site.origin + "/" &&
        site.href === mail.origin.href &&
        (site.origin === "https://inventory.beep-effect.com" ||
          A.every(mail.recipients, (recipient) => testInbox.test(Redacted.value(recipient))))
    ),
    O.map(({ site, mail, binding }) => (http: HttpClient.HttpClient): WorkspaceLinks => {
      const allows = (email: AccountEmail) =>
        A.some(mail.recipients, (recipient) => Redacted.value(recipient) === Redacted.value(email))
      const send = restrictedSender({
        http,
        from: mail.from,
        key: mail.key,
        allows: (to) => O.exists(AccountEmail.decodeOption(to), allows)
      })
      const deliver: DemoDeliveryShape["deliver"] = ({ to, ticket, firstUse }) => {
        const opening = firstUse
          ? "Your private Inventory workspace is ready to set up. Open the link within seven days."
          : "Open this link within ten minutes to sign in to your Inventory workspace."
        const link = site.origin + "/" + demoPaths.fragment + Redacted.value(ticket)
        return send({
          to: Redacted.value(to),
          subject: firstUse ? "Your invitation to Inventory" : "Sign in to Inventory",
          text: A.join(
            [
              opening,
              link,
              "Use this link once. Keep it private. If you did not expect it, you can ignore this email."
            ],
            "\n\n"
          )
        })
      }
      return {
        site,
        allows,
        invitations: demoInvitations({ database: bindings.DB, origin: site.origin, delivery: { deliver } }),
        founding: demoFounding(binding)
      }
    })
  )
