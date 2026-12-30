/**
 * The inventory feed on its real stores: the change log on D1 and the copy's published build on PostgreSQL. App.layer.ts
 * loads this file in the offline rehearsal alone, so no other build carries a PostgreSQL client.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Digest from "effect/crypto/Digest"

import type { D1 } from "@beep/d1/D1"

import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import type { ShapeScopeShape } from "@inventory/catalog-domain/Comparison/ShapeScope.port"
import { ShapeScope } from "@inventory/catalog-domain/Comparison/ShapeScope.port"
import { ChangeLogD1 } from "@inventory/catalog-host/ChangeLogD1"
import { ShapeScopeLive } from "@inventory/catalog-host/ComparisonCopy"
import { answerFromChangeLog } from "@inventory/catalog-host/RemoteChangeLog"

import type { ComparisonFeed } from "./ComparisonFeed.route.ts"
import { comparisonFeedRoutes } from "./ComparisonFeed.route.ts"

/**
 * The feed's routes with their stores.
 *
 * @category layers
 */
export const comparisonFeed = Effect.fnUntraced(
  function* ({
    origin,
    settings
  }: Pick<ComparisonFeed, "origin" | "settings">): Effect.fn.Return<
    ReturnType<typeof comparisonFeedRoutes>,
    never,
    ChangeLog | D1 | D1Client.D1Client | Digest.Digest
  > {
    const stores = yield* Effect.context<D1 | D1Client.D1Client | Digest.Digest>()
    const { head } = yield* ChangeLog
    // A Worker may use a socket only in the request that opened it, so each look-up has its own connection.
    const scopeOf: ShapeScopeShape["of"] = (member) =>
      ShapeScopeLive(settings.reader).pipe(
        Layer.build,
        Effect.flatMap((scopes) => Context.get(scopes, ShapeScope).of(member)),
        Effect.scoped
      )
    const relay = answerFromChangeLog.pipe(Effect.provideContext(stores))
    return comparisonFeedRoutes({ origin, settings, scopeOf, headOf: head, relay })
  },
  Layer.unwrap,
  Layer.provide(ChangeLogD1),
  Layer.provide(Digest.layerWebCrypto)
)
