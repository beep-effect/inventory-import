/**
 * Compile-only examples of invalid rejection sentence installers.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { installRejectionSentences } from "@inventory/client/SayError.runtime"

import { BelowZero, CountingApi, TooHigh } from "./Counting.fixture"

declare const words: () => { readonly title: string; readonly sentence: string }

// @ts-expect-error `TooHigh` has no words.
installRejectionSentences(S.Union([BelowZero, TooHigh]), { BelowZero: words })
// @ts-expect-error one function for every refusal is not words for each.
installRejectionSentences(CountingApi.rejections, words)
// @ts-expect-error words for a refusal the Api does not have.
installRejectionSentences(TooHigh, { TooHigh: words, NotOpen: words })
