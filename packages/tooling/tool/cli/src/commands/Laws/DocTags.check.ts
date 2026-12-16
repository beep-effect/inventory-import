/**
 * Each forbidden tag counts separately under its own name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Str from "effect/String"

import type { DocModel } from "@beep/doc-model/DocModel.schema"

import type { DocPlace } from "./DocLaw.schema.ts"

/**
 * The refused tags in the model, one finding per occurrence.
 *
 * @category getters
 */
export const docTags = (model: DocModel.Encoded): ReadonlyArray<DocPlace.Encoded> =>
  A.flatMap(model.modules, ({ file, diagnostics }) =>
    A.map(
      A.filter(diagnostics, (found) => Str.startsWith("forbidden-tag:")(found.code)),
      (found) => ({
        file,
        key: `${file}#${Str.slice("forbidden-tag:".length)(found.code)}`,
        offset: found.range[0],
        message: found.message
      })
    )
  )
