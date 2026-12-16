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

import * as Alchemy from "alchemy"

import { InfraStage } from "./InfraStage.service.ts"
import { inventory, stackProviders } from "./Inventory.stack.ts"
import { refusalsAsConfig } from "./internal/deployment.ts"

/**
 * Process-wide state shared by the local stack and its tests. The stack’s own state takes precedence over the test
 * harness, so both must use this store for a test to see the resources created by deployment.
 *
 * @category constants
 */
export const localStackState = Alchemy.inMemoryState()

/**
 * The app on this machine: `bun run beep infra dev` from the repository root.
 *
 * @category programs
 */
export default Alchemy.Stack(
  "inventory",
  { providers: stackProviders, state: localStackState },
  inventory.pipe(Effect.provideServiceEffect(InfraStage, InfraStage.personal), refusalsAsConfig)
)
