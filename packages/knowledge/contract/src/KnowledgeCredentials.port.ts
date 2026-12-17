/**
 * How a knowledge route learns who calls it and whether a ruling is signed: the access context answers both from the
 * request's own credential, so a route never reads an identity, a scope or a signature from a body.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as Headers from "effect/http/Headers"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { KnowledgeRefused } from "./Knowledge.rejection.ts"
import { $I } from "./internal/identity.ts"
import type { Digest } from "./values/Digest.value.ts"
import type { KeyId } from "./values/KeyId.id.ts"
import type { KnowledgeCaller } from "./values/KnowledgeCaller.value.ts"
import type { KnowledgeNeed } from "./values/KnowledgeNeed.value.ts"
import type { PasskeyAssertion } from "./values/PasskeyAssertion.value.ts"

/**
 * The members provided by `KnowledgeCredentials`.
 *
 * @category services
 */
export interface KnowledgeCredentialsShape {
  /**
   * The caller of a request that needs `need`: an agent whose bearer token carries the scope `need` takes and whose
   * consent and membership still stand, or the person its session signs in. A ruling refuses every bearer token.
   */
  readonly identify: (call: {
    readonly headers: Headers.Headers
    readonly need: KnowledgeNeed
  }) => Effect.Effect<KnowledgeCaller, KnowledgeRefused | StorageUnavailable>
  /**
   * The key that signed `digest`: the assertion verified against one of the passkeys of the person the request's
   * session signs in, with `digest` as its challenge. Refused `AssertionRefused` otherwise.
   */
  readonly signedBy: (call: {
    readonly headers: Headers.Headers
    readonly assertion: PasskeyAssertion
    readonly digest: Digest
  }) => Effect.Effect<KeyId, KnowledgeRefused | StorageUnavailable>
}

/**
 * Who calls a knowledge route, and which passkey signed its ruling. The site supplies it from the access context.
 *
 * @category services
 */
export class KnowledgeCredentials extends Context.Service<KnowledgeCredentials, KnowledgeCredentialsShape>()(
  $I.id("KnowledgeCredentials")
) {}
