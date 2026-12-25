/**
 * `CutOffConfirms` where the model keeps no rows beside today's tables: the in-memory app, whose confirms are each
 * written by the request that pressed them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import type { CutOffConfirmsShape } from "./CutOffConfirms.port.ts"
import { CutOffConfirms } from "./CutOffConfirms.port.ts"
import type { CutOffConfirm } from "./values/CutOffConfirm.value.ts"

/**
 * `CutOffConfirms` that finds none.
 *
 * @category layers
 */
export const CutOffConfirmsNone: Layer.Layer<CutOffConfirms> = Layer.sync(CutOffConfirms, () => {
  const waiting: CutOffConfirmsShape["waiting"] = () => Effect.succeed(A.empty<ConfirmId>())
  const ofImport: CutOffConfirmsShape["ofImport"] = () => Effect.succeedNone
  const countBefore: CutOffConfirmsShape["countBefore"] = () => Effect.succeed(0)
  const before: CutOffConfirmsShape["before"] = () => Effect.succeed(A.empty<CutOffConfirm>())
  return CutOffConfirms.of({ waiting, ofImport, countBefore, before })
})
