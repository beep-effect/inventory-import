/**
 * Serve the built site for the offline journey. A personal development stage is mandatory. Alchemy mints a
 * sign-in secret in memory and the journey owns a temporary runtime directory for this run's synthetic records.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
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
import { localOperatorEmail } from "./localOperator.ts"

/**
 * The settings of the offline stack's two Workers, given the loopback origin it serves and, where the inventory feed
 * or the sharing of offline drafts is to be offered, their settings. The journey founds the two organizations as the operator named here before it opens
 * a browser.
 *
 * @category constructors
 */
export const offlineSettings = ({
  origin,
  feed,
  sharing
}: {
  readonly origin: string
  readonly feed: O.Option<Redacted.Redacted<string>>
  readonly sharing: O.Option<Redacted.Redacted<string>>
}) => ({
  ...R.getSomes({ INVENTORY_FEED: feed, INVENTORY_SHARING: sharing }),
  TEST_ACCOUNTS: Redacted.make("true"),
  BETTER_AUTH_URL: Redacted.make(origin),
  OFFLINE_IMPORT_PREVIEW: Redacted.make(origin),
  AUTH_OPERATOR_EMAILS: Redacted.make(localOperatorEmail)
})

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
    const feed = yield* Config.option(Config.Redacted("INVENTORY_FEED"))
    const sharing = yield* Config.option(Config.Redacted("INVENTORY_SHARING"))
    return yield* inventory.pipe(
      Effect.provideService(ServeProductionBuild, true),
      Effect.provideService(KeptAcrossRestarts, false),
      Effect.provideService(OfflinePreview, O.some({ root, port })),
      Effect.provideService(GivenLocalSettings, offlineSettings({ origin: `http://127.0.0.1:${port}`, feed, sharing })),
      Effect.provideServiceEffect(InfraStage, InfraStage.personal),
      refusalsAsConfig
    )
  })
)
