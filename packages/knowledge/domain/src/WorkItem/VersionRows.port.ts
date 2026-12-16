/**
 * Publication histories by work item.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"

import { $I } from "../internal/identity.ts"
import type { RowStore } from "../internal/rowStore.ts"
import type { WorkItemState } from "./WorkItem.state.ts"

/**
 * Publication histories by work item.
 *
 * @category services
 */
export class VersionRows extends Context.Service<VersionRows, RowStore<WorkItemState>>()($I.id("VersionRows")) {}
