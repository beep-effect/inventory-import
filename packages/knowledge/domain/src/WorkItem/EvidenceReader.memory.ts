/**
 * Readable excerpts and current content digests for cited pointers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Layer from "effect/Layer"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"

import type { EvidenceReaderShape, Excerpt } from "./EvidenceReader.port.ts"
import { EvidenceReader } from "./EvidenceReader.port.ts"

/**
 * Supply EvidenceReader from the host's fixtures.
 *
 * @category layers
 */
export const EvidenceReaderMemory = (
  fixtures: ReadonlyArray<Excerpt & { readonly organizationId: OrganizationId; readonly pointer: Pointer }>
) =>
  Layer.sync(EvidenceReader, () => {
    const open: EvidenceReaderShape["open"] = Effect.fn("EvidenceReader.open")((request) =>
      Effect.succeed(
        A.findFirst(
          fixtures,
          (x) => x.organizationId === request.organizationId && Eq.equals(x.pointer, request.pointer)
        )
      )
    )
    return EvidenceReader.of({ open })
  })
