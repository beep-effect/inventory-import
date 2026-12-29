/**
 * How one organization stands after a pass of the relay. It holds positions and ids, never an item.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

/**
 * Gap: a change is missing. Unreadable: a change or a stored item could not be read. Differs: a fresh build does not
 * match either. Superseded: another relay took over
 *
 * @see {@link StopReason.Encoded} for the input alternatives including `"Gap"` and `"Unreadable"`
 * @category models
 */
export const StopReason = LiteralKit(["Gap", "Unreadable", "Differs", "Superseded"]).pipe(
  $I.annotate("StopReason", {
    description:
      "Gap: a change is missing. Unreadable: a change or a stored item could not be read. Differs: a fresh build does not match either. Superseded: another relay took over"
  })
)
export type StopReason = typeof StopReason.Type
export declare namespace StopReason {
  /**
   * The encoded value of `StopReason`, written out.
   *
   * @see {@link StopReason} for the schema that distinguishes cases such as `"Gap"` and `"Unreadable"`
   * @category models
   */
  export type Encoded = "Gap" | "Unreadable" | "Differs" | "Superseded"
}

/**
 * Current: checked and published. Behind: the inventory moved during the check. Stopped: it needs a new build or a
 * repair. Dropped: the inventory no longer has the organization
 *
 * @see {@link RelayOutcomeKind.Encoded} for the input alternatives including `"Current"` and `"Behind"`
 * @see {@link RelayOutcome} for the cases these tags distinguish
 * @category models
 */
export const RelayOutcomeKind = LiteralKit(["Current", "Behind", "Stopped", "Dropped"]).pipe(
  $I.annotate("RelayOutcomeKind", {
    description:
      "Current: checked and published. Behind: the inventory moved during the check. Stopped: it needs a new build or a repair. Dropped: the inventory no longer has the organization"
  })
)
export type RelayOutcomeKind = typeof RelayOutcomeKind.Type
export declare namespace RelayOutcomeKind {
  /**
   * The encoded value of `RelayOutcomeKind`, written out.
   *
   * @see {@link RelayOutcomeKind} for the schema that distinguishes cases such as `"Current"` and `"Behind"`
   * @category models
   */
  export type Encoded = "Current" | "Behind" | "Stopped" | "Dropped"
}

const whose = {
  organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the pass worked on" }))
}

class RelayCurrent extends S.Opaque<RelayCurrent, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Current"),
    ...whose,
    marker: CoverageMarker.pipe(S.annotateKey({ description: "What was published" }))
  }).pipe($I.annotate("RelayCurrent", { description: "The copy was checked against the inventory and published" }))
) {}

class RelayBehind extends S.Opaque<RelayBehind, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Behind"), ...whose }).pipe(
    $I.annotate("RelayBehind", { description: "The inventory moved during the check; the next pass goes on" })
  )
) {}

class RelayStopped extends S.Opaque<RelayStopped, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Stopped"),
    ...whose,
    reason: StopReason.pipe(S.annotateKey({ description: "Why the copy takes no more changes" }))
  }).pipe($I.annotate("RelayStopped", { description: "The copy stays as it was last published" }))
) {}

class RelayDropped extends S.Opaque<RelayDropped, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Dropped"), ...whose }).pipe(
    $I.annotate("RelayDropped", { description: "The inventory no longer has the organization, nor has the copy" })
  )
) {}

/**
 * How one organization stands after a pass of the relay
 *
 * @see {@link RelayOutcome.Encoded} for the cases tagged `Current`, `Behind`, `Stopped` and `Dropped`
 * @category models
 */
export const RelayOutcome = RelayOutcomeKind.mapMembers(() =>
  Tuple.make(RelayCurrent, RelayBehind, RelayStopped, RelayDropped)
).pipe(
  $I.annotate("RelayOutcome", { description: "How one organization stands after a pass of the relay" }),
  S.toTaggedUnion("kind")
)
export type RelayOutcome = typeof RelayOutcome.Type
export declare namespace RelayOutcome {
  /**
   * `RelayOutcome` on the wire.
   *
   * @see {@link RelayOutcome} for the schema that checks the cases tagged `Current`, `Behind`, `Stopped` and `Dropped`
   * @category models
   */
  export type Encoded =
    | {
        readonly kind: "Current"
        readonly organizationId: string
        readonly marker: CoverageMarker.Encoded
      }
    | {
        readonly kind: "Behind"
        readonly organizationId: string
      }
    | {
        readonly kind: "Stopped"
        readonly organizationId: string
        readonly reason: StopReason.Encoded
      }
    | {
        readonly kind: "Dropped"
        readonly organizationId: string
      }
}
