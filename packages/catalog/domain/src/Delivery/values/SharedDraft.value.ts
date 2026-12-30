/**
 * What a device keeps about sharing one draft made offline. It names the draft and its choices. The
 * file and what was chosen are kept elsewhere: a command and the reason a choice waits repeat only the values they need.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"

import { $I } from "../../internal/identity.ts"
import { ChoiceDelivery } from "./ChoiceDelivery.value.ts"
import { Sharing, SharingState } from "./Sharing.value.ts"

/**
 * One choice of the draft and how it stands with the shared import
 *
 * **Details**
 *
 * A choice keeps the opening it was made under. An import that was confirmed since takes neither it nor its Undo.
 *
 * @see {@link SharedChoice.Encoded} for the `id`, `opening` and `delivery` fields
 * @category models
 */
export class SharedChoice extends S.Opaque<SharedChoice, { readonly brand: unique symbol }>()(
  S.Struct({
    id: Uuid.annotateKey({
      description: "The choice's id in the draft, distinct from the id its command is sent under"
    }),
    opening: S.Natural.annotateKey({
      description: "How often the import had been confirmed, as far as the device knew, when the choice was made"
    }),
    delivery: ChoiceDelivery.annotateKey({ description: "How the choice stands with the shared import" })
  }).pipe(
    $I.annotate("SharedChoice", { description: "One choice of the draft and how it stands with the shared import" })
  )
) {}
export declare namespace SharedChoice {
  /**
   * The `SharedChoice` shape as it is encoded.
   *
   * @see {@link SharedChoice} for the schema that checks the `id`, `opening` and `delivery` fields
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly opening: number
    readonly delivery: ChoiceDelivery.Encoded
  }
}

/** True when the draft's own id is neither the key it is sent under nor the import it becomes. */
const ownId = ({ draftId, sharing }: { readonly draftId: string; readonly sharing: Pick<Sharing, "state"> }): boolean =>
  SharingState.match(sharing.state, {
    Private: () => true,
    Uploading: ({ key }) => draftId !== key,
    Shared: ({ importId }) => draftId !== importId,
    Refused: () => true
  })

/**
 * A draft made offline, how its file is shared and how each of its choices stands
 *
 * **Details**
 *
 * The draft's id, the upload key and the import's id are three values. A record is kept after everything in it is
 * settled: that all of it was shared is no reason to remove it.
 *
 * @see {@link SharedDraft.Encoded} for the `draftId`, `sharing`, `opening` and `choices` fields
 * @category models
 */
export class SharedDraft extends S.Opaque<SharedDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    draftId: Uuid.annotateKey({ description: "The draft's id on this device" }),
    sharing: Sharing.annotateKey({ description: "How the file is shared" }),
    opening: S.Natural.pipe(
      S.withConstructorDefault(Effect.succeed(0)),
      S.annotateKey({ description: "How often the import had been confirmed, as far as the device knows" })
    ),
    choices: S.Array(SharedChoice).annotateKey({ description: "Every choice of the draft, oldest first" })
  })
    .check(S.makeFilter(ownId, { expected: "a draft id that is neither the upload key nor the import's id" }))
    .pipe(
      $I.annotate("SharedDraft", {
        description: "A draft made offline, how its file is shared and how each of its choices stands"
      })
    )
) {}
export declare namespace SharedDraft {
  /**
   * The `SharedDraft` shape as it is encoded.
   *
   * @see {@link SharedDraft} for the schema that checks the `draftId`, `sharing`, `opening` and `choices` fields
   * @category models
   */
  export interface Encoded {
    readonly draftId: string
    readonly sharing: Sharing.Encoded
    readonly opening: number
    readonly choices: ReadonlyArray<SharedChoice.Encoded>
  }
}
