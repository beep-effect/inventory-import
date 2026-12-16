/**
 * Each export record has a lead. The extractor folds twins into their owner.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type { DocModel } from "@beep/doc-model/DocModel.schema"

import type { DocPlace } from "./DocLaw.schema.ts"

/**
 * The records whose block needs a lead.
 *
 * @category getters
 */
export const docBlocks = (model: DocModel.Encoded): ReadonlyArray<DocPlace.Encoded> =>
  A.map(
    A.filter(model.apis, (api) => api.description.lead === null),
    (api) => ({
      file: api.source.file,
      key: api.source.file,
      offset: api.source.range[0],
      message: `${api.apiName}: Public JSDoc is required and must include a short description`
    })
  )
