/**
 * Verify the trial inbox domain and record Resend's account-level counters for the proof receipt.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import * as Resend from "@distilled.cloud/resend"

import { Email } from "@beep/schema/Email"

import { $I } from "../../../../src/internal/identity.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"

type InboxDomain = Pick<Resend.Domain, "id" | "name" | "status" | "capabilities">

// literal-case: Resend supplies these lower-case domain status and capability values.
const enabled = S.Literal("enabled")
class VerifiedInbox extends S.Opaque<VerifiedInbox, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Resend's verified domain status.
    status: S.Literal("verified").pipe(S.annotateKey({ description: "A domain verified by Resend" })),
    capabilities: S.Struct({ sending: enabled, receiving: enabled }).pipe(
      S.annotateKey({ description: "Sending and receiving are both enabled" })
    )
  }).pipe($I.annotate("VerifiedInbox", { description: "A Resend inbox verified for sending and receiving" }))
) {
  static readonly is = S.is(VerifiedInbox)
}

/**
 * Whether the two trial addresses use the verified domain with sending and receiving enabled.
 *
 * @category predicates
 */
export const trialInboxMatches = (input: {
  readonly domain: InboxDomain
  readonly id: string
  readonly addresses: readonly [Email, Email]
}): boolean => {
  const { domain } = input
  const suffix = `@${Str.toLowerCase(domain.name)}`
  return (
    domain.id === input.id &&
    VerifiedInbox.is(domain) &&
    A.every(input.addresses, flow(Redacted.value, Str.toLowerCase, Str.endsWith(suffix)))
  )
}

type QuotaWindow = Pick<Resend.GetUsageResponseSuccessEmailsDaily, "used" | "limit">

/**
 * Whether both quota windows have enough units for the planned sends and receives at the controlled inbox.
 *
 * @category predicates
 */
export const trialInboxHasRoom = (input: {
  readonly daily: QuotaWindow
  readonly monthly: QuotaWindow
  readonly messages: number
}): boolean => {
  const units = input.messages * 2
  const natural = S.is(S.Natural)
  const covers = ({ used, limit }: QuotaWindow) => natural(limit) && natural(used) && used + units <= limit
  return natural(input.messages) && covers(input.daily) && covers(input.monthly)
}

const read = Effect.fn("TrialInbox.read")(function* (
  messages: number
): Effect.fn.Return<void, Config.ConfigError | CommandFailed, Resend.ResendOpContext> {
  const id = yield* Config.NonEmptyString("AUTH_INTEGRATION_RESEND_DOMAIN_ID")
  const from = yield* Config.schema(Email, "AUTH_INTEGRATION_RESEND_FROM")
  const to = yield* Config.schema(Email, "AUTH_INTEGRATION_MAILBOX")
  const domain = yield* Resend.getDomain({ domain_id: id }).pipe(
    Effect.mapError(() => CommandFailed.make({ message: "Could not read the configured Resend domain." }))
  )
  if (!trialInboxMatches({ domain, id, addresses: [from, to] })) {
    return yield* CommandFailed.make({
      message: "The configured trial domain and addresses are not verified for sending and receiving."
    })
  }
  const { emails } = yield* Resend.getUsage({}).pipe(
    Effect.mapError(() => CommandFailed.make({ message: "Could not read Resend account usage." }))
  )
  const { daily, monthly } = emails
  yield* Console.log("Verified the configured Resend inbox domain. Account usage follows.")
  yield* Console.log(
    `Daily: used=${daily.used} limit=${daily.limit} sent=${daily.sent} received=${daily.received} resets=${daily.resets_at}`
  )
  yield* Console.log(
    `Monthly: used=${monthly.used} limit=${monthly.limit} sent=${monthly.sent} received=${monthly.received} resets=${monthly.resets_at}`
  )
  if (messages > 0 && !trialInboxHasRoom({ daily, monthly, messages })) {
    return yield* CommandFailed.make({
      message: "The available account quota does not cover the planned inbox messages."
    })
  }
})

const messages = Flag.Int("messages").pipe(
  Flag.withSchema(S.Natural),
  Flag.withDefault(0),
  Flag.withDescription(
    "Require capacity for this many controlled deliveries, each counted once sent and once received."
  )
)

const operator = Config.Redacted("AUTH_INTEGRATION_RESEND_OPERATOR_KEY").pipe(
  Effect.map((apiKey) => Resend.fromApiKey({ apiKey })),
  Layer.unwrap
)

/**
 * Read the configured trial domain and the account's current daily and monthly email usage.
 *
 * @category programs
 */
export const authTrialInboxCommand = Command.make("trial-inbox", { messages }, ({ messages }) => read(messages)).pipe(
  Command.provide(Layer.merge(operator, FetchHttpClient.layer)),
  Command.withDescription("Verify the controlled inbox domain and record Resend account usage."),
  examples([
    { words: "--messages 2", does: "Check headroom for two deliveries before an inbox proof" },
    { words: "", does: "Record the counters after the proof" }
  ])
)
