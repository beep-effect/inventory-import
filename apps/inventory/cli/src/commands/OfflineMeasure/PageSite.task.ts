/**
 * The app's own site for a reading: built once, served on the loopback address with people of its own, and with an
 * inventory to copy where one is asked for.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import type * as Stdio from "effect/Stdio"
import type * as Digest from "effect/crypto/Digest"
import type * as HttpClient from "effect/http/HttpClient"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext, Route } from "playwright-core"

import { ComparisonFeedSettings } from "../../../../src/server/ComparisonFeed.config.ts"
import { feedPaths } from "../../../../src/server/ComparisonFeed.data.ts"
import type { App } from "../../App.service.ts"
import type { CommandFailed, ToolUnstarted } from "../../Cli.errors.ts"
import type { StepThrew } from "../Journey/Journey.errors.ts"
import { JourneyFailed } from "../Journey/Journey.errors.ts"
import type { Journey } from "../Journey/Journey.service.ts"
import { offlineApp } from "../Journey/OfflineApp.task.ts"
import { builtOffline } from "../Journey/OfflineBuild.task.ts"
import { step } from "../Journey/Sample.task.ts"
import { servedLocally } from "./MeasureSite.task.ts"
import type { SyntheticInventory } from "./SyntheticInventory.task.ts"
import { syntheticInventory } from "./SyntheticInventory.task.ts"

/**
 * The site and what a browser needs to read it.
 *
 * @category models
 */
export interface PageSite {
  readonly origin: string
  /** Sends the browser's reads of the inventory to the synthetic one. It does nothing where no inventory is copied. */
  readonly offer: (context: BrowserContext) => Effect.Effect<void, StepThrew>
}

const served = Effect.fnUntraced(function* (
  inventory: SyntheticInventory
): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest> {
  const request = yield* HttpServerRequest.HttpServerRequest
  const url = HttpServerRequest.toURL(request)
  if (O.isNone(url)) return HttpServerResponse.empty({ status: 404 })
  return yield* url.value.pathname === feedPaths.head ? inventory.head : inventory.shape(url.value)
}, servedLocally)

/** Sends one request for the inventory to the synthetic one. */
const redirect = (copy: string) => (route: Route) => {
  const { pathname, search } = new URL(route.request().url())
  Effect.runFork(
    step(() => route.continue({ url: copy + pathname + search })).pipe(
      Effect.ignore({ log: "Warn", message: "The inventory was not asked for" })
    )
  )
}

// The site only has to know that there is a feed. No request reaches the services named here.
const nowhere = "http://127.0.0.1:9"
const settings = ComparisonFeedSettings.encodeJson(
  ComparisonFeedSettings.make({
    electric: new URL(nowhere),
    electricSecret: Redacted.make("measured"),
    reader: Redacted.make(nowhere),
    relaySecret: Redacted.make("measured")
  })
).pipe(JourneyFailed.mapError())

/**
 * An inventory to copy that a site without a feed of its own can offer: the settings that turn the feed on, and what
 * sends a browser's reads to the synthetic items.
 *
 * @category models
 */
export interface CopiedInventory extends Pick<PageSite, "offer"> {
  readonly feed: string
}

/**
 * Serve so many synthetic items for as long as the scope is open. They are the items of a synthetic file's first rows.
 *
 * @category programs
 */
export const copiedInventory = Effect.fn("OfflineMeasure.copiedInventory")(function* (
  items: number
): Effect.fn.Return<CopiedInventory, JourneyFailed, Digest.Digest | Journey | Scope.Scope> {
  const inventory = yield* syntheticInventory({ count: items, matching: true }).pipe(JourneyFailed.mapError())
  const copy = yield* served(inventory)
  return {
    feed: yield* settings,
    offer: (context) =>
      step(() =>
        context.route(({ pathname }) => pathname === feedPaths.head || pathname === feedPaths.shape, redirect(copy))
      ).pipe(Effect.asVoid)
  }
})

/**
 * Build and serve the app, with so many items to copy. With 0 it offers no feed. Only a reading of an upgrade needs a
 * build that can also save with the version before.
 *
 * @category programs
 */
export const pageSite = Effect.fn("OfflineMeasure.pageSite")(function* ({
  items,
  upgrade
}: {
  readonly items: number
  readonly upgrade: boolean
}): Effect.fn.Return<
  PageSite,
  CommandFailed | JourneyFailed | StepThrew | ToolUnstarted,
  | App
  | ChildProcessSpawner.ChildProcessSpawner
  | Digest.Digest
  | FileSystem.FileSystem
  | HttpClient.HttpClient
  | Journey
  | Path.Path
  | Scope.Scope
  | Stdio.Stdio
> {
  const built = yield* builtOffline({ otherVersions: upgrade })
  if (items === 0) {
    const { origin } = yield* offlineApp({ feed: O.none() }).pipe(Effect.provideContext(built))
    return { origin, offer: () => Effect.void }
  }
  const { feed, offer } = yield* copiedInventory(items)
  const { origin } = yield* offlineApp({ feed: O.some(feed) }).pipe(Effect.provideContext(built))
  return { origin, offer }
})
