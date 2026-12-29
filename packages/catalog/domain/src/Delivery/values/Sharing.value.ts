/**
 * How far a draft made offline has come on its way to a shared import, and whether sending is paused.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"

import { $I } from "../../internal/identity.ts"

/**
 * Private: only this device has the file. Uploading: it is on its way. Shared: it is an import. Refused: the server
 * will not take it
 *
 * @see {@link SharingKind.Encoded} for the input alternatives including `"Private"` and `"Uploading"`
 * @see {@link SharingState} for the cases these tags distinguish
 * @category models
 */
export const SharingKind = LiteralKit(["Private", "Uploading", "Shared", "Refused"]).pipe(
  $I.annotate("SharingKind", {
    description:
      "Private: only this device has the file. Uploading: it is on its way. Shared: it is an import. Refused: the server will not take it"
  })
)
export type SharingKind = typeof SharingKind.Type
export declare namespace SharingKind {
  /**
   * The encoded value of `SharingKind`, written out.
   *
   * @see {@link SharingKind} for the schema that distinguishes cases such as `"Private"` and `"Uploading"`
   * @category models
   */
  export type Encoded = "Private" | "Uploading" | "Shared" | "Refused"
}

/**
 * Why the server will not take the file: what is wrong with it, or a key that belongs to another file
 *
 * @see {@link SharingRefusal.Encoded} for the cases tagged `FileProblem` and `UploadKeyReused`
 * @category models
 */
export const SharingRefusal = S.Union([FileProblem, UploadKeyReused]).pipe(
  $I.annotate("SharingRefusal", {
    description: "Why the server will not take the file: what is wrong with it, or a key that belongs to another file"
  }),
  S.toTaggedUnion("_tag")
)
export type SharingRefusal = typeof SharingRefusal.Type
export declare namespace SharingRefusal {
  /**
   * The `SharingRefusal` shape as it is encoded.
   *
   * @see {@link SharingRefusal} for the schema that checks the cases tagged `FileProblem` and `UploadKeyReused`
   * @category models
   */
  export type Encoded = FileProblem.Encoded | UploadKeyReused.Encoded
}

class SharingPrivate extends S.Opaque<SharingPrivate, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Private") }).pipe(
    $I.annotate("SharingPrivate", { description: "Nothing of the file has been sent" })
  )
) {}

class SharingUploading extends S.Opaque<SharingUploading, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Uploading"),
    key: UploadKey.annotateKey({ description: "The key of the attempt under way, saved before its first send" }),
    uploadId: S.OptionFromNullOr(ImportId).annotateKey({
      description: "The upload the key is bound to, once an answer named it"
    })
  }).pipe($I.annotate("SharingUploading", { description: "The file is on its way, or its outcome is unknown" }))
) {}

class SharingShared extends S.Opaque<SharingShared, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Shared"),
    importId: ImportId.annotateKey({ description: "The shared import the file became" })
  }).pipe(
    $I.annotate("SharingShared", { description: "The file is a shared import. The choices may still be on their way" })
  )
) {}

class SharingRefused extends S.Opaque<SharingRefused, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Refused"),
    reason: SharingRefusal.annotateKey({ description: "Why the server will not take the file" })
  }).pipe($I.annotate("SharingRefused", { description: "The server will not take the file as it is" }))
) {}

/**
 * How a draft made offline stands with the server
 *
 * @see {@link SharingState.Encoded} for the cases tagged `Private`, `Uploading`, `Shared` and `Refused`
 * @category models
 */
export const SharingState = SharingKind.mapMembers(() =>
  Tuple.make(SharingPrivate, SharingUploading, SharingShared, SharingRefused)
).pipe(
  $I.annotate("SharingState", { description: "How a draft made offline stands with the server" }),
  S.toTaggedUnion("kind")
)
export type SharingState = typeof SharingState.Type
export declare namespace SharingState {
  /**
   * The `SharingState` shape as it is encoded.
   *
   * @see {@link SharingState} for the schema that checks the cases tagged `Private`, `Uploading`, `Shared` and `Refused`
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Private" }
    | { readonly kind: "Uploading"; readonly key: string; readonly uploadId: string | null }
    | { readonly kind: "Shared"; readonly importId: string }
    | { readonly kind: "Refused"; readonly reason: SharingRefusal.Encoded }
}

/**
 * A draft's sharing state, with the pause beside it
 *
 * **Details**
 *
 * The pause is no state of its own: it stops every send wherever the draft stands, and leaves where it stands alone.
 * It is stored, so it is there after a reload, and only the person's choice to resume ends it.
 *
 * @see {@link Sharing.Encoded} for the `state` and `paused` fields
 * @category models
 */
export class Sharing extends S.Opaque<Sharing, { readonly brand: unique symbol }>()(
  S.Struct({
    state: SharingState.annotateKey({ description: "How the draft stands with the server" }),
    paused: S.Boolean.pipe(
      S.annotateKey({ description: "Whether nothing is sent until the person chooses to resume" }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe($I.annotate("Sharing", { description: "A draft's sharing state, with the pause beside it" }))
) {}
export declare namespace Sharing {
  /**
   * The `Sharing` shape as it is encoded.
   *
   * @see {@link Sharing} for the schema that checks the `state` and `paused` fields
   * @category models
   */
  export interface Encoded {
    readonly state: SharingState.Encoded
    readonly paused: boolean
  }
}
