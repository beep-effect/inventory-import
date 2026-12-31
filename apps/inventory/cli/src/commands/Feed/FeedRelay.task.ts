/**
 * One pass of the relay: the inventory of a running site copied into this checkout's feed.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Redacted from "effect/Redacted"
import * as Digest from "effect/crypto/Digest"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import type { RelayOutcome } from "@inventory/catalog-domain/Comparison/values/RelayOutcome.value"
import { ComparisonCopyLive } from "@inventory/catalog-host/ComparisonCopy"
import { RemoteChangeLog, relayInventory } from "@inventory/catalog-host/RemoteChangeLog"

import { feedPaths } from "../../../../src/server/ComparisonFeed.data.ts"
import type { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { databaseUrl, feedAbsent, isLoopback, relayRefusal } from "./Feed.rules.ts"
import { feedProject } from "./Feed.service.ts"

const unanswered = "The inventory could not be relayed: the site or the feed's database did not answer."

/** Asks the relay's route for nothing, to learn whether it takes this feed's secret. */
const welcomed = Effect.fn("feed.welcomed")(function* ({
  url,
  secret
}: {
  readonly url: string
  readonly secret: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { status } = yield* HttpClientRequest.post(url).pipe(
    HttpClientRequest.bearerToken(secret),
    HttpClientRequest.bodyText("[]", "application/json"),
    HttpClient.execute,
    Effect.scoped,
    Effect.mapError(() => CommandFailed.make({ message: unanswered }))
  )
  const refusal = relayRefusal(status)
  if (O.isSome(refusal)) return yield* CommandFailed.make({ message: refusal.value })
})

/**
 * Copies every organization's changes from the site at `origin` once, and gives how each ended.
 *
 * **Details**
 *
 * `logged` stands between the relay and the site's change log. A drill gives one that breaks where it is told to.
 *
 * @category programs
 */
export const relayed = Effect.fn("feed.relayed")(function* ({
  origin,
  logged
}: {
  readonly origin: URL
  readonly logged: (log: ChangeLog["Service"]) => ChangeLog["Service"]
}): Effect.fn.Return<
  ReadonlyArray<RelayOutcome>,
  CommandFailed | ToolUnstarted | Config.ConfigError | PlatformError.PlatformError,
  App | FileSystem.FileSystem | Path.Path | HttpClient.HttpClient | SecureRandom.SecureRandom
> {
  if (!isLoopback(origin))
    return yield* CommandFailed.make({
      message: "The relay reads only a site on this computer: http://127.0.0.1:… or http://localhost:…"
    })
  const feed = yield* feedProject
  const secrets = yield* feed.secrets
  if (O.isNone(secrets)) return yield* CommandFailed.make({ message: feedAbsent })
  const known = secrets.value
  const port = yield* feed.port({ known, of: "postgres" })
  const url = databaseUrl({ role: "inventory_relay", password: known.relay, port })
  const relayUrl = new URL(feedPaths.relay, origin).href
  yield* welcomed({ url: relayUrl, secret: known.relaySecret })
  const stores = ComparisonCopyLive(url).pipe(
    Layer.provideMerge(RemoteChangeLog({ url: relayUrl, secret: known.relaySecret })),
    Layer.provide(Digest.layerWebCrypto)
  )
  return yield* Layer.build(stores).pipe(
    Effect.map((context) => Context.add(context, ChangeLog, logged(Context.get(context, ChangeLog)))),
    Effect.flatMap((context) => Effect.provideContext(relayInventory(), context)),
    Effect.scoped,
    Effect.mapError(() => CommandFailed.make({ message: unanswered }))
  )
})
