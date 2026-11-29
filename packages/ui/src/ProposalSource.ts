/**
 * Who is behind a proposed value, in words the person reads. The one thing a reader must not break: nothing here says
 * "model" unless the caller said a model made the suggestion. A suggestion whose source the caller did not name is
 * called a suggestion, never a guess by anyone in particular.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
/** Who prepared a change: a fixed rule, a model, or the person. `undefined` when the caller did not say. */
const ProposalSource = LiteralKit(["rule", "model", "person"]).annotate({
  identifier: "ProposalSource",
  description: "Who prepared a proposed value."
})
type ProposalSource = typeof ProposalSource.Type
declare namespace ProposalSource {
  /** A proposal's source on the wire. */
  export type Encoded = "rule" | "model" | "person"
}
export type { ProposalSource }

const Confidence = LiteralKit(["high", "medium", "low"]).annotate({
  identifier: "Confidence",
  description: "How sure the source is of its proposal."
})
declare namespace Confidence {
  /** A proposal's confidence on the wire. */
  export type Encoded = "high" | "medium" | "low"
}

/** The short tag, accessible words and tooltip for one attribution source. */
class SourceWords extends S.Opaque<SourceWords, { readonly brand: unique symbol }>()(
  S.Struct({
    tag: S.String.annotateKey({ description: "The short tag shown beside a proposal" }),
    hidden: S.String.annotateKey({ description: "Attribution read aloud beside a proposal" }),
    tip: S.String.annotateKey({ description: "Attribution shown on hover" })
  }).annotate({ description: "The words for one proposal source." })
) {}
declare namespace SourceWords {
  /** The three plain text fields of the attribution copy. */
  export interface Encoded {
    readonly tag: string
    readonly hidden: string
    readonly tip: string
  }
}
export type { SourceWords }

const known: Readonly<Record<ProposalSource, SourceWords>> = {
  rule: SourceWords.make({
    tag: "Rule",
    hidden: "read by a rule",
    tip: "Read by a fixed rule from the file. Check it before you accept"
  }),
  model: SourceWords.make({
    tag: "Model",
    hidden: "suggested by the model",
    tip: "Suggested by the model, not by a fixed rule"
  }),
  person: SourceWords.make({ tag: "You", hidden: "typed or chosen by you", tip: "Typed or chosen by you" })
}

/** The words when the caller did not say who made the suggestion: true whoever it was. */
export const unknownSource: SourceWords = SourceWords.make({
  tag: "Suggested",
  hidden: "a suggestion",
  tip: "A suggestion. Check it before you accept"
})

/** The source and confidence carried by a suggestion's presentation. */
export class ProposalAttribution extends S.Opaque<ProposalAttribution, { readonly brand: unique symbol }>()(
  S.Struct({
    by: ProposalSource.pipe(S.annotateKey({ description: "Who made the suggestion" }), S.OptionFromOptionalKey),
    confidence: Confidence.pipe(S.annotateKey({ description: "How sure its source is" }), S.OptionFromOptionalKey)
  }).annotate({ description: "Attribution without inventing a source or confidence." })
) {}
/** `ProposalAttribution` on the wire. */
export declare namespace ProposalAttribution {
  export interface Encoded {
    readonly by?: ProposalSource.Encoded
    readonly confidence?: Confidence.Encoded
  }
}

/** What the words below read of an attribution: its source and its confidence, from any value that has both. */
type Attributed = Pick<ProposalAttribution, "by" | "confidence">

/** Words for an explicitly known or unknown source. */
export const sourceWordsFor = (source: O.Option<ProposalSource>): SourceWords =>
  O.match(source, { onNone: () => unknownSource, onSome: (source) => known[source] })

const confidenceWords = { high: "High", medium: "Medium", low: "Low" } as const

/** Source and confidence on the Why card; without confidence, the source alone. */
export const sourceAndConfidence = (fix: Attributed): string => {
  const who = sourceWordsFor(fix.by).tag
  return O.match(fix.confidence, {
    onNone: () => who,
    onSome: (confidence) => `${who} · ${confidenceWords[confidence]}`
  })
}

/**
 * The lead of a Why answer. A suggestion with no confidence recorded says none: the sentence never states a
 * confidence its source did not give (Benjamin, 2026-11-26).
 */
export const sourceLead = (fix: Attributed): string => {
  if (O.contains(fix.by, "rule")) return O.contains(fix.confidence, "low") ? "Rule, low confidence" : "Rule"
  if (O.contains(fix.by, "person")) return "You"
  const who = O.contains(fix.by, "model") ? "Model's suggestion" : "Suggestion"
  return O.match(fix.confidence, {
    onNone: () => who,
    onSome: (confidence) => `${who}, ${confidence} confidence`
  })
}
