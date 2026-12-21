/**
 * The {@link dailyModelCalls} limit applies to one organization per UTC day.
 * Each request names a {@link ModelCallPurpose}.
 *
 * The {@link ModelAllowanceGateway} and usage model share this contract. The catalog's memory host still writes 40 itself.
 *
 * @packageDocumentation
 */

/**
 * How many model calls one organization may take in one UTC day (decision 25: they come back at 00:00 UTC).
 *
 * @category constants
 */
export const dailyModelCalls = 40
