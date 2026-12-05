/**
 * A link of a doc block read from its text, and every link of the model resolved to a record: a port of
 * `extractParsedInlineLinks` and `createJSDocApiSeeLinkResolver` of Effect's `@effect/jsdocs`.
 *
 * **Details**
 *
 * A link is resolved first by the declaration the type-checker gave its name (an import alias followed to what it
 * names, so a link to a re-exported name reaches the declaration): the record whose stretch is that declaration's,
 * else the one record of that file whose name the link says and whose stretch holds or overlaps it. With no
 * declaration, or none a record holds, the name is looked for in the link's own module, then in its namespace, then
 * among every record's name; two or more is `ambiguous`, none is `not-found`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { DocApi, DocLink, DocLinkSymbol, DocRange } from "./DocModel.schema.ts"
import { DocLinkResolution } from "./DocModel.schema.ts"

/**
 * A link as its text writes it: the whole, the name it points at, and the display text after a bar or a space.
 *
 * @category models
 */
export interface WrittenLink {
  readonly raw: string
  readonly target: string
  readonly text: string | null
}

const linkStart = /\{@link(?:code|plain)?(?=[\s}])/g

/**
 * The name and display text of one inline link (`@link`, `@linkcode` or `@linkplain` in braces), its display text after
 * a bar or a space: Effect's `extractInlineLinkTarget`. The name is empty when the link names nothing.
 *
 * @category converting
 */
export const writtenLink = (raw: string): WrittenLink => {
  const content = Str.trim(Str.replace(/\}$/, "")(Str.replace(/^\{@link(?:code|plain)?/, "")(raw)))
  const bar = Str.indexOf("|")(content)
  const beforeLabel = O.match(bar, { onNone: () => content, onSome: (at) => Str.trim(Str.slice(0, at)(content)) })
  const target = O.getOrElse(A.head(Str.split(beforeLabel, /\s+/)), () => "")
  const text = O.match(bar, {
    onNone: () => Str.trim(Str.slice(target.length)(beforeLabel)),
    onSome: (at) => Str.trim(Str.slice(at + 1)(content))
  })
  return { raw, target, text: Str.isEmpty(text) ? null : text }
}

/**
 * Every link a text writes, in order, each closed by its first `}`: Effect's `extractParsedInlineLinks`.
 *
 * @category getters
 */
export const writtenLinks = (source: string): ReadonlyArray<WrittenLink> =>
  A.filterMap(
    A.fromIterable(Str.matchAll(linkStart)(source)),
    Filter.fromPredicateOption((match) => {
      const rest = Str.slice(match.index)(source)
      return O.map(Str.indexOf("}")(rest), (end) => writtenLink(Str.slice(0, end + 1)(rest)))
    })
  )

/**
 * Whether a link's name is a web address rather than a name in the code.
 *
 * @category predicates
 */
export const isUrlTarget = (target: string): boolean => /^https?:\/\//.test(target)

/** The fields a link needs to identify its target across packages. */
export type LinkTarget = Pick<
  DocApi.Encoded,
  "id" | "moduleName" | "apiFqn" | "apiName" | "localName" | "source" | "twins"
>

// The names a link's target may be written under: without a `:kind` suffix, `#` read as `.`, and without a trailing
// `_` too: Effect's `normalizeSeeTarget`.
const targetForms = (target: string): ReadonlyArray<string> => {
  const bare = Str.replace(/:[A-Za-z]+$/, "")(Str.replaceAll("#", ".")(target))
  return A.filter(A.dedupe([bare, ...(Str.endsWith("_")(bare) ? [Str.slice(0, -1)(bare)] : [])]), Str.isNonEmpty)
}

// The parts and whole of each spelling of the link's target.
const namesOf = (target: string): ReadonlyArray<string> =>
  A.dedupe(
    A.flatMap(targetForms(target), (form) => {
      const parts = A.filter(Str.split(form, "."), Str.isNonEmpty)
      return A.isReadonlyArrayNonEmpty(parts) ? [...parts, A.join(parts, ".")] : []
    })
  )

const matchesNames =
  (names: ReadonlyArray<string>) =>
  (api: LinkTarget): boolean =>
    A.isReadonlyArrayEmpty(names) ||
    A.contains(names, api.localName) ||
    A.contains(names, api.apiName) ||
    A.some(names, (name) => Str.endsWith(`.${name}`)(api.apiName))

const holds =
  (outer: DocRange.Encoded) =>
  (inner: DocRange.Encoded): boolean =>
    outer[0] <= inner[0] && inner[1] <= outer[1]

const overlaps =
  (self: DocRange.Encoded) =>
  (that: DocRange.Encoded): boolean =>
    self[0] <= that[1] && that[0] <= self[1]

const width = (api: LinkTarget): number => api.source.range[1] - api.source.range[0]

const byWidth: Order.Order<LinkTarget> = Order.mapInput(Order.Number, width)

