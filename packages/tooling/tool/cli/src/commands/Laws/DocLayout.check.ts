/**
 * The order and spelling of sections and examples in the documentation model.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type { DocModel } from "@beep/doc-model/DocModel.schema"

import type { DocPlace } from "./DocLaw.schema.ts"

const layoutCodes = [
  "missing-description",
  "multiple-description-paragraphs",
  "example-heading-spelling",
  "malformed-example",
  "invalid-heading",
  "unknown-heading",
  "loose-ts-fence",
  "invalid-description",
  "duplicate-example",
  "section-after-tag",
  "section-after-example",
  "section-out-of-order",
  "duplicate-section",
  "loose-fence",
  "example-language"
]

/**
 * The model's layout diagnostics, with the source location of each block.
 *
 * @category getters
 */
export const docLayout = (model: DocModel.Encoded): ReadonlyArray<DocPlace.Encoded> =>
  A.flatMap(model.modules, ({ file, diagnostics }) =>
    A.map(
      A.filter(diagnostics, (found) => A.contains(layoutCodes, found.code)),
      (found) => ({ file, key: file, offset: found.range[0], message: found.message })
    )
  )
