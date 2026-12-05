/**
 * The laws whose safe fixes run on an edited file and in `lint:fix`, and how many passes a file is given. A law joins
 * the list when it gains a `fix`; the one thing not to break is that every law listed has one and keeps behaviour.
 *
 * @packageDocumentation
 */

import { optionIdentitySpec, testBodiesSpec } from "../Laws/LoopLaws.check.ts"
import type { ListedSpec } from "../Laws/internal/listed.ts"

/**
 * The laws whose `fix` the runner gives each file's tree to, in the order their rewrites are taken: a place two of
 * them rewrite goes to the one listed first.
 *
 * @category constants
 */
export const safeFixSpecs: ReadonlyArray<ListedSpec> = [optionIdentitySpec, testBodiesSpec]

/**
 * The most passes one file is given. A fix exposed by another lands in the next pass, so a few are enough; a fix that
 * still writes at the last pass keeps fighting itself or another, and is reported.
 *
 * @category constants
 */
export const maxFixPasses = 5
