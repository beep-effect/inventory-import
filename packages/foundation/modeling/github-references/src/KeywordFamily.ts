/**
 * The keyword-family projection: every keyword's tense-collapsed stem.
 *
 * **Details**
 *
 * The twelve keywords across both sets are four stems conjugated —
 * `close`/`closes`/`closed` are one intent spelled three ways — and
 * consumers that categorize harvested references can key a map by family
 * rather than by all twelve spellings. This module is that projection: an
 * explicit total record from keyword to family, so a keyword added to
 * either constant without a family entry is a **type error**, not a silent
 * miscategorization at runtime.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { ListKeyword } from "./ClosingList.ts"
import { $I } from "./internal/identity.ts"

/**
 * The tense-collapsed stem of a closing or reference keyword.
 *
 * **Example** (Validate a tense-collapsed keyword stem)
 *
 * ```ts
 * import { KeywordFamily } from "@beep/github-references/KeywordFamily";
 * import * as S from "effect/Schema";
 *
 * S.is(KeywordFamily)("ref") // => true
 * ```
 *
 * @see {@link KeywordFamily.Encoded} for the input alternatives including `"close"` and `"fix"`
 * @category models
 */
// literal-case: the keyword stems as GitHub spells the keywords
export const KeywordFamily = LiteralKit(["close", "fix", "resolve", "ref"]).pipe(
  $I.annotate("KeywordFamily", { description: "The tense-collapsed stem of a closing or reference keyword." })
)

export type KeywordFamily = typeof KeywordFamily.Type

export declare namespace KeywordFamily {
  /**
   * A keyword family as it is written.
   *
   * @see {@link KeywordFamily} for the schema that distinguishes the cases including `"close"` and `"fix"`
   * @category models
   */
  export type Encoded = "close" | "fix" | "resolve" | "ref"
}

const FAMILY_BY_KEYWORD: Record<ListKeyword, KeywordFamily> = {
  close: "close",
  closes: "close",
  closed: "close",
  fix: "fix",
  fixes: "fix",
  fixed: "fix",
  resolve: "resolve",
  resolves: "resolve",
  resolved: "resolve",
  ref: "ref",
  refs: "ref",
  references: "ref"
}

/**
 * The family a keyword belongs to.
 *
 * **Details**
 *
 * Total over both keyword sets by construction — an explicit record rather
 * than a `startsWith` heuristic, so a keyword added without a family entry is
 * a type error. `close`, `closes` and `closed` map to `"close"`; the `fix`
 * and `resolve` conjugations likewise; `ref`, `refs` and `references` map to
 * `"ref"`.
 *
 * **Example** (Map closing and reference keywords to their families)
 *
 * ```ts
 * import { keywordFamily } from "@beep/github-references/KeywordFamily";
 *
 * keywordFamily("closed") // => "close"
 * keywordFamily("references") // => "ref"
 * ```
 *
 * @category converting
 */
export const keywordFamily = (keyword: ListKeyword): KeywordFamily => FAMILY_BY_KEYWORD[keyword]
