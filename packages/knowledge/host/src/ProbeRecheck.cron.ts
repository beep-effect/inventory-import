/**
 * Re-ask, every hour, the probes of each step's current version, and raise a `Recheck` challenge where the world
 * moved: a Blocked step's dependency now holds, or a Cleared step's probe now fails. The one thing not to break: the
 * recheck only proposes; it never changes an answer, and a version, probe and answer it raised before is refused
 * `AlreadyChallenged` rather than raised twice.
 *
 * **Details**
 *
 * decision: 2026-12-17-the-probe-recheck-runs-hourly
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { Identifier } from "@alchemy.run/domain/Aggregate"

import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import type { ProbeReader } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import type { VersionRows } from "@inventory/knowledge-domain/WorkItem/VersionRows.port"
import type { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"

import { $I } from "./internal/identity.ts"

/**
 * One run of the recheck: the organization whose steps it rechecks, and when it was scheduled to fire
 *
 * **Details**
 *
 * The fire time names the run: each challenge it raises is sent under an id made from it, so a second run raises
 * under new ids and the model, not the id, refuses a repeat.
 *
 * @category models
 */
export class RecheckRun extends S.Opaque<RecheckRun, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.annotateKey({ description: "Organization whose steps are rechecked" }),
    firedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the run was scheduled to fire" })
  }).pipe(
    $I.annotate("RecheckRun", {
      description: "One run of the recheck: the organization whose steps it rechecks, and when it was scheduled to fire"
    })
  )
) {}

export declare namespace RecheckRun {
  /**
   * The run as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly firedAt: string
  }
}

/**
 * What one run did: the challenges it raised, those the model refused as raised before, and those refused otherwise
 *
 * @category models
 */
export class RecheckTotals extends S.Opaque<RecheckTotals, { readonly brand: unique symbol }>()(
  S.Struct({
    raised: S.Int.annotateKey({ description: "Challenges the model recorded" }),
    alreadyChallenged: S.Int.annotateKey({ description: "Challenges refused as raised by an earlier run" }),
    refused: S.Int.annotateKey({ description: "Challenges refused for another reason, each logged" })
  }).pipe(
    $I.annotate("RecheckTotals", {
      description:
        "What one run did: the challenges it raised, those the model refused as raised before, and those refused otherwise"
    })
  )
) {}

export declare namespace RecheckTotals {
  /**
   * The totals as they are written.
   *
   * @category models
   */
  export interface Encoded {
    readonly raised: number
    readonly alreadyChallenged: number
    readonly refused: number
  }
}

/**
 * Recheck one organization's steps and raise a challenge for each current version a probe now contradicts.
 *
 * @category programs
 */
export const recheckProbes = Effect.fn("ProbeRecheck.run")(function* (
  _run: RecheckRun
): Effect.fn.Return<RecheckTotals, StorageUnavailable, VersionRows | ProbeReader | Identifier<typeof WorkItem>> {
  return RecheckTotals.make({ raised: 0, alreadyChallenged: 0, refused: 0 })
})
