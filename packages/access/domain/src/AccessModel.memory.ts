/**
 * The access model's ports share one {@link MemberRowsMemory}. `MemberRows` writes its rows and lines to the twin
 * (`MemberRowStore.memory.ts`), and `People` and `AuditTrail` read them back from it, as on D1 the queries read what the
 * projection wrote. What a story, Verify, an Api test and a host in memory give the model's Layer in place of D1.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import type { AccessModelPorts } from "./Access.model.ts"
import { AuditTrailStoreOverMemberRows } from "./Activity/AuditTrailStore.memory.ts"
import { MemberRowStoreMemory, MemberRowsMemory } from "./People/MemberRowStore.memory.ts"
import { PeopleListMemory } from "./People/PeopleList.memory.ts"

/**
 * `MemberRowStore`, `PeopleList` and `AuditTrailStore` in memory over one empty `MemberRowsMemory`, which a test reads.
 *
 * @see {@link MemberRowsMemory} for the state shared by the projection and both queries
 * @category layers
 */
export const AccessModelStoresMemory: Layer.Layer<AccessModelPorts | MemberRowsMemory> = Layer.mergeAll(
  MemberRowStoreMemory,
  PeopleListMemory,
  AuditTrailStoreOverMemberRows
).pipe(Layer.provideMerge(MemberRowsMemory.layer))
