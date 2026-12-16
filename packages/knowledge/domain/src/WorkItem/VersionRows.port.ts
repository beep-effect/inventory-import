/**
 * Publication histories by work item.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"

import { $I } from "../internal/identity.ts"
import type { RowStore } from "./RowStore.port.ts"
import type { WorkItemState } from "./WorkItem.state.ts"

/**
 * Publication histories by work item.
 *
 * @category services
 */
export interface VersionRowsShape extends RowStore<WorkItemState> {}

/**
 * Publication histories by work item.
 *
 * @category services
 */
export class VersionRows extends Context.Service<VersionRows, VersionRowsShape>()($I.id("VersionRows")) {}
