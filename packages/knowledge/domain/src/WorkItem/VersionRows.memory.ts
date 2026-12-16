/**
 * In-memory VersionRows storage for one model host.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import { makeRows } from "../internal/rowStore.ts"
import { VersionRows } from "./VersionRows.port.ts"
import type { WorkItemState } from "./WorkItem.state.ts"

/**
 * Store VersionRows in a fresh map for each host.
 *
 * @category layers
 */
export const VersionRowsMemory = Layer.effect(VersionRows, makeRows<WorkItemState>())
