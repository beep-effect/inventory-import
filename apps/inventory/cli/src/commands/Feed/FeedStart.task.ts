/**
 * Start the inventory feed's services in the order they need.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Redacted from "effect/Redacted"
import * as Schedule from "effect/Schedule"
import * as HttpClient from "effect/http/HttpClient"

import type { PostgresFailure } from "@beep/postgres/PostgresError"

import type { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { databaseUrl, runningText } from "./Feed.rules.ts"
import { FeedSecrets } from "./Feed.schema.ts"
import { feedProject } from "./Feed.service.ts"

/**
 * Whether Electric replicates. Its health check answers 200 then, and 202 while it starts.
 *
 * @category programs
 */
export const electricAnswers = (port: number): Effect.Effect<boolean, never, HttpClient.HttpClient> =>
  HttpClient.get(`http://127.0.0.1:${port}/v1/health`).pipe(
    Effect.map(({ status }) => status === 200),
    Effect.timeout("3 seconds"),
    Effect.orElseSucceed(() => false)
  )

/**
 * Starts the feed's services and leaves the site's settings beside the secrets.
 *
 * **Details**
 *
 * Electric stops where its publication is missing, so the database is made ready before Electric starts. `tables`
 * brings the copy's tables up to date in the database at the address it is given.
 *
 * @category programs
 */
export const startFeed = Effect.fn("feed.up")(function* (
  tables: (url: Redacted.Redacted<string>) => Effect.Effect<void, PostgresFailure>
): Effect.fn.Return<
  void,
  CommandFailed | ToolUnstarted | Config.ConfigError | PlatformError.PlatformError,
  App | FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
> {
  const feed = yield* feedProject
  const before = yield* feed.secrets
  // Without its secrets an old volume cannot be opened, and it holds only a copy.
  if (O.isNone(before)) yield* feed.compose({ known: FeedSecrets.mint(), words: ["down", "--volumes"] })
  const known = yield* O.match(before, { onNone: () => feed.mint, onSome: Effect.succeed })
  yield* feed.compose({ known, words: ["up", "--detach", "--wait", "postgres"] })
  const postgres = yield* feed.port({ known, of: "postgres" })
  yield* tables(databaseUrl({ role: "inventory_relay", password: known.relay, port: postgres })).pipe(
    Effect.mapError(() =>
      CommandFailed.make({
        message:
          "The copy's tables could not be brought up to date. Run bun run beep app feed down, then feed up: a first start that was interrupted leaves a database that cannot be repaired."
      })
    )
  )
  yield* feed.compose({
    known,
    words: [
      ...["exec", "-T", "postgres", "psql", "--quiet", "--username=postgres", "--dbname=feed"],
      "--file=/feed/publish.sql"
    ]
  })
  yield* feed.compose({ known, words: ["up", "--detach", "electric"] })
  const electric = yield* feed.port({ known, of: "electric" })
  const answered = yield* electricAnswers(electric).pipe(
    Effect.repeat({ schedule: Schedule.spaced("500 millis"), until: (ok) => ok }),
    Effect.timeoutOption("60 seconds")
  )
  if (O.isNone(answered))
    return yield* CommandFailed.make({
      message: `Electric did not answer within a minute. Read its log with docker compose -p ${feed.project} logs electric.`
    })
  yield* feed.publishSettings({ known, postgres, electric })
  yield* Console.log(runningText({ project: feed.project, postgres, electric }))
})
