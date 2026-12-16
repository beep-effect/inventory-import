/**
 * In-memory ProposalRows storage for one model host.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import { makeRows } from "../internal/rowStore.ts"
import type { ReviewStream } from "./ProposalRows.port.ts"
import { ProposalRows } from "./ProposalRows.port.ts"

/**
 * Store ProposalRows in a fresh map for each host.
 *
 * @category layers
 */
export const ProposalRowsMemory = Layer.effect(ProposalRows, makeRows<ReviewStream>())
