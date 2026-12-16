/**
 * The flow-composer fixtures shared by the flow composer's tests.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { composeFlowMap, composeFlowSeq } from "../../src/internal/composer/flow.ts"
import { createState } from "../../src/internal/composer/state.ts"
import type { CstNode } from "../../src/internal/cst.ts"
import { childrenOf } from "../../src/internal/cst.ts"
import { parseCSTAll } from "../../src/internal/cstParser.ts"
import { ParseOptionsInput } from "../../src/internal/options.ts"

/**
 * A composer state over the text, wired to the flow composers with default parse options.
 *
 * @category constructors
 */
export const stateFor = (text: string) =>
  createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))

/**
 * The first flow map or flow sequence among the first document's top-level CST nodes.
 *
 * @category utilities
 */
export const findFlow = (text: string): CstNode =>
  O.getOrThrowWith(
    A.findFirst(
      A.flatMap(A.take(parseCSTAll(text), 1), childrenOf),
      (child) => child.type === "FlowMap" || child.type === "FlowSeq"
    ),
    () => Error(`Missing flow CST: ${text}`)
  )
