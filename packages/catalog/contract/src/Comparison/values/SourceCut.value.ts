/**
 * Where an organization's change log stands, and what the inventory held at that moment.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { OrganizationId } from "@inventory/kernel/Ids"

import { Count } from "../../Item/values/Count.value.ts"
import { $I } from "../../internal/identity.ts"
import { ComparisonDigest } from "./ComparisonDigest.value.ts"
import { ComparisonSourceId } from "./ComparisonSourceId.id.ts"
import { LogPosition } from "./LogPosition.value.ts"

/**
 * Where an organization's change log stands now
 *
 * @see {@link ScopeHead.Encoded} for fields such as `organizationId` and `source`
 * @category models
 */
export class ScopeHead extends S.Opaque<ScopeHead, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the log is read for" })),
    source: ComparisonSourceId.pipe(S.annotateKey({ description: "The log the position belongs to" })),
    position: LogPosition.pipe(
      S.annotateKey({ description: "The organization's latest change; 0 when nothing has changed yet" })
    )
  }).pipe($I.annotate("ScopeHead", { description: "Where an organization's change log stands now" }))
) {}
export declare namespace ScopeHead {
  /**
   * `ScopeHead` on the wire.
   *
   * @see {@link ScopeHead} for the schema that checks fields such as `organizationId` and `source`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly source: string
    readonly position: number
  }
}

/**
 * What the inventory held for an organization at one position of its change log
 *
 * **Details**
 *
 * The count alone proves nothing: a copy that missed a new cost has the right number of items. The digest tells the
 * two apart.
 *
 * @see {@link SourceCut.Encoded} for fields such as `count` and `digest`
 * @category models
 */
export class SourceCut extends S.Opaque<SourceCut, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ScopeHead.fields,
    count: Count.pipe(S.annotateKey({ description: "How many items were stored; 0 for an organization with none" })),
    digest: ComparisonDigest.pipe(S.annotateKey({ description: "The digest of those items" }))
  }).pipe(
    $I.annotate("SourceCut", {
      description: "What the inventory held for an organization at one position of its change log"
    })
  )
) {}
export declare namespace SourceCut {
  /**
   * `SourceCut` on the wire.
   *
   * @see {@link SourceCut} for the schema that checks fields such as `count` and `digest`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly source: string
    readonly position: number
    readonly count: number
    readonly digest: string
  }
}
