/**
 * Links in a module header or declaration must resolve to a documentation record.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type { DocLink, DocModel, DocModule } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution } from "@beep/doc-model/DocModel.schema"

import type { DocPlace } from "./DocLaw.schema.ts"

/**
 * The unresolved references, malformed links and missing purposes in the model.
 *
 * @category getters
 */
export const docLinks = (model: DocModel.Encoded): ReadonlyArray<DocPlace.Encoded> => {
  const blocks: ReadonlyArray<Pick<DocModule.Encoded, "file" | "links" | "see">> = [
    ...A.map(model.modules, (module) => ({ ...module, links: [...module.links, ...(module.signatureLinks ?? [])] })),
    ...A.map(model.apis, (api) => ({ ...api, file: api.source.file }))
  ]
  return [
    ...A.flatMap(blocks, ({ file, links, see }) =>
      A.flatMap([...links, ...A.flatMap(see, (tag) => tag.links)], (link: DocLink.Encoded) =>
        DocLinkResolution.guards.Unresolved(link.resolution)
          ? [{ file, key: file, offset: link.range?.[0] ?? 0, message: `${link.raw}: ${link.resolution.reason}` }]
          : []
      )
    ),
    ...A.flatMap(model.modules, ({ file, diagnostics }) =>
      A.map(
        A.filter(diagnostics, (found) => A.contains(["malformed-link", "url-link", "see-purpose"], found.code)),
        (found) => ({ file, key: file, offset: found.range[0], message: found.message })
      )
    )
  ]
}
