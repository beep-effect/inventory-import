/**
 * The organization row that Better Auth needs when it reads organizations outside D1.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { MemberRowWrite } from "./values/MemberRowWrite.value.ts"

/**
 * Ensures Better Auth can read the organization named by a `Founded` {@link MemberRowWrite}.
 * A repeated write keeps the stored row.
 *
 * @category services
 */
export interface OrganizationMirrorShape {
  readonly founded: (
    row: Extract<MemberRowWrite, { readonly _tag: "Founded" }>
  ) => Effect.Effect<void, StorageUnavailable>
}

/**
 * The organization row outside the D1 roster's transaction.
 *
 * @category services
 */
export class OrganizationMirror extends Context.Service<OrganizationMirror, OrganizationMirrorShape>()(
  $I.id("OrganizationMirror")
) {
  /** Better Auth reads the D1 anchor directly on a D1 stage. */
  static readonly none = Layer.sync(OrganizationMirror, () => {
    const founded: OrganizationMirrorShape["founded"] = () => Effect.void
    return OrganizationMirror.of({ founded })
  })
}
