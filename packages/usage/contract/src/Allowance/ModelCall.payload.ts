/**
 * What the rest of the app may know of a model call before it is taken: how many one organization may take in a UTC
 * day. What a call is for is `ModelCallPurpose` (`values/ModelCallPurpose.value.ts`). The usage model's `TakeCall` is
 * sent with these, and the usage model reads them from the contract alone.
 *
 * The only copy since move 2's hosted half: the `ModelAllowance` gateway beside it (`ModelAllowance.port.ts`) asks
 * with these, and the access context's copy went with its old count. The catalog's memory host still writes 40 itself.
 *
 * @packageDocumentation
 */
/** How many model calls one organization may take in one UTC day (decision 25: they come back at 00:00 UTC). */
export const dailyModelCalls = 40

import { $UsageContractId } from "../internal/identity.ts"

/** Probe: closes an import cycle with the identity module. */
export const probeId = $UsageContractId
