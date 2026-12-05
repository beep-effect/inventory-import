/**
 * Isolated setup options shared by the infra command tests and its documentation examples.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { SetupOptions } from "../../src/commands/Infra/InfraSetup.schema.ts"
import { setupOptions } from "../../src/commands/Infra/InfraSetup.schema.ts"

/** Configure the test-stage profiles without selecting either cloud account. */
export const options = (over: Partial<SetupOptions> = {}): SetupOptions =>
  setupOptions({
    sizes: ["test-stage"],
    dryRun: false,
    user: "ben",
    vault: O.none(),
    previewAccount: O.none(),
    productionAccount: O.none(),
    previewProfile: "inventory-preview",
    productionProfile: "inventory-production",
    approver: O.none(),
    ...over
  })
