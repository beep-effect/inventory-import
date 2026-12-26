/**
 * `CutOffConfirms` for the in-memory app, whose confirms are each written by the request that pressed them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import type { CutOffConfirmsShape } from "./CutOffConfirms.port.ts"
import { CutOffConfirms } from "./CutOffConfirms.port.ts"

/**
 * `CutOffConfirms` that finds none.
 *
 * @category layers
 */
export const CutOffConfirmsNone: Layer.Layer<CutOffConfirms> = Layer.sync(CutOffConfirms, () => {
  const waiting: CutOffConfirmsShape["waiting"] = () => Effect.succeed(A.empty<ConfirmId>())
  return CutOffConfirms.of({ waiting })
})
