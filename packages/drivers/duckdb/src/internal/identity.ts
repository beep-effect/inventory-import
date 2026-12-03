/**
 * The identity composer of the duckdb driver, composed from the root of `@beep/identity/packages`, which has
 * no entry for it, so the identifiers read `@beep/duckdb/...`, as they would from one.
 *
 * @packageDocumentation
 */

import { $I } from "@beep/identity/packages"

/** Identity composer for `@beep/duckdb`. */
export const $DuckdbId = $I.compose("duckdb").$DuckdbId
