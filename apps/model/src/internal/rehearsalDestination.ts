/**
 * Inert Durable Object exports for an isolated rehearsal Worker. Each class supports only a signed restore RPC.
 *
 * @packageDocumentation
 */

/**
 * The isolated catalog restore object.
 *
 * @category services
 */
export { CatalogRehearsalTarget } from "./rehearsalEntrypoints.ts"

/**
 * The isolated usage restore object.
 *
 * @category services
 */
export { UsageRehearsalTarget } from "./rehearsalEntrypoints.ts"

/**
 * The Worker's default export, empty: it serves no HTTP request.
 *
 * @category constants
 */
export default {}
