/**
 * Inert Durable Object exports for an isolated rehearsal Worker. Each class supports only a signed restore RPC.
 * @packageDocumentation
 */

import { DurableObject } from "cloudflare:workers"

import type { RehearsalBindings, RehearsalRestoreReceipt, RehearsalRestoreRequest } from "./rehearsalEntrypoints.ts"
import { restoreRehearsalObject } from "./rehearsalEntrypoints.ts"

/** The isolated catalog restore object.
 * @category services
 */
export class CatalogRehearsalTarget extends DurableObject<RehearsalBindings> {
  restoreRehearsal(request: RehearsalRestoreRequest): Promise<RehearsalRestoreReceipt> {
    return restoreRehearsalObject({ model: "Catalog", request, ctx: this.ctx, env: this.env })
  }
}

/** The isolated usage restore object.
 * @category services
 */
export class UsageRehearsalTarget extends DurableObject<RehearsalBindings> {
  restoreRehearsal(request: RehearsalRestoreRequest): Promise<RehearsalRestoreReceipt> {
    return restoreRehearsalObject({ model: "Usage", request, ctx: this.ctx, env: this.env })
  }
}

export default {}
