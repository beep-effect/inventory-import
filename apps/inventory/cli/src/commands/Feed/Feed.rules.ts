/**
 * What the feed's commands pass to Compose, where its databases answer, and what they say.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"

import { RelayOutcome } from "@inventory/catalog-domain/Comparison/values/RelayOutcome.value"

import type { FeedSecrets } from "./Feed.schema.ts"

/**
 * Said where a command needs the feed and it does not answer.
 *
 * @category constants
 */
export const feedAbsent = "The inventory feed is not up. Start it with bun run beep app feed up."

/**
 * The variables the feed's compose file asks for.
 *
 * @category converting
 */
export const composeEnv = (secrets: FeedSecrets) => ({
  FEED_OWNER_PASSWORD: secrets.owner,
  FEED_RELAY_PASSWORD: secrets.relay,
  FEED_ELECTRIC_PASSWORD: secrets.electric,
  FEED_READER_PASSWORD: secrets.reader,
  FEED_ELECTRIC_SECRET: secrets.electricSecret
})

/**
 * What Docker said, with each of the feed's secrets taken out.
 *
 * @category formatting
 */
export const withoutSecrets = ({ said, secrets }: { readonly said: string; readonly secrets: FeedSecrets }): string =>
  A.reduce(R.values(composeEnv(secrets)), Str.trim(said), (text, secret) =>
    Str.replaceAll(Redacted.value(secret), "<secret>")(text)
  )

/**
 * The copy's database, as one of its roles.
 *
 * @category converting
 */
export const databaseUrl = ({
  role,
  password,
  port
}: {
  readonly role: "inventory_relay" | "inventory_reader"
  readonly password: Redacted.Redacted<string>
  readonly port: number
}): Redacted.Redacted<string> => {
  const url = new URL(`postgresql://${role}@127.0.0.1:${port}/feed`)
  url.password = Redacted.value(password)
  return Redacted.make(url.href)
}

const loopbackHosts = ["127.0.0.1", "localhost"]

/**
 * Whether the relay may send its secret there: this computer's own loopback address, by number or by name, and nowhere
 * else.
 *
 * @category predicates
 */
export const isLoopback = ({ protocol, hostname }: URL): boolean =>
  protocol === "http:" && A.contains(loopbackHosts, hostname)

/**
 * Said once the feed answers. It names no secret.
 *
 * @category formatting
 */
export const runningText = ({
  project,
  postgres,
  electric
}: {
  readonly project: string
  readonly postgres: number
  readonly electric: number
}): string => `
Inventory feed running.
  Compose project: ${project}
  PostgreSQL: 127.0.0.1:${postgres}
  Electric: http://127.0.0.1:${electric}
  Settings for the site: apps/inventory/.wrangler/private-feed/worker.json

Start the offline rehearsal with bun run beep app feed site. Restart one that is already running: it keeps the
settings it started with.
Copy the inventory with bun run beep app feed relay --origin <the site's address, as it was printed>.
Stop the feed and remove its data with bun run beep app feed down.`

/**
 * Said once the rehearsal answers.
 *
 * @category formatting
 */
export const siteText = (origin: string): string => `
Offline rehearsal running at ${origin}
Copy its inventory with bun run beep app feed relay --origin ${origin}
Ctrl-C stops it and discards its database.`

/**
 * Why the site takes no relay, from the status it answered. None when it takes it.
 *
 * @category getters
 */
export const relayRefusal = (status: number): O.Option<string> =>
  Match.value(status).pipe(
    Match.when(403, () =>
      O.some(
        "The site refused the relay. It was started with the settings of another feed: stop it and start it again with bun run beep app feed site."
      )
    ),
    Match.when(404, () => O.some("The site offers no inventory feed. Start it with bun run beep app feed site.")),
    Match.orElse(() => O.none())
  )

/**
 * How a pass ended, as counts. It names no organization.
 *
 * @category formatting
 */
export const relayText = (outcomes: ReadonlyArray<RelayOutcome>): string => {
  const words = A.map(outcomes, (outcome) =>
    RelayOutcome.guards.Stopped(outcome) ? `Stopped (${outcome.reason})` : outcome.kind
  )
  const counted = A.map(R.toEntries(A.groupBy(words, (word) => word)), ([word, those]) => `${word}: ${those.length}`)
  return A.match(counted, {
    onEmpty: () => "The inventory has no organizations.",
    onNonEmpty: (parts) => `Organizations relayed. ${A.join(parts, ", ")}.`
  })
}

/**
 * Whether any organization's copy takes no more changes.
 *
 * @category predicates
 */
export const hasStopped = (outcomes: ReadonlyArray<RelayOutcome>): boolean =>
  A.some(outcomes, RelayOutcome.guards.Stopped)
