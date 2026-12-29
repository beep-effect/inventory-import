/**
 * The one thing a device does next to bring a draft to its shared import. It is worked out from the saved record
 * alone, so a reload goes on where the last run stopped.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { RequestId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { FrozenCommand } from "./FrozenCommand.value.ts"

/**
 * Rest: nothing to send. Upload: send the file. Build: read the import and make the choice's command. Send: send that
 * command. Withdraw: stop it. TakeBack: read the import and make the command that takes the choice back. SendTakeBack:
 * send that one
 *
 * @see {@link NextDeliveryKind.Encoded} for the input alternatives including `"Rest"` and `"Upload"`
 * @see {@link NextDelivery} for the cases these tags distinguish
 * @category models
 */
export const NextDeliveryKind = LiteralKit([
  "Rest",
  "Upload",
  "Build",
  "Send",
  "Withdraw",
  "TakeBack",
  "SendTakeBack"
]).pipe(
  $I.annotate("NextDeliveryKind", {
    description:
      "Rest: nothing to send. Upload: send the file. Build: read the import and make the choice's command. Send: send that command. Withdraw: stop it. TakeBack: read the import and make the command that takes the choice back. SendTakeBack: send that one"
  })
)
export type NextDeliveryKind = typeof NextDeliveryKind.Type
export declare namespace NextDeliveryKind {
  /**
   * The encoded value of `NextDeliveryKind`, written out.
   *
   * @see {@link NextDeliveryKind} for the schema that distinguishes cases such as `"Rest"` and `"Upload"`
   * @category models
   */
  export type Encoded = "Rest" | "Upload" | "Build" | "Send" | "Withdraw" | "TakeBack" | "SendTakeBack"
}

/**
 * Settled: everything is shared. Paused: the person has not chosen to resume. Waiting: the person has to act first
 *
 * @see {@link RestReason.Encoded} for the input alternatives including `"Settled"` and `"Paused"`
 * @category models
 */
export const RestReason = LiteralKit(["Settled", "Paused", "Waiting"]).pipe(
  $I.annotate("RestReason", {
    description:
      "Settled: everything is shared. Paused: the person has not chosen to resume. Waiting: the person has to act first"
  })
)
export type RestReason = typeof RestReason.Type
export declare namespace RestReason {
  /**
   * The encoded value of `RestReason`, written out.
   *
   * @see {@link RestReason} for the schema that distinguishes cases such as `"Settled"` and `"Paused"`
   * @category models
   */
  export type Encoded = "Settled" | "Paused" | "Waiting"
}

const choice = {
  choice: Uuid.annotateKey({ description: "The choice's id in the draft" })
}
const target = {
  importId: ImportId.annotateKey({ description: "The shared import to read" })
}
const sent = {
  sent: FrozenCommand.annotateKey({ description: "The command and its id, as they were first sent" })
}

class NextRest extends S.Opaque<NextRest, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Rest"),
    why: RestReason.annotateKey({ description: "Why nothing is sent" })
  }).pipe($I.annotate("NextRest", { description: "Nothing is sent now" }))
) {}

class NextUpload extends S.Opaque<NextUpload, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Upload"),
    key: UploadKey.annotateKey({ description: "The key saved for this attempt" })
  }).pipe($I.annotate("NextUpload", { description: "Begin the upload under its key, then send its pieces" }))
) {}

class NextBuild extends S.Opaque<NextBuild, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Build"),
    ...choice,
    ...target,
    after: S.OptionFromNullOr(FrozenCommand).annotateKey({
      description: "The last accepted command, whose outcome the read must hold, or null before the first"
    })
  }).pipe($I.annotate("NextBuild", { description: "Read the import afresh and make the choice's command from it" }))
) {}

class NextSend extends S.Opaque<NextSend, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Send"), ...choice, ...sent }).pipe(
    $I.annotate("NextSend", { description: "Send the saved command, for the first time or again" })
  )
) {}

class NextWithdraw extends S.Opaque<NextWithdraw, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Withdraw"),
    ...choice,
    ...sent,
    withdrawal: RequestId.annotateKey({ description: "The saved id every send of the withdrawal carries" })
  }).pipe($I.annotate("NextWithdraw", { description: "Send the withdrawal, for the first time or again" }))
) {}

class NextTakeBack extends S.Opaque<NextTakeBack, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("TakeBack"),
    ...choice,
    ...target,
    sent: FrozenCommand.annotateKey({ description: "The choice's own command, whose outcome the read must hold" }),
    change: Change.check(S.isGreaterThanOrEqualTo(1)).annotateKey({ description: "The change to take back" })
  }).pipe(
    $I.annotate("NextTakeBack", { description: "Read the import afresh and make the command that takes it back" })
  )
) {}

class NextSendTakeBack extends S.Opaque<NextSendTakeBack, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("SendTakeBack"),
    ...choice,
    undo: FrozenCommand.annotateKey({ description: "The take-back and its id, as they were first sent" })
  }).pipe($I.annotate("NextSendTakeBack", { description: "Send the saved take-back, for the first time or again" }))
) {}

/**
 * The one thing a device does next to bring a draft to its shared import
 *
 * @see {@link NextDelivery.Encoded} for the cases, including those tagged `Rest` and `Upload`
 * @category models
 */
export const NextDelivery = NextDeliveryKind.mapMembers(() =>
  Tuple.make(NextRest, NextUpload, NextBuild, NextSend, NextWithdraw, NextTakeBack, NextSendTakeBack)
).pipe(
  $I.annotate("NextDelivery", {
    description: "The one thing a device does next to bring a draft to its shared import"
  }),
  S.toTaggedUnion("kind")
)
export type NextDelivery = typeof NextDelivery.Type
export declare namespace NextDelivery {
  /**
   * The `NextDelivery` shape as it is encoded.
   *
   * @see {@link NextDelivery} for the schema that checks the cases, including those tagged `Rest` and `Upload`
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Rest"; readonly why: RestReason.Encoded }
    | { readonly kind: "Upload"; readonly key: string }
    | {
        readonly kind: "Build"
        readonly choice: string
        readonly importId: string
        readonly after: FrozenCommand.Encoded | null
      }
    | { readonly kind: "Send"; readonly choice: string; readonly sent: FrozenCommand.Encoded }
    | {
        readonly kind: "Withdraw"
        readonly choice: string
        readonly sent: FrozenCommand.Encoded
        readonly withdrawal: string
      }
    | {
        readonly kind: "TakeBack"
        readonly choice: string
        readonly importId: string
        readonly sent: FrozenCommand.Encoded
        readonly change: number
      }
    | { readonly kind: "SendTakeBack"; readonly choice: string; readonly undo: FrozenCommand.Encoded }
}
