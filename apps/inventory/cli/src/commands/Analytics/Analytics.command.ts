/**
 * Daily account totals for the operator, available only through the CLI.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as HttpClient from "effect/http/HttpClient"

import { DayOfRequests } from "@beep/cloudflare-analytics/Analytics"
import { CloudflareAnalytics } from "@beep/cloudflare-analytics/CloudflareAnalytics"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"

const dayCommand = Command.make(
  "day",
  {
    day: Flag.String("day").pipe(Flag.withDescription("UTC calendar day in YYYY-MM-DD format")),
    worker: Flag.String("worker").pipe(
      Flag.withDescription("Worker script name. Omit for all Workers in the account"),
      Flag.optional
    ),
    database: Flag.String("database").pipe(
      Flag.withDescription("D1 database ID to include its total rows written"),
      Flag.optional
    )
  },
  Effect.fn("analytics.day")(function* ({
    day,
    worker,
    database
  }: {
    readonly day: string
    readonly worker: O.Option<string>
    readonly database: O.Option<string>
  }): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
    const totals = yield* CloudflareAnalytics.use((analytics) =>
      analytics.dayOfRequests({
        day,
        ...O.match(worker, { onNone: () => ({}), onSome: (scriptName) => ({ scriptName }) }),
        ...O.match(database, { onNone: () => ({}), onSome: (databaseId) => ({ databaseId }) })
      })
    ).pipe(
      Effect.provide(CloudflareAnalytics.layer),
      Effect.mapError((error) => CommandFailed.make({ message: error.message }))
    )
    const json = yield* DayOfRequests.json(totals).pipe(
      Effect.mapError(() => CommandFailed.make({ message: "Could not encode Cloudflare totals." }))
    )
    yield* Console.log(json)
  })
).pipe(
  Command.withDescription(
    "Print Worker requests, errors and reported subrequests as JSON, with optional database-wide D1 writes"
  ),
  example({ words: "--day 2026-12-17", does: "Reads the account's Worker totals for one UTC day" })
)

/** Read account analytics from the operator's terminal.
 * @category programs
 */
export const analyticsCommand = Command.make("analytics").pipe(
  Command.withDescription("Read Cloudflare account analytics as the operator"),
  example({ words: "--help", does: "Lists the analytics commands" }),
  Command.withSubcommands([dayCommand])
)
