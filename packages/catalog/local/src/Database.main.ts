/**
 * The private database worker. It opens the enrollment's database behind the page's permission and then proves the
 * storage or serves the enrollment.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { Database } from "@beep/pglite/Database"

import type { UnopenedBecause } from "./Draft.schema.ts"
import { Enrollment, Start, Unopened } from "./Draft.schema.ts"
import { askPage } from "./internal/askPage.ts"
import { InventoryReplica } from "./internal/inventoryReplica.ts"
import { migrations } from "./internal/migrations.ts"
import { serve } from "./internal/owner.ts"
import { unopenedBecause } from "./internal/refusal.ts"
import { proveSaved } from "./internal/storageProof.ts"

/** With 4 MB a save on a full disk was still refused in a real browser. With 8 MB it was stored. */
const reserveBytes = 8_000_000

const refuse = (because: UnopenedBecause) => {
  self.postMessage(Unopened.make({ because }))
  self.postMessage("Unavailable")
}

const open = (start: Start) => {
  const { enrollment } = start
  const database = Database.layer({
    dataDir: `idb://private-csv-${enrollment.scope}`,
    migrations,
    beforeOpen: askPage(false),
    reserve: { name: Enrollment.reserve(enrollment.scope), bytes: reserveBytes }
  })
  const layer = InventoryReplica.layer.pipe(
    Layer.provide(Digest.layerWebCrypto),
    Layer.provideMerge(database),
    Layer.merge(FetchHttpClient.layer)
  )
  const operation = Start.guards.Serve(start)
    ? serve({ start, origin: self.location.origin, check: askPage, announce: (ready) => self.postMessage(ready) })
    : proveSaved({ start, check: askPage(false) })
  Effect.runFork(
    operation.pipe(
      Layer.effectDiscard,
      Layer.provide(layer),
      Layer.build,
      Effect.scoped,
      Effect.matchCause({
        onFailure: (cause) => cause.pipe(unopenedBecause, refuse),
        onSuccess: () => self.postMessage("Verified")
      })
    )
  )
}

self.onmessage = (event: MessageEvent<unknown>) => {
  self.onmessage = null
  // Without an answer the page would wait for an owner until its time runs out.
  O.match(Start.decodeUnknownOption(event.data), { onNone: () => refuse("NotOpened"), onSome: open })
}
