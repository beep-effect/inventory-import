/**
 * {@link AccessLive} combines the D1 ports in {@link AccessAdaptersD1} with the session service and random
 * source supplied by {@link accessServices}.
 * The gateway a model call is taken through left it at move 2's hosted half: it is the usage context's
 * now (`@inventory/usage-contract/Allowance/ModelAllowance.port`), and the site's Worker provides it.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { AuditTrailStoreD1 } from "./AuditTrailStore.adapter.ts"
import { GroupStoreD1 } from "./GroupStore.adapter.ts"
import { MemberDirectoryD1 } from "./MemberDirectory.adapter.ts"
import { PeopleStoreD1 } from "./PeopleStore.adapter.ts"
import { ReaderPreferencesD1 } from "./ReaderPreferences.adapter.ts"
import { Sessions } from "./SessionIdentity.adapter.ts"

/**
 * Every access port on the database the caller provides.
 * {@link MemberDirectoryD1} resolves members, {@link PeopleStoreD1} and {@link GroupStoreD1} manage people and
 * groups, {@link AuditTrailStoreD1} records activity and {@link ReaderPreferencesD1} stores reader preferences.
 *
 * @category layers
 */
export const AccessAdaptersD1 = Layer.mergeAll(
  MemberDirectoryD1,
  PeopleStoreD1,
  GroupStoreD1,
  AuditTrailStoreD1,
  ReaderPreferencesD1
)

/**
 * Provides {@link Sessions} over the caller's ports. The Worker supplies {@link AccessAdaptersD1},
 * while fast tests supply in-memory implementations.
 *
 * @category layers
 */
export const accessServices = (build: Parameters<typeof Sessions.layer>[0]) =>
  Sessions.layer(build).pipe(Layer.provideMerge(SecureRandom.layerWebCrypto))

/**
 * The access context on D1 and Better Auth, for a build. {@link accessServices} uses the ports in
 * {@link AccessAdaptersD1}. The `Identity` middleware is not in it: the app chooses
 * one (`SessionIdentityLive` in the Worker, the header identity in tests), so neither is pulled into a build by this
 * file.
 *
 * @category layers
 */
export const AccessLive = (build: Parameters<typeof accessServices>[0]) =>
  accessServices(build).pipe(Layer.provideMerge(AccessAdaptersD1))
