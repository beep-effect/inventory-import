/**
 * Starts the inventory and model Workers with local providers and an empty database for each run.
 * The two-reviewers journey uses this stack so earlier runs cannot affect its results.
 *
 * **Details**
 *
 * The stack keeps its state in memory. Even when the local state file uses a passphrase, a Worker binding record
 * can contain the sign-in secret in plain text. Each process therefore starts with a fresh secret and database.
 * The personal stage needs no cloud account or secrets provider. Use the persistent local stack to retain data
 * between development sessions.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"

import * as Alchemy from "alchemy"

import { InfraStage } from "./InfraStage.service.ts"
import { GivenLocalSettings, inventory, stackProviders } from "./Inventory.stack.ts"
import { exactTrueOf, refusalsAsConfig } from "./internal/deployment.ts"
import { localOperatorEmail } from "./internal/localOperator.ts"

/**
 * Process-wide state shared by the local stack and its tests. The stack’s own state takes precedence over the test
 * harness, so both must use this store for a test to see the resources created by deployment.
 *
 * @category constants
 */
export const localStackState = Alchemy.inMemoryState()

/**
 * Give the disposable stack a seed operator for the duration of a test deployment.
 * The site and model Workers need the same operator to found the sample organizations.
 *
 * @category combinators
 */
export const withSeedOperator = (email: string) =>
  Effect.provideService(GivenLocalSettings, { AUTH_OPERATOR_EMAILS: Redacted.make(email) })

/**
 * The app on this machine: `bun run beep infra dev` from the repository root.
 *
 * @category programs
 */
export default Alchemy.Stack(
  "inventory",
  { providers: stackProviders, state: localStackState },
  Effect.gen(function* () {
    // Only the browser journeys opt in. The ordinary disposable stack has no operator.
    const journey = yield* exactTrueOf("INVENTORY_JOURNEY_SEED")
    return yield* journey ? inventory.pipe(withSeedOperator(localOperatorEmail)) : inventory
  }).pipe(Effect.provideServiceEffect(InfraStage, InfraStage.personal), refusalsAsConfig)
)
