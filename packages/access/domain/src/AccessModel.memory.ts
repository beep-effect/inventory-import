/**
 * The in-memory implementations of {@link AccessModelPorts} share one {@link MemberRowsMemory}.
 * The projection writes member rows and audit lines through {@link MemberRowStoreMemory}.
 * {@link PeopleListMemory} reads the rows and {@link AuditTrailStoreOverMemberRows} reads the lines.
 * Stories, Verify, API tests and in-memory hosts use these stores in place of D1.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import type { AccessModelPorts } from "./Access.model.ts"
import { AuditTrailStoreOverMemberRows } from "./Activity/AuditTrailStore.memory.ts"
import { MemberRowStoreMemory, MemberRowsMemory } from "./People/MemberRowStore.memory.ts"
import { PeopleListMemory } from "./People/PeopleList.memory.ts"

/**
 * The {@link AccessModelPorts} (`MemberRowStore`, `PeopleList` and `AuditTrailStore`) share one initially empty
 * `MemberRowsMemory` that a test can read.
 *
 * @see {@link MemberRowsMemory} for the state shared by the projection and both queries
 * @category layers
 */
export const AccessModelStoresMemory: Layer.Layer<AccessModelPorts | MemberRowsMemory> = Layer.mergeAll(
  MemberRowStoreMemory,
  PeopleListMemory,
  AuditTrailStoreOverMemberRows
).pipe(Layer.provideMerge(MemberRowsMemory.layer))
