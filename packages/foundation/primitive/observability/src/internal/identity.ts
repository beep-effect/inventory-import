/**
 * The identity composer of the observability library (primitive), composed from the root of `@beep/identity/packages`, which has
 * no entry for it, so the identifiers read `@beep/observability/...`, as they would from one.
 *
 * @packageDocumentation
 */

import { $I } from "@beep/identity/packages"

/** Identity composer for `@beep/observability`. */
export const $ObservabilityId = $I.compose("observability").$ObservabilityId
