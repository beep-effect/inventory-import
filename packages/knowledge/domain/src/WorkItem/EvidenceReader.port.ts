/**
 * Readable excerpts and current content digests for cited pointers.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import type { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"

import { $I } from "../internal/identity.ts"

/**
 * A source excerpt and the digest of its current contents.
 *
 * @category models
 */
export interface Excerpt {
  readonly excerpt: string
  readonly digest: Digest
  readonly author: O.Option<string>
}

/**
 * Readable excerpts and current content digests for cited pointers.
 *
 * @category services
 */
export interface EvidenceReaderShape {
  readonly open: (request: {
    readonly organizationId: OrganizationId
    readonly pointer: Pointer
  }) => Effect.Effect<O.Option<Excerpt>>
}

/**
 * Readable excerpts and current content digests for cited pointers.
 *
 * @category services
 */
export class EvidenceReader extends Context.Service<EvidenceReader, EvidenceReaderShape>()($I.id("EvidenceReader")) {}
