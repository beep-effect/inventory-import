/**
 * What a choice becomes when it is read against the shared import as it stands now: a command to send, nothing
 * where the import reads that way already, or the reason it stays on the device.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { ChoiceHold } from "./ChoiceHold.value.ts"
import { ChoiceCommand } from "./FrozenCommand.value.ts"

/**
 * Ready: it can be sent. AlreadySo: the import reads that way without it. Held: it waits for the person
 *
 * @see {@link ChoiceBuildKind.Encoded} for the input alternatives including `"Ready"` and `"AlreadySo"`
 * @see {@link ChoiceBuild} for the cases these tags distinguish
 * @category models
 */
export const ChoiceBuildKind = LiteralKit(["Ready", "AlreadySo", "Held"]).pipe(
  $I.annotate("ChoiceBuildKind", {
    description: "Ready: it can be sent. AlreadySo: the import reads that way without it. Held: it waits for the person"
  })
)
export type ChoiceBuildKind = typeof ChoiceBuildKind.Type
export declare namespace ChoiceBuildKind {
  /**
   * The encoded value of `ChoiceBuildKind`, written out.
   *
   * @see {@link ChoiceBuildKind} for the schema that distinguishes cases such as `"Ready"` and `"AlreadySo"`
   * @category models
   */
  export type Encoded = "Ready" | "AlreadySo" | "Held"
}

class BuildReady extends S.Opaque<BuildReady, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Ready"),
    command: ChoiceCommand.annotateKey({ description: "The command to freeze before it is first sent" })
  }).pipe(
    $I.annotate("BuildReady", { description: "Nothing in the import that the person has not seen is in the way" })
  )
) {}

class BuildAlreadySo extends S.Opaque<BuildAlreadySo, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("AlreadySo") }).pipe(
    $I.annotate("BuildAlreadySo", { description: "Sending it would change nothing, so the choice is settled" })
  )
) {}

class BuildHeld extends S.Opaque<BuildHeld, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Held"),
    hold: ChoiceHold.annotateKey({ description: "What to save with the choice and show" })
  }).pipe($I.annotate("BuildHeld", { description: "The choice stays on the device until the person decides" }))
) {}

/**
 * What a choice becomes when it is read against the shared import as it stands now
 *
 * @see {@link ChoiceBuild.Encoded} for the cases, including those tagged `Ready` and `AlreadySo`
 * @category models
 */
export const ChoiceBuild = ChoiceBuildKind.mapMembers(() => Tuple.make(BuildReady, BuildAlreadySo, BuildHeld)).pipe(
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
   * @see {@link ChoiceBuild} for the schema that checks the cases, including those tagged `Ready` and `AlreadySo`
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Ready"; readonly command: ChoiceCommand.Encoded }
    | { readonly kind: "AlreadySo" }
    | { readonly kind: "Held"; readonly hold: ChoiceHold.Encoded }
}
