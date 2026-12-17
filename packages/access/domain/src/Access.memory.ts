/**
 * The {@link accessMemory} layer supplies the four {@link AccessPorts}, sharing one state: a person added through
 * the people store signs in through the directory, and their audit line reads back from the audit trail, as on D1.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import type { Activity } from "@inventory/kernel/Activity"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

import type { AccessPorts } from "./Access.ports.ts"
import type { MemoryMembership } from "./AccessState.memory.ts"
import { AccessMemoryRef, AccessMemoryState, SeedAccount, emptyTable } from "./AccessState.memory.ts"
import { AuditTrailStore } from "./Activity/AuditTrailStore.port.ts"
import { GroupStore } from "./People/GroupStore.port.ts"
import { PeopleStore } from "./People/PeopleStore.port.ts"
import { MemberDirectory } from "./Session/MemberDirectory.port.ts"
import { $I } from "./internal/identity.ts"

export {
  /**
   * The access tables in memory, initially empty
   *
   * @see {@link AccessMemoryRef} for the shared reference to these tables
   * @category models
   */
  AccessMemoryState
} from "./AccessState.memory.ts"
export {
  /**
   * How a membership row stands to a sign-in account
   *
   * @see {@link MemoryMembership} for the row that carries the link
   * @category models
   */
  MembershipLink
} from "./AccessState.memory.ts"
export {
  /**
   * A sign-in account and its normalized lookup key
   *
   * @see {@link SeedAccount} for how the email lookup key is derived
   * @category models
   */
  MemoryAccount
} from "./AccessState.memory.ts"
export {
  /**
   * A membership row in the access twin
   *
   * **Details**
   *
   * The row records whether the member has a linked account, has no account link or has been removed.
   *
   * @see {@link AccessMemoryState} for the tables that hold memberships and accounts
   * @category models
   */
  MemoryMembership
} from "./AccessState.memory.ts"
export {
  /**
   * The reference through which the in-memory services share one {@link AccessMemoryState}.
   *
   * @category services
   */
  AccessMemoryRef
} from "./AccessState.memory.ts"

/**
 * The twin seed boundary, normalizing account keys and filling absent tables
 *
 * **Details**
 *
 * The access twin starts with the tables defined by {@link AccessMemoryState}. For each account supplied,
 * {@link SeedAccount} derives the normalized lookup key from the email address. Missing tables start empty.
 *
 * @see {@link AccessSeedInput.Encoded} for the tables a test can supply to the access services
 * @category models
 */
export class AccessSeedInput extends S.Opaque<AccessSeedInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...AccessMemoryState.fields,
    accounts: emptyTable(SeedAccount)
  }).pipe(
    $I.annotate("AccessSeedInput", {
      description: "The twin seed boundary, normalizing account keys and filling absent tables"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace AccessSeedInput {
  /**
   * The optional seed tables supplied to the in-memory services. Email lookup keys are derived during decoding.
   *
   * @see {@link AccessSeedInput} for how missing tables and account keys are filled in
   * @category models
   */
  export interface Encoded {
    readonly accounts?: ReadonlyArray<SeedAccount.Encoded>
    readonly memberships?: ReadonlyArray<MemoryMembership.Encoded>
    readonly lines?: ReadonlyArray<Activity>
    readonly memberRowsWritten?: ReadonlyArray<OrganizationId.Encoded>
  }
}

/**
 * The input to {@link accessMemory} before {@link AccessSeedInput} fills in missing tables.
 *
 * @category models
 */
export type AccessSeed = AccessSeedInput.Encoded

/**
 * The four {@link AccessPorts} in memory, starting from {@link AccessSeedInput}. Tests can inspect writes through
 * the shared {@link AccessMemoryRef}.
 *
 * @category constructors
 */
export const accessMemory = (seed?: AccessSeedInput.Encoded): Layer.Layer<AccessPorts | AccessMemoryRef> =>
  Layer.mergeAll(MemberDirectory.memory, PeopleStore.memory, GroupStore.memory, AuditTrailStore.memory).pipe(
    Layer.provideMerge(
      Layer.unwrap(
        AccessSeedInput.decodeEffect({ ...seed }).pipe(
          Effect.catchTag("SchemaError", () => Effect.die(Invariant.make({ message: "Invalid access memory seed" }))),
          Effect.map((state) => AccessMemoryRef.layer(AccessMemoryState.make(state)))
        )
      )
    )
  )
