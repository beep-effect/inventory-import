/**
 * Capability to verify a deployed seed target and provision its single operator.
 *
 * decision: 2026-12-16-preview-and-staging-get-one-operator-kept-in-1password
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import type { SeedOperator } from "./Seed.schema.ts"

/** The only identity write the seed command may make. @category services */
export interface SeedProvisioningShape {
  readonly ensureOperator: (operator: SeedOperator) => Effect.Effect<void, CommandFailed>
}

/** Trusted operator provisioning on a deployment verified when the layer starts. @category services */
export class SeedProvisioning extends Context.Service<SeedProvisioning, SeedProvisioningShape>()(
  $I.id("SeedProvisioning")
) {}
