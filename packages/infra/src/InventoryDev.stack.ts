/**
 * The app's own stack on this machine's local providers, empty on every start (`bun run dev:alchemy`, first the trial
 * of goals/alchemy-uptake step 5): for the personal stage `dev_<user>`, the model's Worker and its Durable Objects with
 * it. The two-reviewers journey starts it, for an empty database each run. `bun run dev` starts the same stack keeping
 * its data (`InventoryLocal.stack.ts`).
 *
 * Must not break: this entry reaches no account and writes no secret to a file. Its state is in memory, because
 * Alchemy's local state file holds the sign-in secret in plain text, and still does in the Worker's binding record
 * when the file is encrypted with a passphrase (seen 2026-11-26, written up in the goal's PLAN). The price is that
 * every start makes a new, empty database and a new secret. No secrets provider is named: a personal stage's plan
 * names no secret.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Alchemy from "alchemy"

import { InfraStage } from "./InfraStage.service.ts"
import { inventory, stackProviders } from "./Inventory.stack.ts"
import { refusalsAsConfig } from "./internal/Deployment.config.ts"

/**
 * The local stack's state: in memory, one store for the life of the process however often its layer is built. The
 * app's stack test is given it too (`apps/inventory/test/stack`), so it reads the records the deploy wrote: the
 * stack's own `state` wins over the one a test harness names.
 *
 * @category stacks
 */
export const localStackState = Alchemy.inMemoryState()

/**
 * The app on this machine: `bun run dev:alchemy` from the repository root.
 *
 * @category stacks
 */
export default Alchemy.Stack(
  "inventory",
  { providers: stackProviders, state: localStackState },
  inventory.pipe(Effect.provideServiceEffect(InfraStage, InfraStage.personal), refusalsAsConfig)
)
