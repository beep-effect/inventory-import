/**
 * The cached laws over identical inputs, with the individual commands' rules in reporting order.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { Line } from "../../Report.schema.ts"
import { emit } from "../../Report.schema.ts"
import { commentPathsSpec, hazardsSpec } from "../Laws/Comments.check.ts"
import {
  causeStringSpec,
  dieSpec,
  loggersSpec,
  metricsSpec,
  reportingSpec,
  runsSpec,
  scopesSpec,
  spanKeysSpec,
  squashSpec,
  swallowSpec
} from "../Laws/Failures.check.ts"
import { emptyChecksSpec, moduleHeadersSpec, nativeArraysSpec } from "../Laws/IdiomRules.check.ts"
import {
  dualGeneratorsSpec,
  dualPlainSpec,
  fnGenSpec,
  fnReturnSpec,
  opaqueStructsSpec,
  schemaTypesSpec,
  secretFieldsSpec,
  serviceShapeSpec
} from "../Laws/ShapeRules.check.ts"
import { dualSpec } from "../Laws/Shapes.check.ts"
import type { ListedSpec } from "../Laws/internal/listed.ts"
import { listedTogether } from "../Laws/internal/listed.ts"

/**
 * Each constituent rule, including the three dual checks and both checks of each schema and function command.
 *
 * @category constants
 */
export const sharedSpecs: ReadonlyArray<ListedSpec> = [
  causeStringSpec,
  commentPathsSpec,
  dieSpec,
  dualSpec,
  dualGeneratorsSpec,
  dualPlainSpec,
  emptyChecksSpec,
  fnReturnSpec,
  fnGenSpec,
  hazardsSpec,
  loggersSpec,
  metricsSpec,
  moduleHeadersSpec,
  nativeArraysSpec,
  opaqueStructsSpec,
  reportingSpec,
  runsSpec,
  schemaTypesSpec,
  secretFieldsSpec,
  scopesSpec,
  serviceShapeSpec,
  spanKeysSpec,
  squashSpec,
  swallowSpec
]

/**
 * The individual tasks replaced by the shared check in a full run.
 *
 * @category constants
 */
export const sharedTasks = A.dedupe(A.map(sharedSpecs, (spec) => spec.check))

/**
 * Report every law before refusing the check on any failure.
 *
 * @category programs
 */
export const sharedLaws = listedTogether(sharedSpecs).pipe(Effect.flatMap(emit((line: Line) => line)))
