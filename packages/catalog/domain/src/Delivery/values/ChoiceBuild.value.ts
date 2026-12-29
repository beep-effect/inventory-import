/**
 * What a choice becomes when it is read against the shared import as it stands now: a command to send, or the reason
 * it stays on the device.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { DraftStanding } from "../../Draft/values/DraftStanding.value.ts"
import { $I } from "../../internal/identity.ts"
import { ChoiceCommand } from "./FrozenCommand.value.ts"

/**
 * Ready: it can be sent. CellChanged: the shared cell reads otherwise than on the device. ColumnChanged: the field
 * reads another column there. ImportClosed: the import takes no choice
 *
 * @see {@link ChoiceBuildKind.Encoded} for the input alternatives including `"Ready"` and `"CellChanged"`
 * @see {@link ChoiceBuild} for the cases these tags distinguish
 * @category models
 */
export const ChoiceBuildKind = LiteralKit(["Ready", "CellChanged", "ColumnChanged", "ImportClosed"]).pipe(
  $I.annotate("ChoiceBuildKind", {
    description:
      "Ready: it can be sent. CellChanged: the shared cell reads otherwise than on the device. ColumnChanged: the field reads another column there. ImportClosed: the import takes no choice"
  })
)
export type ChoiceBuildKind = typeof ChoiceBuildKind.Type
export declare namespace ChoiceBuildKind {
  /**
   * The encoded value of `ChoiceBuildKind`, written out.
   *
   * @see {@link ChoiceBuildKind} for the schema that distinguishes cases such as `"Ready"` and `"CellChanged"`
   * @category models
   */
  export type Encoded = "Ready" | "CellChanged" | "ColumnChanged" | "ImportClosed"
}

class BuildReady extends S.Opaque<BuildReady, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Ready"),
    command: ChoiceCommand.annotateKey({ description: "The command to freeze before it is first sent" })
  }).pipe($I.annotate("BuildReady", { description: "The shared import still reads as the person saw it" }))
) {}

class BuildCellChanged extends S.Opaque<BuildCellChanged, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("CellChanged"),
    reads: S.OptionFromNullOr(S.String).annotateKey({
      description: "What the shared cell reads now, or null when the review no longer lists the row"
    })
  }).pipe(
    $I.annotate("BuildCellChanged", { description: "The shared cell reads otherwise than when the person typed" })
  )
) {}

class BuildColumnChanged extends S.Opaque<BuildColumnChanged, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("ColumnChanged"),
    column: S.OptionFromNullOr(S.Natural).annotateKey({
      description: "The position of the column the field reads now, from 0, or null for none"
    })
  }).pipe(
    $I.annotate("BuildColumnChanged", {
      description: "The field reads another column in the import than it did on the device when the person chose"
    })
  )
) {}

class BuildImportClosed extends S.Opaque<BuildImportClosed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("ImportClosed"),
    standing: DraftStanding.annotateKey({ description: "How the import stands instead of open" })
  }).pipe($I.annotate("BuildImportClosed", { description: "The import takes no choice, for example after a confirm" }))
) {}

/**
 * What a choice becomes when it is read against the shared import as it stands now
 *
 * @see {@link ChoiceBuild.Encoded} for the cases, including those tagged `Ready` and `CellChanged`
 * @category models
 */
export const ChoiceBuild = ChoiceBuildKind.mapMembers(() =>
  Tuple.make(BuildReady, BuildCellChanged, BuildColumnChanged, BuildImportClosed)
).pipe(
  $I.annotate("ChoiceBuild", {
    description: "What a choice becomes when it is read against the shared import as it stands now"
  }),
  S.toTaggedUnion("kind")
)
export type ChoiceBuild = typeof ChoiceBuild.Type
export declare namespace ChoiceBuild {
  /**
   * The `ChoiceBuild` shape as it is encoded.
   *
   * @see {@link ChoiceBuild} for the schema that checks the cases, including those tagged `Ready` and `CellChanged`
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Ready"; readonly command: ChoiceCommand.Encoded }
    | { readonly kind: "CellChanged"; readonly reads: string | null }
    | { readonly kind: "ColumnChanged"; readonly column: number | null }
    | { readonly kind: "ImportClosed"; readonly standing: DraftStanding.Encoded }
}
