/**
 * Configures deduplication for every hosted model. A retry with the same command ID must still find the receipt
 * even months later. Delivery marks and cancelled schedules keep their separate seven-day windows.
 *
 * **Details**
 *
 * decision: 2026-11-27-retain-command-receipts
 *
 * @packageDocumentation
 */

import type { Retention } from "@alchemy.run/domain/DurableObjects"

/**
 * The retention of every model the Worker hosts: receipts for ever, the rest at the library's windows.
 *
 * @category constants
 */
export const modelRetention = { receipts: "forever" } as const satisfies Retention
