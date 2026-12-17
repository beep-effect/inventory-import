/**
 * The access context as the app composes it: its ports on D1, the session answer, and the random source the handlers
 * make ids with. The gateway a model call is taken through left it at move 2's hosted half: it is the usage context's
 * now (`@inventory/usage-contract/Allowance/ModelAllowance.port`), and the site's Worker provides it.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"
import type * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"

import { AuditTrailStoreD1 } from "./AuditTrailStore.adapter.ts"
import { GroupStoreD1 } from "./GroupStore.adapter.ts"
import { MemberDirectoryD1 } from "./MemberDirectory.adapter.ts"
import { PeopleStoreD1 } from "./PeopleStore.adapter.ts"
import { ReaderPreferencesD1 } from "./ReaderPreferences.adapter.ts"
import { Sessions } from "./SessionIdentity.adapter.ts"

/**
 * Every access port on the database the caller provides.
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
 * The session answer over whatever provides the ports: the D1 adapters in the Worker, the in-memory
 * twins in a fast test.
 *
 * @category layers
 */
export const accessServices = (build: {
  readonly production: boolean
  readonly postgresAuth?: boolean
  readonly trialPluginRoutes?: boolean
  readonly passkey?: boolean
  readonly authenticator?: boolean
  readonly emailCode?: boolean
  readonly profile?: O.Option<AccountEmail>
  readonly demoLinks?: boolean
  readonly sso?: boolean
  readonly widgetSiteKey?: string | undefined
}) => Sessions.layer(build).pipe(Layer.provideMerge(SecureRandom.layerWebCrypto))

/**
 * The access context on D1 and Better Auth, for a build. The `Identity` middleware is not in it: the app chooses
 * one (`SessionIdentityLive` in the Worker, the header identity in tests), so neither is pulled into a build by this
 * file.
 *
 * @category layers
 */
export const AccessLive = (build: Parameters<typeof accessServices>[0]) =>
  accessServices(build).pipe(Layer.provideMerge(AccessAdaptersD1))
