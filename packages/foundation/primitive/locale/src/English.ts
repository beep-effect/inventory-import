/**
 * The formatter and words used at the existing English UI and storage boundaries.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"

import * as Formatters from "./Formatters.ts"
import { Reader } from "./Reader.schema.ts"
import { wordsFor } from "./Words.ts"

/**
 * The reader of the original English review.
 *
 * @category constants
 */
export const formatters = Formatters.make(Reader.make({ tag: "en", zone: DateTime.zoneMakeNamedUnsafe("UTC") }))
/**
 * English rendered through the same catalog contract as every reader.
 *
 * @category constants
 */
export const words = wordsFor(formatters)
