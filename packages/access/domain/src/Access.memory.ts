/**
 * The access context on in-memory twins of its three ports, sharing one state: a person added through the people
 * store signs in through the directory, and their audit line reads back from the audit trail, as on D1.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import type { Activity } from "@inventory/kernel/Activity"

import type { AccessPorts } from "./Access.ports.ts"
import { AuditTrailStore } from "./Activity/AuditTrailStore.port.ts"
import { PeopleStore } from "./People/PeopleStore.port.ts"
import { MemberDirectory } from "./Session/MemberDirectory.port.ts"
import { $AccessDomainId } from "./internal/identity.ts"
import type { MemoryMembership } from "./internal/memory.ts"
import { AccessMemoryRef, AccessMemoryState, MemoryAccount } from "./internal/memory.ts"

export { AccessMemoryState, MemoryAccount, MemoryMembership } from "./internal/memory.ts"
export { AccessMemoryRef } from "./internal/memory.ts"

const $I = $AccessDomainId.create("Access.memory")

// The same schema as `S.Struct({ userId, name, email }).pipe(S.decodeTo(MemoryAccount.pipe(S.toType), …))`, written
// from the account's side, since `S.encodeTo(to, t)(from)` is `to.pipe(S.decodeTo(from, t))`.
const SeedAccount = MemoryAccount.pipe(
  S.toType,
  S.encodeTo(
    S.Struct({
      userId: MemoryAccount.fields.userId,
      name: MemoryAccount.fields.name,
      email: MemoryAccount.fields.email
    }),
    SchemaTransformation.transformEffect({
      decode: (account) =>
        S.decodeEffect(EmailToFind)(account.email).pipe(
          Effect.mapBoth({
            onSuccess: (emailKey) => MemoryAccount.make({ ...account, emailKey }, { disableChecks: true }),
            onFailure: (error) => error.issue
          })
        ),
      encode: (account) => Effect.succeed({ userId: account.userId, name: account.name, email: account.email })
    })
  ),
  $I.annoteSchema("SeedAccount", {
    description: "A seeded account, preserving its email and deriving its normalized lookup key"
  })
)

/** The accounts, memberships, and audit lines supplied to the access twin. */
export class AccessSeedInput extends S.Opaque<AccessSeedInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...AccessMemoryState.fields,
    accounts: S.Array(SeedAccount).pipe(S.withDecodingDefaultTypeKey(Effect.succeed([])))
  }).pipe(
    $I.annoteSchema("AccessSeedInput", {
      description: "The twin seed boundary, normalizing account keys and filling absent tables"
    })
  )
) {}

/** The seed tables as supplied, with each table optional and lookup keys derived from email. */
export declare namespace AccessSeedInput {
  export interface Encoded {
    readonly accounts?: ReadonlyArray<{
      readonly userId: MemoryAccount.Encoded["userId"]
      readonly name: MemoryAccount.Encoded["name"]
      readonly email: MemoryAccount.Encoded["email"]
    }>
    readonly memberships?: ReadonlyArray<MemoryMembership.Encoded>
    readonly lines?: ReadonlyArray<Activity>
  }
}

/** The input to the in-memory twins. */
export type AccessSeed = AccessSeedInput.Encoded

/**
 * The three ports in memory, starting from `seed`. Also provides the state itself, so a test can read what was
 * written.
 *
 * @category layers
 */
export const accessMemory = (seed?: AccessSeedInput.Encoded): Layer.Layer<AccessPorts | AccessMemoryRef> =>
  Layer.mergeAll(MemberDirectory.memory, PeopleStore.memory, AuditTrailStore.memory).pipe(
    Layer.provideMerge(
      Layer.unwrap(
        S.decodeEffect(AccessSeedInput)({ ...seed }).pipe(
          Effect.map((state) => AccessMemoryRef.layer(AccessMemoryState.make(state))),
          Effect.orDie
        )
      )
    )
  )
