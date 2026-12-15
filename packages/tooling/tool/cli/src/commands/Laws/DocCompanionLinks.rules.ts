/**
 * A schema and its encoded input each own one direction of navigation. Only the leading
 * destination of a purpose-bearing see tag supplies that direction.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { DocApi, DocSeeTag } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution } from "@beep/doc-model/DocModel.schema"

import { hasSeePurpose } from "../Docs/DocBlock.rules.ts"

type Direction = readonly [string, string]
type Endpoint = Pick<DocApi.Encoded, "id" | "apiFqn" | "apiName" | "bucket" | "source" | "see">

const bySource = Order.mapInput(Order.String, ([from]: Direction) => from)
const byTarget = Order.mapInput(Order.String, ([, to]: Direction) => to)

const endpointIndex = (apis: ReadonlyArray<Endpoint>) => {
  const records = A.groupBy(apis, (api) => api.id)
  return (id: string) =>
    R.get(records, id).pipe(
      O.filter((matches) => A.length(matches) === 1),
      O.map(A.headNonEmpty)
    )
}

const normalize = Str.replace(/\s+/g, " ")

// The parser can omit an invalid first link. Never promote a later link from the purpose.
const leading = (tag: DocSeeTag.Encoded) =>
  A.head(tag.links).pipe(
    O.filter((link) => Str.startsWith(normalize(link.raw))(normalize(tag.text))),
    O.map((link) => ({ ...link, purpose: hasSeePurpose(tag.text) }))
  )

const compare = (source: Endpoint) => (target: Endpoint) => {
  const actual = A.getSomes(A.map(source.see, leading))
  const matches = A.filter(
    actual,
    ({ resolution }) => DocLinkResolution.guards.Resolved(resolution) && resolution.apiId === target.id
  )
  const toInput = target.bucket === "Type"
  const direction = toInput ? "schema-to-encoded" : "encoded-to-schema"
  const hint = toInput ? "Explain what the caller supplies." : "Explain how the schema reads this input."
  const place = {
    from: source.id,
    to: target.id,
    direction,
    file: source.source.file,
    range: source.source.range,
    expected: target.apiFqn,
    actual: A.map(actual, ({ target, resolution, range, purpose }) => ({ target, resolution, range, purpose }))
  }
  const missing = A.some(matches, (link) => link.purpose)
    ? []
    : [
        {
          ...place,
          code: "missing-companion-link",
          offset: source.source.range[0],
          message: `${source.apiFqn} needs a link to ${target.apiFqn}. Add @see {@link ${target.apiName}} for <purpose>. ${hint}`
        }
      ]
  const duplicates = A.map(A.drop(matches, 1), (link) => ({
    ...place,
    code: "duplicate-companion-link",
    offset: link.range?.[0] ?? source.source.range[0],
    message: `${source.apiFqn} repeats the destination ${target.apiFqn}. Keep one @see tag explaining why to follow it.`
  }))
  return { missing, duplicates }
}

/**
 * Compare the inventory's directed IDs with resolved declaration tags. Each missing direction
 * is keyed by its two IDs. Repeated destinations need review separately. A missing or ambiguous
 * endpoint defers comparison until the caller can supply a unique record for each end.
 *
 * @category getters
 */
export const companionLinks = (input: {
  readonly directions: ReadonlyArray<Direction>
  readonly apis: ReadonlyArray<Endpoint>
}) => {
  const lookup = endpointIndex(input.apis)
  const ordered = A.sort(input.directions, Order.combine(bySource, byTarget))
  const results = A.map(ordered, ([from, to]) => {
    const checked = lookup(from).pipe(O.flatMap((source) => O.map(lookup(to), compare(source))))
    return { from, to, checked }
  })
  const checked = A.getSomes(A.map(results, (item) => item.checked))
  return {
    missing: A.flatMap(checked, (item) => item.missing),
    duplicates: A.flatMap(checked, (item) => item.duplicates),
    deferred: A.flatMap(results, ({ from, to, checked }) => (O.isNone(checked) ? [{ from, to }] : []))
  }
}

type Gap = ReturnType<typeof companionLinks>["missing"][number]

// The two IDs carry the package, module and qualified names. Keep the physical file
// too so moving a declaration behind the same public export starts a new obligation.
const gapKey = (gap: Gap) => A.join([gap.file, gap.from, gap.to, gap.direction], "\u0000")

/**
 * Return the proposed tree's new missing directions with their current locations.
 * Moving a comment within a file leaves the identity unchanged.
 *
 * @category getters
 */
export const newCompanionGaps = (input: {
  readonly base: ReadonlyArray<Gap>
  readonly proposed: ReadonlyArray<Gap>
}) => {
  const previous = HashSet.fromIterable(A.map(input.base, gapKey))
  return A.filter(input.proposed, (gap) => !HashSet.has(previous, gapKey(gap)))
}
