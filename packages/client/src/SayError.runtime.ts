/**
 * What the app gives `sayError` once at start (the app's web.main.tsx), because this package holds no runtime to log
 * on and no contract to word a model's failure with: the way to log a failure and report a defect, the sentences a
 * model's trouble is said in, and the words of each model's refusals. The rule this file protects: until the app gives
 * them, nothing is logged, no defect has a reference and a refusal reads in `sayError`'s fallback words; once given,
 * every `sayError` call reads them, since this module is one instance for the page.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import { constVoid, dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import type { WordsShape } from "@beep/locale/Words"

import type { TraceId } from "@inventory/kernel/Ids"

/**
 * What the app does with a failure once it is said, given once at start (the app's web.main.tsx) because this
 * package holds no runtime to log on: `failure` writes the line of a failure that is not a bug, and `defect` reports
 * a bug under a trace it opens and answers that trace's id, the reference the person reads (decision "a defect in the
 * browser opens a trace for its report"). Until it is given, nothing is logged and no defect has a reference.
 *
 * @category models
 */
export type FailureReporting = {
  readonly failure: (error: unknown) => void
  readonly defect: (cause: Cause.Cause<unknown>) => O.Option<TraceId>
}

let reporting: FailureReporting = { failure: constVoid, defect: () => O.none() }

/**
 * Gives `sayError` the app's way to log a failure and report a defect, as `installTroubleSentences` gives words.
 *
 * @category programs
 */
export const installFailureReporting = (next: FailureReporting): void => {
  reporting = next
}

/**
 * The way to log a failure and report a defect the app gave last, and one that does neither until it gives one.
 *
 * @category getters
 */
export const installedReporting = (): FailureReporting => reporting

type TroubleSentences = R.ReadonlyRecord<string, string>
let troubles: (reader: WordsShape) => TroubleSentences = () => ({})

/**
 * The sentences a model failure is said in, by kind (the app passes the contract's `modelSentences` at start). An
 * unknown kind reads as the `down` sentence.
 *
 * @category programs
 */
export const installTroubleSentences = (
  sentences: TroubleSentences | ((reader: WordsShape) => TroubleSentences)
): void => {
  troubles = typeof sentences === "function" ? sentences : () => sentences
}

/**
 * The sentences of a model's trouble the app gave last, by kind, and none until it gives them.
 *
 * @category getters
 */
export const installedTroubles = (reader: WordsShape): TroubleSentences => troubles(reader)

/**
 * A model's refusal in words: a short title and the sentence under it, worked out from the refusal itself.
 *
 * @category models
 */
export type RefusalWords = { readonly title: string; readonly sentence: string }

/** A refusal: a tagged failure a model declares. */
type Refusal = { readonly _tag: string }

/**
 * The words for every refusal of `Refused`, one entry per tag and none missing: an entry left out, or one named for no
 * refusal, fails the type-check. Each entry words its own refusal, from its fields.
 *
 * @category models
 */
export type RefusalSentences<Refused extends Refusal> = {
  readonly [Tag in Refused["_tag"]]: (rejection: Extract<Refused, { readonly _tag: Tag }>) => RefusalWords
}

let refusals: ReadonlyArray<(error: unknown) => O.Option<RefusalWords>> = []

/**
 * The sentences a model's refusals are said in, given once per web package at start, as `installTroubleSentences`
 * is (the app's web.main.tsx): `rejections` is the schema of an Api's refusals (`SomeApi.rejections`, which holds its
 * commands' only), or of a served view's, stream's or query's own, and `words` has one entry per refusal of it, by
 * tag, so a refusal left without words fails the type-check here, whoever calls it. `sayError` reads them before its
 * fallbacks, so a refusal given words never reads "Something went wrong".
 *
 * @category programs
 */
export const installRejectionSentences: {
  /**
   * Data-last: choose the wording before its schema.
   *
   * **Example** (Explaining why a closed draft cannot be saved)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { installRejectionSentences, installedRefusals } from "@inventory/client/SayError.runtime"
   *
   * const refused = S.TaggedStruct("NotOpen", {})
   * const words = { NotOpen: () => ({ title: "Editing is closed", sentence: "Open another draft." }) }
   * installRejectionSentences<typeof refused.Type>(words)(refused)
   * const latest = installedRefusals().at(-1)
   * latest && O.getOrThrow(latest(refused.make({}))).sentence
   * // => "Open another draft."
   * ```
   */
  <Refused extends Refusal>(words: RefusalSentences<Refused>): (rejections: S.Schema<Refused>) => void
  /**
   * Data-first: register the schema with its wording.
   *
   * **Example** (Giving a refused edit its own message)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { installRejectionSentences, installedRefusals } from "@inventory/client/SayError.runtime"
   *
   * const refused = S.TaggedStruct("CannotEdit", {})
   * const words = { CannotEdit: () => ({ title: "Editing is closed", sentence: "Open another draft." }) }
   * installRejectionSentences(refused, words)
   * const latest = installedRefusals().at(-1)
   * latest && O.getOrThrow(latest(refused.make({}))).sentence
   * // => "Open another draft."
   * ```
   */
  <Refused extends Refusal>(rejections: S.Schema<Refused>, words: RefusalSentences<Refused>): void
} = dual(
  2,
  // Typed for the lookup: the entry under a tag is given only a refusal of that tag, as `RefusalSentences` types it.
  (rejections: S.Schema<Refusal>, words: R.ReadonlyRecord<string, (rejection: Refusal) => RefusalWords>): void => {
    const isOne = S.is(rejections)
    const sayOne = (error: unknown): O.Option<RefusalWords> =>
      isOne(error) ? O.some(Match.valueTags(error, words)) : O.none()
    refusals = A.append(refusals, sayOne)
  }
)

/**
 * The words of every model's refusals the app gave, in the order given, and none until it gives them.
 *
 * @category getters
 */
export const installedRefusals = (): ReadonlyArray<(error: unknown) => O.Option<RefusalWords>> => refusals