const resolved = (api: LinkTarget): DocLinkResolution.Encoded =>
  DocLinkResolution.cases.Resolved.make({ apiId: api.id, apiFqn: api.apiFqn })

const notFound: DocLinkResolution.Encoded = DocLinkResolution.cases.Unresolved.make({
  reason: "NotFound",
  candidates: []
})

// One record resolves the link, two or more make it ambiguous, none leaves it to the next way of looking.
const fromCandidates = (candidates: ReadonlyArray<LinkTarget>): O.Option<DocLinkResolution.Encoded> => {
  const unique = A.dedupeWith(candidates, (self, that) => self.id === that.id)
  if (A.isReadonlyArrayEmpty(unique)) return O.none()
  if (unique.length === 1) return O.map(A.head(unique), resolved)
  return O.some(
    DocLinkResolution.cases.Unresolved.make({ reason: "Ambiguous", candidates: A.map(unique, (api) => api.id) })
  )
}

const rangeKey = (symbol: DocLinkSymbol.Encoded): string => `${symbol.file}:${symbol.range[0]}:${symbol.range[1]}`

const pushInto =
  (table: MutableHashMap.MutableHashMap<string, ReadonlyArray<LinkTarget>>) =>
  (entry: readonly [string, LinkTarget]): void => {
    const [key, api] = entry
    MutableHashMap.set(
      table,
      key,
      table.pipe(
        MutableHashMap.get(key),
        O.getOrElse(() => A.empty<LinkTarget>()),
        A.append(api)
      )
    )
  }

/**
 * Where a link is read from: the module it is written in and the namespaces around it.
 *
 * @category models
 */
export interface LinkPlace {
  readonly moduleName: string
  readonly namespacePath: ReadonlyArray<string>
}

/**
 * A resolver over a model's records: each link it is given, with the place it is written, to the record it means,
 * or why there is none.
 *
 * @category constructors
 */
export const linkResolver = (
  apis: ReadonlyArray<LinkTarget>
): ((place: LinkPlace) => (link: DocLink.Encoded) => DocLinkResolution.Encoded) => {
  const byModuleAndName = MutableHashMap.empty<string, LinkTarget>()
  const bySourceRange = MutableHashMap.empty<string, LinkTarget>()
  const byName = MutableHashMap.empty<string, ReadonlyArray<LinkTarget>>()
  const byFile = MutableHashMap.empty<string, ReadonlyArray<LinkTarget>>()
  A.forEach(apis, (api) => {
    MutableHashMap.set(byModuleAndName, `${api.moduleName}:${api.apiName}`, api)
    MutableHashMap.set(bySourceRange, rangeKey(api.source), api)
    // A link to a twin's declaration means the record it is folded into.
    A.forEach(api.twins, (twin) => MutableHashMap.set(bySourceRange, rangeKey(twin.source), api))
    pushInto(byFile)([api.source.file, api])
    A.forEach(A.dedupe([api.apiName, api.localName]), (name) => pushInto(byName)([name, api]))
  })
  const inFile = (file: string): ReadonlyArray<LinkTarget> =>
    byFile.pipe(
      MutableHashMap.get(file),
      O.getOrElse(() => A.empty<LinkTarget>())
    )
  const bySymbol = (link: DocLink.Encoded): O.Option<DocLinkResolution.Encoded> =>
    O.flatMap(O.fromNullishOr(link.symbol), (symbol) =>
      bySourceRange.pipe(
        MutableHashMap.get(rangeKey(symbol)),
        O.map(resolved),
        O.orElse(() => {
          const names = namesOf(link.target)
          const named = A.filter(inFile(symbol.file), matchesNames(names))
          const near = A.sort(
            A.filter(
              named,
              (api) =>
                holds(symbol.range)(api.source.range) ||
                holds(api.source.range)(symbol.range) ||
                overlaps(symbol.range)(api.source.range)
            ),
            byWidth
          )
          return O.orElse(fromCandidates(near), () => fromCandidates(named))
        })
      )
    )
  return (place) => (link) =>
    O.getOrElse(bySymbol(link), () => {
      const targets = targetForms(link.target)
      const local = A.findFirst(targets, (target) =>
        byModuleAndName.pipe(
          MutableHashMap.get(`${place.moduleName}:${target}`),
          O.orElse(() =>
            Str.includes(".")(target) || A.isReadonlyArrayEmpty(place.namespacePath)
              ? O.none()
              : MutableHashMap.get(
                  byModuleAndName,
                  `${place.moduleName}:${A.join([...place.namespacePath, target], ".")}`
                )
          )
        )
      )
      return local.pipe(
        O.map(resolved),
        O.orElse(() =>
          fromCandidates(
            A.flatMap(targets, (target) =>
              byName.pipe(
                MutableHashMap.get(target),
                O.getOrElse(() => A.empty<LinkTarget>())
              )
            )
          )
        ),
        O.getOrElse(() => notFound)
      )
    })
}
