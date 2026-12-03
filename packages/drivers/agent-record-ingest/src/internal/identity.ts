/**
 * The identity composer of the agent-record-ingest driver, composed from the root of `@beep/identity/packages`, which has
 * no entry for it, so the identifiers read `@beep/agent-record-ingest/...`, as they would from one.
 *
 * @packageDocumentation
 */

import { $I } from "@beep/identity/packages"

/** Identity composer for `@beep/agent-record-ingest`. */
export const $AgentRecordIngestId = $I.compose("agent-record-ingest").$AgentRecordIngestId
