/**
 * The registry of laws with a safe fix, and how many passes a file is given; `SafeFixes` runs it. A law joins the list
 * when it gains a `fix`; the one thing not to break is that every law listed has one and keeps behaviour.
 *
 * @packageDocumentation
 */

import { hazardsSpec } from "../Laws/Comments.check.ts"
import { reportingSpec } from "../Laws/Failures.check.ts"
import { moduleHeadersSpec } from "../Laws/IdiomRules.check.ts"
import { optionIdentitySpec, testAssertsSpec, testBodiesSpec } from "../Laws/LoopLaws.check.ts"
import { propsTypesSpec } from "../Laws/PropsTypes.check.ts"
import type { ListedSpec } from "../Laws/internal/listed.ts"

/**
 * The laws whose `fix` the runner gives each file's tree to, in the order their rewrites are taken: a place two of
 * them rewrite goes to the one listed first.
 *
 * @category constants
 */
export const safeFixSpecs: ReadonlyArray<ListedSpec> = [
  optionIdentitySpec,
  testBodiesSpec,
  hazardsSpec,
  moduleHeadersSpec,
  reportingSpec,
  propsTypesSpec,
  testAssertsSpec
]

/**
 * The most passes one file is given. A fix exposed by another lands in the next pass, so a few are enough; a fix that
 * still writes at the last pass keeps fighting itself or another, and is reported.
 *
 * @category constants
 */
export const maxFixPasses = 5
