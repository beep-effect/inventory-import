/**
 * Links in a module header or declaration must resolve to a documentation record.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { DocApi, DocLink, DocModel, DocModule } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution } from "@beep/doc-model/DocModel.schema"

import { hasSeePurpose } from "../Docs/DocBlock.rules.ts"
import { writtenLinks } from "../Docs/DocLinks.rules.ts"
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

/**
 * Compare one direction from the companion inventory with the source's resolved reference tags.
 *
 * **Details**
 *
 * Only the opening link owns the purpose. Another link in the explanation cannot fill a gap.
 * Repeated destinations deserve review but still cover the direction. Keep the declaration range
 * for reporting and the ordered record IDs for comparing revisions.
 *
 * @category getters
 */
export const companionFindings = ({
  source,
  target
}: {
  readonly source: DocApi.Encoded
  readonly target: DocApi.Encoded
}) => {
  const destinations = A.flatMap(source.see, (tag) => {
    const first = A.head(tag.links)
    if (O.isNone(first) || !O.exists(A.head(writtenLinks(tag.text)), (link) => link.target === first.value.target))
      return []
    const { resolution } = first.value
    if (!DocLinkResolution.guards.Resolved(resolution)) return []
    return [{ id: resolution.apiId, name: resolution.apiFqn, purpose: hasSeePurpose(tag.text) }]
  })
  const matches = A.filter(destinations, (entry) => entry.id === target.id)
  const missing = !A.some(matches, (entry) => entry.purpose)
  const duplicate = A.length(matches) > 1
  if (!missing && !duplicate) return []
  const actual = A.map(destinations, (entry) => entry.name)
  const direction = target.bucket === "Type" ? "schema-to-encoded" : "encoded-to-schema"
  const place = {
    file: source.source.file,
    offset: source.source.range[0],
    range: source.source.range,
    key: `${source.id} -> ${target.id}`,
    direction,
    expected: target.apiFqn,
    actual
  }
  return [
    ...(missing
      ? [
          {
            ...place,
            rule: "doc-companion-missing" as const,
            message: `${source.apiFqn} needs a link to ${target.apiFqn} (${direction}). Resolved destinations: ${A.isArrayNonEmpty(actual) ? A.join(actual, ", ") : "none"}. Write @see {@link ${target.apiName}} for <purpose>.`
          }
        ]
      : []),
    ...(duplicate
      ? [
          {
            ...place,
            rule: "doc-companion-duplicate" as const,
            message: `${source.apiFqn} links to ${target.apiFqn} more than once. Review the repeated @see tags.`
          }
        ]
      : [])
  ]
}
