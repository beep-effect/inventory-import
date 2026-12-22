/**
 * Serve the built site for the offline journey. A personal development stage is mandatory. Alchemy mints a
 * sign-in secret in memory and the journey owns a temporary runtime directory for this run's synthetic records.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import * as Alchemy from "alchemy"

import { InfraStage } from "../InfraStage.service.ts"
import {
  GivenLocalSettings,
  KeptAcrossRestarts,
  OfflinePreview,
  ServeProductionBuild,
  inventory,
  stackProviders
} from "../Inventory.stack.ts"
import { refusalsAsConfig } from "./deployment.ts"

/**
 * Only this entry point enables offline enrollment, bound to its own loopback listener.
 *
 * @category programs
 */
export default Alchemy.Stack(
  "inventory-offline",
  { providers: stackProviders, state: Alchemy.inMemoryState() },
  Effect.gen(function* () {
    const root = yield* Config.NonEmptyString("INVENTORY_OFFLINE_ROOT")
    const port = yield* Config.Port("INVENTORY_OFFLINE_PORT")
    const origin = Redacted.make(`http://127.0.0.1:${port}`)
    return yield* inventory.pipe(
      Effect.provideService(ServeProductionBuild, true),
      Effect.provideService(KeptAcrossRestarts, false),
      Effect.provideService(OfflinePreview, O.some({ root, port })),
      Effect.provideService(GivenLocalSettings, {
        TEST_ACCOUNTS: Redacted.make("true"),
        BETTER_AUTH_URL: origin,
        OFFLINE_IMPORT_PREVIEW: origin
      }),
      Effect.provideServiceEffect(InfraStage, InfraStage.personal),
      refusalsAsConfig
    )
  })
)
