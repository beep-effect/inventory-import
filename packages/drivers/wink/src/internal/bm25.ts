/// <reference path="../../types/winkVendor.d.ts" />
/**
 * The BM25 vectorizer of `wink-nlp`, for the corpus and vectorizer services, and the text a token is counted by.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { BM25VectorizerFactory } from "wink-nlp/utilities/bm25-vectorizer.js"
import bm25Vectorizer from "wink-nlp/utilities/bm25-vectorizer.js"

import type { Token } from "@beep/nlp-processing/Core/Token"

/**
 * The BM25 vectorizer factory of `wink-nlp`.
 *
 * **Gotchas**
 *
 * A call may throw on a configuration the vectorizer refuses; a caller wraps it in `Effect.try`.
 *
 * @category constructors
 */
export const loadBM25Vectorizer = (): BM25VectorizerFactory => bm25Vectorizer

/**
 * The text a token is counted by: its normalised form when the backend gave one, else its text.
 *
 * @category getters
 */
export const normalizeTokenText = (token: Token): string => (O.isSome(token.normal) ? token.normal.value : token.text)
