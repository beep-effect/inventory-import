/**
 * The day's allowance of model calls, as the catalog needs it: one call taken before a model is asked. The allowance
 * is the usage context's to keep; the host translates (`ModelAllowanceViaUsage`), so nothing here knows how many
 * calls a day there are or where they are counted.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { CurrentActor } from "@inventory/kernel/Actor"

import { CatalogModelPurpose } from "./values/CatalogModelPurpose.value.ts"

/** The two answers to taking a call. */
export const AllowanceAnswerKind = LiteralKit(["taken", "usedUp"]).annotate({
  identifier: "CatalogAllowanceAnswerKind",
  description: "A call was taken, or the day's calls are used"
})
/** The decoded value of `AllowanceAnswerKind`. */
export type AllowanceAnswerKind = typeof AllowanceAnswerKind.Type
/** `AllowanceAnswerKind` on the wire. */
export declare namespace AllowanceAnswerKind {
  export type Encoded = "taken" | "usedUp"
}

class Taken extends S.Opaque<Taken, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("taken") }).annotate({
    identifier: "CatalogAllowanceTaken",
    description: "One call was taken from the day's allowance"
  })
) {}

class UsedUp extends S.Opaque<UsedUp, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("usedUp"),
    reason: S.String.pipe(
      S.annotateKey({ description: "That the day's calls are used, in the words an answer begins with" })
    )
  }).annotate({ identifier: "CatalogAllowanceUsedUp", description: "The day's calls are used: the rules answer" })
) {}

/** Whether a call was taken: the catalog's own union of the access context's two cases. */
export const AllowanceAnswer = AllowanceAnswerKind.mapMembers(() => Tuple.make(Taken, UsedUp)).pipe(
  S.annotate({ identifier: "CatalogAllowanceAnswer", description: "Whether a model call was taken" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `AllowanceAnswer`. */
export type AllowanceAnswer = typeof AllowanceAnswer.Type

/** A call was taken. */
export const taken: AllowanceAnswer = Taken.make({})
/** The day's calls are used; `reason` says so. */
export const usedUp = (reason: string): AllowanceAnswer => UsedUp.make({ reason })

/** The words a twin says when its calls are used. */
export const memoryUsedUpWords = "The day's AI calls are used"

/** What the allowance does: take one call for a purpose. */
export interface ModelAllowanceShape {
  /** Takes one call from the actor's organization's allowance, or says the day's calls are used. */
  readonly take: (purpose: CatalogModelPurpose) => Effect.Effect<AllowanceAnswer, never, CurrentActor>
}

/**
 * One call from the actor's organization's allowance, taken before a model is asked, so a call that fails still
 * counts. When the day's calls are used the feature's rules answer and say so.
 */
export class ModelAllowance extends Context.Service<ModelAllowance, ModelAllowanceShape>()(
  "@inventory/catalog-domain/Answer/ModelAllowance.port/ModelAllowance"
) {
  /** A twin holding `left` calls for everyone: each take uses one, and after the last every take is `usedUp`. */
  static readonly memory = (left: number): Layer.Layer<ModelAllowance> =>
    Layer.effect(
      ModelAllowance,
      Effect.gen(function* () {
        const calls = yield* Ref.make(left)

        const take: ModelAllowanceShape["take"] = Effect.fnUntraced(function* (): Effect.fn.Return<
          AllowanceAnswer,
          never,
          CurrentActor
        > {
          yield* CurrentActor
          const had = yield* Ref.getAndUpdate(calls, (n) => Math.max(0, n - 1))
          return had > 0 ? taken : usedUp(memoryUsedUpWords)
        })

        return ModelAllowance.of({ take })
      })
    )
}
