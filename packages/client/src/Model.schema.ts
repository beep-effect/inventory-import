/**
 * What a model's press sends beside its input, and what a prediction is given: the command id made once per press
 * (`Sent`), and the time, version, command id and member a prediction reads (`PredictAt`). The one thing not to break:
 * their identifiers, `@inventory/client/Model/Sent` and `@inventory/client/Model/PredictAt`, keep their bytes.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { RequestId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { $I } from "./internal/identity.ts"

/**
 * The command id made once per press.
 *
 * **Details**
 *
 * What a press sends beside its input: the command's id, made once at the press. The library takes it as
 * `commandId`; it is the kernel's `RequestId`, the key the kit already makes once per action a person takes.
 *
 * @see {@link Sent.Encoded} for the `commandId` field
 * @see {@link RequestId} for the identifier used for `commandId`
 * @category models
 */
export class Sent extends S.Opaque<Sent, { readonly brand: unique symbol }>()(
  S.Struct({ commandId: RequestId.annotateKey({ description: "The id made once for this press" }) }).pipe(
    $I.annotate("Sent", {
      description: "The command id made once per press."
    })
  )
) {}
export declare namespace Sent {
  /**
   * Command metadata as encoded by `Sent`.
   *
   * @see {@link Sent} for the schema that checks the `commandId` field
   * @category models
   */
  export interface Encoded {
    readonly commandId: RequestId.Encoded
  }
}

/**
 * The timestamp, version, command id and member for a press's prediction.
 *
 * **Details**
 *
 * What a prediction is given beside the state and the input, as the server gives `decide` (the library's
 * `PredictOptions`, less `context`): the time, the key's version, the press's command id, and the page's member, from
 * whom the web package builds the actor its command's middleware would provide (`context`).
 *
 * @see {@link PredictAt.Encoded} for fields such as `now` and `version`
 * @category models
 */
export class PredictAt extends S.Opaque<PredictAt, { readonly brand: unique symbol }>()(
  S.Struct({
    now: S.DateTimeUtc.annotateKey({ description: "When the press was made" }),
    version: S.Finite.annotateKey({ description: "The key's version before this predicted command" }),
    commandId: RequestId.annotateKey({ description: "The id sent with this press" }),
    member: S.Option(Member).annotateKey({ description: "The page member who supplies the prediction actor" })
  }).pipe(
    $I.annotate("PredictAt", {
      description: "The timestamp, version, command id and member for a press's prediction."
    })
  )
) {}
export declare namespace PredictAt {
  /**
   * Prediction metadata as encoded by `PredictAt`.
   *
   * @see {@link PredictAt} for the schema that checks fields such as `now` and `version`
   * @category models
   */
  export interface Encoded {
    readonly now: DateTime.Utc
    readonly version: number
    readonly commandId: RequestId.Encoded
    readonly member: O.Option<Member.Encoded>
  }
}
